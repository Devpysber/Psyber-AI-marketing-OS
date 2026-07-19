# Technical Debt Report — Psyber AI Marketing OS

Scope: full `apps/api` + `apps/web` + `packages/database` review.
Severity scale: **Critical** (security/data loss) → **High** (production impact) → **Medium** (quality/scale) → **Low** (polish).

## TL;DR — counts by severity

| Severity | Count |
|---|---|
| Critical | 7 |
| High | 14 |
| Medium | 18 |
| Low | 11 |

---

# Critical

## C1 — Social access tokens stored in plaintext
**Where**: `SocialAccount.accessToken / refreshToken` (schema.prisma), `social-publishing.service.ts:upsert`.
**Risk**: DB dump or read-only attacker can publish on behalf of every connected brand to every platform.
**Fix**:
1. Add encryption helper (`apps/api/src/crypto/aes-gcm.ts`) using AES-256-GCM with key from `ENCRYPTION_MASTER_KEY` env (32-byte). Output `iv:tag:ciphertext` base64.
2. Wrap writes in service (`encrypt(token)`), decrypt at point of use (`publisher.publish` accepts decrypted).
3. Backfill migration: re-encrypt existing rows once at deploy.
4. Same treatment for `User.mfaSecret`, `ApiKey.keyHash` (already hashed — OK), but `OAuthState.state` is fine.

## C2 — JWT secrets default to placeholder values
**Where**: `.env.example` ships `change-me-access-secret` / `change-me-refresh-secret`. No runtime startup check forces strong production secrets.
**Risk**: Devs ship to staging/prod with default secret → anyone can forge tokens.
**Fix**: In `config/src/index.ts` add `superRefine` rejecting any secret containing `change-me`, `dev`, or < 32 chars when `NODE_ENV === 'production'`. Fail fast on boot.

## C3 — AI service does not reserve credits or enforce quota
**Where**: `ai.service.ts:run()` — calls provider, writes `AiGeneration`, never touches `UsageService.reserveCredits` or `recordUsage`.
**Risk**: Customers on Starter plan can burn unlimited credits. Direct revenue loss + cost overrun.
**Fix**:
```ts
await this.usage.reserveCredits(actor.organizationId, {
  amount: estimateCost(provider, model, maxTokens),
  referenceType: 'ai_generation',
  referenceId: row.id,
});
try { /* exec */ }
catch (err) {
  await this.usage.refundCredits(actor.organizationId, { ... });
  throw err;
}
await this.usage.recordUsage(actor.organizationId, { metric: 'ai.text_tokens', amount: tokensUsed });
```
Same for `content.service.generate` → enforce `content.generated` meter.

## C4 — Stripe webhook controller does not verify HTTPS or replay
**Where**: `billing.controller.ts:StripeWebhookController.receive` — only HMAC checked via `stripe.constructEvent`. No idempotency key persisted.
**Risk**: Stripe will retry events; double-credit refills, double-mark invoices paid. Race between two concurrent webhooks can corrupt subscription state.
**Fix**:
1. Add `StripeWebhookEvent` table (similar to `SocialWebhookEvent`): unique `(stripeEventId)`. Insert on receive; if duplicate → return `200 OK` early.
2. Wrap state-mutating handlers in `$transaction` with row-level lock (`SELECT ... FOR UPDATE`) on `Subscription`.

## C5 — Webhook routes exempt from global throttler
**Where**: `/webhooks/social/*` + `/webhooks/stripe` marked `@Public()`. ThrottlerGuard's default 100/min applies, but a single malicious actor can saturate by posting unsigned payloads.
**Risk**: DoS via webhook spam burns Redis + DB. Stripe webhook handler does HMAC compute per request — CPU exhaustion vector.
**Fix**: Add `@Throttle({ default: { ttl: 60_000, limit: 60 } })` on webhook endpoints. Drop early when no `stripe-signature` / `x-hub-signature-256` header present.

## C6 — Auth refresh token persisted without rotation race protection
**Where**: `auth.service.ts:refresh()` — finds token, revokes, then issues. No transaction. Two concurrent refreshes on the same token both pass the `revokedAt == null` check before either revokes → both get new tokens. Classic replay vulnerability.
**Risk**: Stolen refresh token survives rotation if attacker races the legitimate client.
**Fix**: Wrap in `$transaction` + use `prisma.refreshToken.update({ where: { id, revokedAt: null }, ... })` with conditional clause; on zero affected → throw. Or use Postgres advisory lock keyed by token hash.

## C7 — `apps/api/src/main.ts` runs `express.json({verify})` globally with no size cap
**Where**: `main.ts` — `app.use(json({ verify: ... }))`.
**Risk**: 10MB+ webhook body crashes worker or causes memory pressure. Stripe webhooks rarely exceed 64KB; social webhooks similar.
**Fix**: `app.use(json({ limit: '1mb', verify }))`. Tracking webhook body size separately via a stricter `verify` callback only on `/webhooks/*` paths.

---

# High

## H1 — Missing rate limiting on AI generation routes
**Where**: `ai.controller.ts`, `content.controller.ts`, `brand-intelligence.controller.ts`. Only inherits global 100/min.
**Risk**: One user can fire 100 generations/min, hammering OpenAI/Anthropic SLAs and burning credits before quota enforcement (see C3) fires.
**Fix**: `@Throttle({ default: { ttl: 60_000, limit: 10 } })` on `POST /text`, `/image`, `/video`, `/content/generate`.

## H2 — No audit log emissions anywhere
**Where**: `AuditLog` table exists, partitioned. Zero writes outside admin view reads. Affected: org create/delete, user role changes, billing actions, subscription cancel, super-admin grant, social account connect/disconnect.
**Risk**: Compliance gap (SOC 2 / GDPR cannot answer "who deleted org X"). Super-admin actions invisible.
**Fix**: Build `AuditService.record({ orgId, userId, action, resource, resourceId, changes, ip, userAgent })`. Inject into:
- `OrganizationsService` — create/update/delete, invite, revoke, member role change.
- `BillingService` — checkout, change-plan, cancel, resume, credit adjust.
- `AdminService` — every mutation.
- `AuthService` — login, logout, password change.
- `SocialPublishingService` — connect, disconnect.

## H3 — N+1 in `OrganizationsService.listMembers`
**Where**: `organizations.service.ts` includes `userRoles: { include: { role } }` — fine. But the related lookup for `userRoles` returns `Role` per user; if a user has many roles in many orgs we eagerly fetch role rows we already have in memory. Acceptable for small N, but multiplied by `findMany` listing 1000 members it spawns 1000 row sub-fetches.
**Risk**: Page latency grows linearly with members.
**Fix**: Single `prisma.user.findMany({ include: { userRoles: { select: { roleId: true, role: { select: { id: true, name: true } } } } } })`. Already mostly fine — keep watching for >500 members.

## H4 — N+1 in `AdminService.aiUsage`
**Where**: `admin.service.ts:aiUsage` — groupBy brand, then second findMany for brand→org join. Logical, no real N+1. **However** `contentPerformance` in `analytics.service.ts` does same pattern: groupBy + findMany. Both OK. **Real N+1**: `FeatureFlagsService.listAssignments` issues `findMany` then second `organization.findMany` to enrich — acceptable for low-cardinality flags. Mark as OK.
Actual N+1: `BillingService.handleWebhook → onInvoiceEvent` issues `findFirst` per event under load. Acceptable single-call.

Real candidate: `SocialPublishingService.list` — `include: { socialAccount: true }` on every post. OK because one join. **No real N+1 detected** but be cautious adding `include` in loops.

## H5 — Missing tenant scope check on Stripe webhook orgId lookup
**Where**: `billing.service.ts:lookupOrgByCustomer` — finds the first Subscription matching `externalCustomerId`. If two orgs ever share a `externalCustomerId` (impossible in practice but no DB constraint), wrong org gets billed.
**Fix**: Add `@@unique` on `Subscription.externalCustomerId` (or composite with `deletedAt`). Reject ambiguous matches.

## H6 — `lookupOrgByCustomer` returns null silently when row missing
**Where**: same handler. Webhook returns 200; payment never recorded; invoice never linked.
**Risk**: Silent data loss. Stripe dashboard shows paid, internal DB shows nothing.
**Fix**: Log warning + insert minimal `Invoice` with `metadata.orphan = true` for later reconciliation.

## H7 — `Plan.priceCents` annual divide-by-12 floor error
**Where**: `admin.service.ts:billingOverview` — `monthly = priceCents / 12` for annual plans, accumulated as float. After many subs, MRR can be off by cents.
**Fix**: Use integer cents math: `Math.round(priceCents / 12)` per sub, sum int.

## H8 — Brand-intelligence crawler does not respect robots.txt
**Where**: `crawler/site-crawler.ts` — fetches 8 paths regardless of `robots.txt` directives.
**Risk**: Legal / ToS violation. Site owners may block IP.
**Fix**: Fetch `/robots.txt` first, parse via `robots-parser`, skip disallowed paths. Always honor `Crawl-delay`.

## H9 — Brand-intelligence crawler has no domain allowlist; SSRF possible
**Where**: User submits arbitrary URL → server fetches. No check against `localhost`, `127.0.0.1`, `169.254.169.254` (AWS metadata), `10.0.0.0/8`, `192.168.0.0/16`.
**Risk**: SSRF — read internal metadata service, scan private network.
**Fix**: In `HttpFetcher.fetchHtml`, resolve URL hostname → reject if `lookup` returns RFC1918 / loopback / link-local. Use `lookup({hostname}, {all: true})`, block all results in those ranges.

## H10 — Missing CSRF protection on cookie-bearing routes
**Where**: Frontend uses `Authorization: Bearer` header (good) but also sets `psy_authed` + `psy_super` cookies for middleware. If a route ever switched to cookie auth, no CSRF token.
**Risk**: Currently low because no cookie-auth endpoints. Flag if cookie auth is added.
**Fix**: Document — JWT body auth only. Add `SameSite=Strict` on `psy_authed` (currently `Lax`).

## H11 — Brands logo upload accepts SVG without sanitization
**Where**: `brands.service.ts:uploadLogo` — `image/svg+xml` allowed.
**Risk**: SVG can contain `<script>` → stored XSS when rendered in dashboard.
**Fix**: Run SVG through DOMPurify or strip on server: parse XML, reject if `<script>`, `<foreignObject>`, or `on*` attributes present.

## H12 — Storage service grants `ACL: private` but presigned URLs never used
**Where**: `storage.service.ts` — uploads private, then returns `${publicEndpoint}/${bucket}/${key}` as direct URL. URL won't work without presign.
**Risk**: Frontend gets broken URL OR S3 bucket gets misconfigured to public for it to work.
**Fix**: Either store as `public-read` (acceptable for marketing assets) OR generate presigned GET URLs on read. Add `StorageService.presignedGet(key, ttlSeconds)`.

## H13 — `ContentPost.queueJobId` is the BullMQ job id but no index
**Where**: `social-publishing.service.ts:cancelExistingJob` looks up by `queueJobId` indirectly. `cancel()` uses `post.queueJobId` directly via `queue.getJob`. No DB lookup by that field, OK. But `publishNow` updates without explicit job removal verification — confirm by reading queue first.
Real index gap: `ContentPost.externalPostId` is unindexed but queried in webhook handler. Add `@@index([externalPostId])`.

## H14 — Test coverage gap: critical controllers untested
**Where**: No spec files for:
- `analytics.controller.ts`
- `billing.controller.ts`
- `crm.controller.ts`
- `social-publishing.controller.ts`
- `brand-intelligence.controller.ts`
- `ai.controller.ts`
- `admin.controller.ts`
- `content.controller.ts` (controller tests exist for brands + organizations + auth only)
**Risk**: Route wiring bugs ship silently (wrong @Roles decorator, missing @Public, swapped @Param names).
**Fix**: At minimum, add wiring tests asserting decorator metadata + service method called with right args. Pattern already established in `organizations.controller.spec.ts`.

---

# Medium

## M1 — `AnalyticsEvent` partitioned table not auto-extended
**Where**: `sql/001_init.sql` bootstrap creates only `analytics_events_2026_01` + `02`. No cron job creates next month's partition.
**Risk**: After 2026-03-01, inserts fail with "no partition of relation".
**Fix**: BullMQ repeatable job that runs daily, creates next-month partition if missing. Or install `pg_partman` + retention policy.

## M2 — Hard-coded date `2026-01-01` in DDL
**Where**: Same. Will be stale immediately after deploy in 2027.
**Fix**: Migration script computes "current month - 1" → "+6" months dynamically.

## M3 — Missing indexes
| Table | Missing index | Query that needs it |
|---|---|---|
| `content_posts` | `(externalPostId) WHERE externalPostId IS NOT NULL` | webhook lookups |
| `subscriptions` | `(externalCustomerId)` | Stripe webhook reverse lookup |
| `lead_tasks` | `(brandId, dueAt) WHERE status='OPEN'` | due-task list |
| `lead_notes` | `(createdById, createdAt DESC)` | per-author activity |
| `invitations` | `(email)` | accept-invite flow looks up by hash, but expiry sweep wants email |
| `ai_credit_ledger` | `(organizationId, reason, createdAt DESC)` | filtered ledger UI |
| `usage_records` | `(metric, periodEnd DESC)` | platform-wide metric trending |
| `oauth_states` | `(expiresAt) WHERE usedAt IS NULL` | expiry sweep |
| `email_verification_tokens` | `(expiresAt) WHERE usedAt IS NULL` | same |
| `password_reset_tokens` | `(expiresAt) WHERE usedAt IS NULL` | same |
| `analytics_events` | `(brandId, occurredAt DESC) WHERE brandId IS NOT NULL` | brand-only timeline |
| `content_generations` | `(organizationId, createdById, createdAt DESC)` | "my drafts" view |

**Fix**: Add to schema + migration. Use partial indexes where applicable.

## M4 — Token cleanup never runs
**Where**: `RefreshToken`, `EmailVerificationToken`, `PasswordResetToken`, `OAuthState` accumulate forever.
**Risk**: Table bloat. Eventually slow scans.
**Fix**: Daily cron `DELETE FROM <table> WHERE expiresAt < now() - interval '30 days'`. Run via BullMQ repeatable.

## M5 — `bcrypt` cost 12 may be slow on small dynos
**Where**: `auth.service.ts:BCRYPT_ROUNDS = 12`. ~250ms per hash. Login + register both block event loop.
**Fix**: Move to `argon2id` (better security per cost) OR keep bcrypt at 12 (acceptable). If on Node single-core deploy, drop to 11 for register only.

## M6 — `OAuthState.userId` references User but no FK constraint
**Where**: `schema.prisma:OAuthState` — `userId String @db.Uuid` without `@relation`.
**Risk**: Dangling references possible.
**Fix**: Add `@relation(fields: [userId], references: [id], onDelete: Cascade)`.

## M7 — `CrmService.listLeads` `q` filter uses `mode: 'insensitive'` on un-indexed text
**Where**: `crm.service.ts:listLeads` — case-insensitive contains scan.
**Risk**: Sequential scan on millions of leads.
**Fix**: Add `pg_trgm` GIN indexes:
```sql
CREATE INDEX idx_leads_email_trgm ON leads USING gin (email gin_trgm_ops);
CREATE INDEX idx_leads_company_trgm ON leads USING gin (company gin_trgm_ops);
```

## M8 — Same applies to `AdminService.listUsers` / `listOrgs` q filter
**Where**: cross-org search. With 100k users → table scan.
**Fix**: Trigram indexes on `users.email`, `users.firstName`, `organizations.name`, `organizations.slug`.

## M9 — `ContentService.parseChannelOutput` regex on every char
**Where**: AD_COPY parser runs nested matchAll twice (headlines + bodies) — fine for AI output (≤1KB) but no upper bound.
**Fix**: Cap input to first 8000 chars before regex.

## M10 — API inconsistency: error response shape varies
- DTO validation failures: NestJS default `{ statusCode, message: string[], error }`.
- `ApiError` thrown by services: `{ statusCode, message: string }`.
- Custom `QuotaExceededError`: `{ statusCode, code, metric, used, limit }`.
- Stripe errors propagate raw text.

**Fix**: Global `HttpExceptionFilter` that normalizes to `{ statusCode, code, message, details? }`. Front-end client only handles `ApiError`. Add `code` for every domain-specific error.

## M11 — API inconsistency: pagination
Some routes accept `take`, some accept implicit limit, some return all. `listLeads` caps at 500, `listMembers` at unlimited, `listInvitations` unlimited, content list defaults to 50.
**Fix**: Standardize on `?limit=N&cursor=X` (cursor-based). Implement once in shared helper.

## M12 — API inconsistency: brand-scope routing
- `/brands/:brandId/content` (good)
- `/brands/:brandId/ai/text` (good)
- `/social/connect/start` with `brandId` in BODY (inconsistent — should be `/brands/:brandId/social/connect/start`)
- `/admin/feature-flags/:key/assignments` body has `organizationId` (OK — admin scope)

**Fix**: Move OAuth-start under `/brands/:brandId/social/connect`.

## M13 — Code duplication: `loadBrand`/`assertSameOrg` repeated in 7 services
**Where**: `organizations`, `brands`, `content`, `ai`, `crm`, `analytics`, `brand-intelligence`.
**Fix**: Extract `TenantScopeService.requireBrand(brandId, actor)` returning `Brand`. Inject everywhere. Saves ~150 lines.

## M14 — Code duplication: `toDto` mappers verbose
Every service has private `toXxxDto`. Mostly mechanical copy.
**Fix**: Either accept it (clearest) or use `class-transformer.plainToInstance(Dto, row)`. Recommend keep — explicit is better than auto for API contracts.

## M15 — Code duplication: role-allowlist arrays
`MUTATE_ROLES`, `ADMIN_ROLES` defined per-service.
**Fix**: Single `auth/role-presets.ts` constants: `MUTATE_TIER`, `MANAGE_TIER`, `OWN_TIER`.

## M16 — Missing validation on `properties` JSONB fields
**Where**: `AnalyticsEvent.properties`, `Lead.customFields`, `ContentGeneration.metadata` accept arbitrary JSON. No schema enforcement.
**Risk**: Garbage input bloats rows; injection via key-prefix collisions if downstream code does `properties[key]` directly.
**Fix**: At service boundary, size-cap (`JSON.stringify(obj).length < 16384`). Reject keys starting with `$`, `__`. Document via OpenAPI.

## M17 — Missing rate limit on token-bearing endpoints
**Where**: `/auth/reset-password`, `/auth/verify-email`, `/invitations/accept`. No throttle.
**Risk**: Brute-force token guessing (32+ char tokens are infeasible to guess but still — defense in depth).
**Fix**: `@Throttle({ default: { ttl: 60_000, limit: 5 } })`.

## M18 — Missing test coverage on bug-risky paths
- `BillingService.handleWebhook` — only 3 event types covered.
- `SocialPublishingService.recordWebhook` — only signature-invalid branch.
- `AnalyticsService.timeseries` — `$queryRaw` path uncovered (would need pg test container).
- `AdminService.billingOverview` — math edge cases (annual interval, missing tier).
- `BrandIntelligence` `BrandProfileBuilder.build` — happy path missing.
- `ContentService.parseChannelOutput` — covered (good).

---

# Low

## L1 — `console.log` / `console.error` calls leaked into production paths
**Where**: `crawler/site-crawler.ts` (debug logger OK), `auth.service.ts` (uses `this.logger`), `main.ts:bootstrap catch` uses `console.error`. Acceptable for bootstrap. No actual leakage.
**Note**: clean.

## L2 — `Decimal` from Prisma not normalized in DTOs
**Where**: `AnalyticsEvent.value` is `Decimal`. `AnalyticsService.timeseries` does `Number(value)` — precision loss for monetary amounts > ~9 quadrillion. Fine for revenue cents.

## L3 — `ContentGeneration.userPrompt` capped at 8000 chars but JSON `properties` unbounded
See M16.

## L4 — `BrandColor.hex` stored as text, no enforcement at DB level
Could use `CHECK (hex ~ '^#[0-9A-F]{6}$')` for safety.

## L5 — Frontend leaks `psy_super` cookie even on logout
**Where**: `clearTokens` in `lib/auth/session.ts` clears `psy_authed` but not `psy_super`.
**Fix**: One-line — clear both.

## L6 — Frontend `apiFetch` does not retry idempotent GETs on transient errors
**Fix**: React Query already does (`retry: 2`). Acceptable.

## L7 — `@Body()` accepts any shape; some controllers omit DTO class
Check: `social-webhook.controller.ts:receive(@Body() body: unknown)`. By design for webhook. OK.

## L8 — Plan code uniqueness on `Plan.code` but Stripe Price ID also unique without normalized casing
Minor — Stripe IDs case-sensitive anyway.

## L9 — `SuperAdminGuard` re-queries DB on every request
Acceptable for revocation immediacy but adds 1 query per admin call. Cache for 30s in Redis if traffic grows.

## L10 — Mailer logs only — no actual send
By design (stub). Wire to Resend/SES before launch.

## L11 — Missing OpenAPI tags for some endpoints (e.g., webhook receivers)
Cosmetic.

---

# Recommended priorities

**This sprint (critical security)**:
1. C1 social token encryption + migration
2. C2 prod secret validation
3. C3 AI credit reservation in service runner
4. C4 Stripe webhook idempotency
5. C5 + M17 webhook + token-endpoint throttling
6. C6 refresh token race fix
7. C7 body size cap

**Next sprint (high-impact reliability)**:
8. H2 audit log infrastructure + emissions
9. H8 + H9 crawler robots.txt + SSRF guard
10. H11 SVG sanitization
11. H12 presigned URLs OR public ACL decision
12. H14 controller test coverage pass

**Within month (quality + scale)**:
13. M1 + M2 partition auto-create cron
14. M3 missing indexes
15. M4 token cleanup cron
16. M10 normalized error response shape
17. M13 + M15 dedupe tenant/role helpers

**Backlog (incremental)**:
18. M11 cursor pagination standard
19. M5 argon2id eval
20. M16 JSONB validation
21. L5 cookie cleanup
22. Remaining medium + low items

---

# One-line summary

Foundation is sound. Critical gaps: **social tokens unencrypted**, **AI usage unmetered**, **no webhook idempotency**, **no audit emission**, **crawler is SSRF vector**. Everything else is hygiene.
