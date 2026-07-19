# Database — Index & Scaling Strategy

## Index Strategy

### Principles

1. **Tenant-first composite keys**. Every domain index leads with `organization_id` or `brand_id` so the planner can prune by tenant before filtering. Avoid single-column secondary indexes on tenant-scoped tables — they get hot when one big tenant dominates.
2. **Partial indexes on `deleted_at IS NULL`**. Soft-deleted rows excluded from hot path. Smaller index, faster scans, same query shape (Prisma auto-filters `deletedAt`).
3. **Covering sorts**. Time-ordered listings (`scheduled_at`, `created_at`) get `DESC` ordered indexes; planner reads in order, skips sort.
4. **JSONB GIN** only where ad-hoc keys are queried (`leads.custom_fields`, `analytics_events.properties`, `brands.metadata`). Otherwise leave JSONB unindexed.
5. **Unique constraints scoped to tenant**: `(organization_id, slug)`, `(organization_id, email)`, `(brand_id, slug)`. Lets two tenants reuse identifiers safely.

### Per-table indexes (high-traffic)

| Table | Index | Query shape |
|---|---|---|
| `users` | `(organization_id) WHERE deleted_at IS NULL` | Tenant user list |
| `users` | `UNIQUE (organization_id, email)` | Login lookup |
| `brands` | `(organization_id) WHERE deleted_at IS NULL` | Brand switcher |
| `content_posts` | `(brand_id, status, scheduled_at) WHERE deleted_at IS NULL` | Calendar view |
| `content_posts` | `(scheduled_at) WHERE status='SCHEDULED'` | Publisher worker poll |
| `ai_generations` | `(brand_id, kind, status, created_at DESC)` | Usage dashboard |
| `leads` | `(brand_id, status, created_at DESC)` | CRM inbox |
| `leads` | `(brand_id, email)` | Dedup on capture |
| `leads` | `GIN (custom_fields)` | Dynamic filters |
| `analytics_events` | `(organization_id, occurred_at DESC)` | Tenant timeline |
| `analytics_events` | `(organization_id, brand_id, event_name, occurred_at DESC)` | Funnel queries |
| `audit_logs` | `(organization_id, created_at DESC)` | Compliance export |
| `payments` | `(organization_id, status, created_at DESC)` | Billing list |
| `subscriptions` | `(current_period_end) WHERE status IN ('ACTIVE','TRIALING')` | Renewal worker |
| `notifications` | `(organization_id, user_id) WHERE read_at IS NULL` | Unread badge |

### Anti-patterns avoided

- No `lower(email)` indexes — `CITEXT` or app-level normalization handles case folding.
- No naked `created_at` indexes on tenant-scoped tables — always paired with tenant column.
- No FK without an index on the child side (Postgres does not auto-index FKs).

## Scaling Strategy

### Phase 0 — single Postgres (0–10K tenants)

- One primary, one synchronous replica.
- Connection pooler: **PgBouncer** transaction mode in front of NestJS.
- BullMQ workers use a separate pool — never share with HTTP traffic.
- Prisma connection limit per pod: `max(4, cores)`; let PgBouncer fan in.
- Daily `pg_dump` + WAL archiving to S3.

### Phase 1 — read scale (10K–100K tenants)

- Add 2–4 streaming read replicas behind the pooler.
- Route reads via Prisma `$replica` (or a tagged datasource). Writes always to primary.
- Move heavy analytics queries to a dedicated replica (no OLTP contention).
- Materialized views for dashboards, refreshed every 5–15 min via Bull cron.

### Phase 2 — partitioning hot tables

Already partitioned in DDL:
- `analytics_events` — RANGE on `occurred_at`, monthly.
- `audit_logs` — RANGE on `created_at`, monthly.

Add when needed:
- `ai_generations` — monthly RANGE on `created_at` once > 100M rows.
- `notifications` — LIST on `status` or RANGE on `created_at`.

Automation: cron job creates next month's partition + drops > N month old via `pg_partman`.

### Phase 3 — multi-tenant data isolation

Two patterns supported by schema (`organization_id` on every domain table):

1. **Shared schema (default)** — RLS policies enforce `organization_id = current_setting('app.tenant_id')::uuid`. Cheap, dense.
2. **Schema-per-tenant** — promote enterprise tenants to dedicated schemas (`tenant_<uuid>`) via logical replication. Same Prisma models, swapped `search_path`.

Enable Row Level Security on tenant tables:

```sql
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON brands
  USING (organization_id = current_setting('app.tenant_id', true)::uuid);
```

NestJS sets `SET LOCAL app.tenant_id = $1` at the start of every request transaction.

### Phase 4 — horizontal scale

- **Citus** or **AWS Aurora Limitless** for sharding by `organization_id` once primary writes saturate.
- Pre-pick `organization_id` as shard key — every domain table already carries it, so sharding is a config change, not a refactor.
- Co-locate child tables (e.g. `leads` ↔ `brands` ↔ `organizations`) on the same shard via composite distribution.

### Caching tiers

| Tier | Where | Use |
|---|---|---|
| L1 | NestJS in-memory (`cache-manager`) | RBAC permission sets, plan features |
| L2 | Redis | Session, refresh token blacklist, rate limit, AI prompt cache |
| L3 | Materialized views | Dashboards, funnels, leaderboards |
| L4 | S3 + CDN | Rendered landing pages, exported reports |

### Hot-row mitigation

- Notifications/audit writes: append-only, batched via BullMQ → Postgres `COPY`.
- AI generation status updates: write through Redis, flush to Postgres every N seconds.
- Analytics events: ingest to Redis Stream → Kafka or Tinybird → Postgres partition for warm history.

### Backup + DR

- `pg_basebackup` nightly to S3.
- WAL streamed continuously (`wal-g` or `pgbackrest`).
- RPO target: 5 min. RTO target: 30 min via cross-region replica promotion.
- Quarterly restore drills.

### Observability

- `pg_stat_statements` always on.
- Slow query log threshold: 500ms.
- Track per-tenant query cost via `application_name = 'org:<uuid>'` injected by NestJS connection wrapper.
- Grafana dashboards: cache hit ratio, replication lag, autovacuum activity, index bloat (`pgstattuple`).

### Soft delete maintenance

- Nightly job purges rows where `deleted_at < now() - interval '90 days'` per retention policy.
- Partial indexes keep query paths fast; bloat handled by routine `VACUUM` and partition drop.
