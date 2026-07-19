# Hostinger VPS Deployment

Complete stack on a single Hostinger VPS (Ubuntu 22.04 LTS, 4 vCPU / 8 GB RAM minimum for `docker-compose.prod.yml`).

## What deploys

| Container | Role | Port (internal) |
|---|---|---|
| `nginx` | TLS termination, reverse proxy, static caching, rate limiting | 80, 443 |
| `web` | Next.js 15 (standalone) | 3000 |
| `api` | NestJS HTTP | 4000 |
| `worker` | Same image as api, runs BullMQ processors | — |
| `postgres` | Data | 5432 |
| `redis` | Cache + queue + rate limits (AOF + snapshots) | 6379 |
| `prometheus` | Metrics scrape (30d retention) | 9090 |
| `grafana` | Dashboards | 3000 |
| `loki` | Log storage (30d retention) | 3100 |
| `promtail` | Ships container logs to Loki | — |
| `backup` | Cron container running nightly `pg_dump` | — |

## One-time VPS bootstrap

Log in as `root`:

```bash
# copy scripts to VPS (from your laptop)
scp -r deploy root@<vps-ip>:/root/

# on the VPS
export DOMAIN=yourdomain.com
export API_DOMAIN=api.yourdomain.com
export GRAFANA_DOMAIN=grafana.yourdomain.com
export ADMIN_EMAIL=you@yourdomain.com
bash /root/deploy/scripts/bootstrap-vps.sh
```

Script installs Docker + Compose, UFW firewall (22/80/443), fail2ban, unattended-upgrades, 2GB swap, non-root `psyber` user, disables password + root SSH login, issues Let's Encrypt certs, sets certbot cron.

## DNS

Point A records at your VPS IP:
```
yourdomain.com          A   <vps-ip>
api.yourdomain.com      A   <vps-ip>
grafana.yourdomain.com  A   <vps-ip>
```

## First deploy

```bash
# SSH as psyber user
ssh psyber@<vps-ip>

# clone
sudo -u psyber -H git clone https://github.com/Devpysber/Psyber-AI-marketing-OS /srv/psyber/app
cd /srv/psyber/app

# env
cp .env.example .env
vi .env
```

**Required `.env` values** (production):

```bash
NODE_ENV=production
POSTGRES_USER=psyber
POSTGRES_PASSWORD=<openssl rand -base64 32>
POSTGRES_DB=psyber_marketing_os
POSTGRES_HOST=postgres
DATABASE_URL=postgresql://psyber:<same-password>@postgres:5432/psyber_marketing_os?schema=public

REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<openssl rand -base64 32>
REDIS_URL=redis://:<same-password>@redis:6379

API_PORT=4000
API_HOST=0.0.0.0
API_GLOBAL_PREFIX=api/v1
CORS_ORIGINS=https://yourdomain.com
NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1
NEXT_PUBLIC_APP_URL=https://yourdomain.com

JWT_ACCESS_SECRET=<openssl rand -base64 48>
JWT_REFRESH_SECRET=<openssl rand -base64 48>
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Sentry (create at sentry.io)
SENTRY_DSN=https://xxx@sentry.io/xxx
SENTRY_TRACES_SAMPLE_RATE=0.1

# Prom auth
METRICS_BEARER_TOKEN=<openssl rand -base64 32>

# Grafana admin
GRAFANA_ADMIN_PASSWORD=<openssl rand -base64 24>
GRAFANA_ROOT_URL=https://grafana.yourdomain.com

# Mailer — pick ONE
MAIL_PROVIDER=resend            # or sendgrid, ses
MAIL_FROM_EMAIL=no-reply@yourdomain.com
RESEND_API_KEY=re_xxx
# SENDGRID_API_KEY=SG.xxx
# AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_REGION (for SES)

# AI providers (at least one)
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GOOGLE_API_KEY=...

# Stripe
STRIPE_SECRET_KEY=sk_live_...
STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# S3-compatible (MinIO not deployed in prod; use Hostinger Object Storage or AWS S3)
S3_ENDPOINT=https://s3.eu-central-1.amazonaws.com
S3_REGION=eu-central-1
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_BUCKET=psyber-assets
S3_FORCE_PATH_STYLE=false
```

**Write Prometheus token file** (must exist inside prometheus container):
```bash
mkdir -p deploy/prometheus
echo "$METRICS_BEARER_TOKEN" > deploy/prometheus/metrics.token
```

## Bring up

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec api pnpm db:migrate:deploy
```

Verify:
```bash
curl -f https://api.yourdomain.com/api/v1/health
```

Promote first super admin:
```bash
docker compose -f docker-compose.prod.yml exec postgres \
  psql -U psyber -d psyber_marketing_os \
  -c "UPDATE users SET is_super_admin = true WHERE email = 'you@yourdomain.com';"
```

## Subsequent deploys

```bash
cd /srv/psyber/app
bash deploy/scripts/deploy.sh
```

Pulls main, builds images, runs migrations, restarts services, health-checks.

## Backups

- Nightly `pg_dump` runs inside the `backup` container at 02:00 UTC (see `deploy/postgres/crontab`).
- 14-day rotation on disk at `/srv/psyber/app/deploy/postgres/backups/`.
- Off-site copy: set `BACKUP_S3_BUCKET` in `.env` + install AWS CLI in the backup container image.

**Restore**:
```bash
bash deploy/scripts/restore.sh deploy/postgres/backups/psyber-<timestamp>.sql.gz
```

## Monitoring

- **Grafana** — `https://grafana.yourdomain.com`, login `admin` / `$GRAFANA_ADMIN_PASSWORD`. Datasources (Prometheus + Loki) auto-provisioned.
- **Prometheus** — internal only, scraped by Grafana. Metrics exposed at `/api/v1/metrics` on api + worker (bearer token gated).
- **Loki** — receives all container logs via Promtail. Query in Grafana Explore: `{service="api"}`.
- **Sentry** — errors + traces auto-report when `SENTRY_DSN` set.

## Redis persistence

`redis` runs with `--appendonly yes --appendfsync everysec` + RDB snapshots (`900 1 300 10 60 10000`) + `maxmemory 512mb` + `allkeys-lru`. AOF fsync on failure: at most 1s of writes lost. AOF file at `/data/appendonly.aof` inside `redis_data` volume.

## TLS renewal

Certbot cron installed by bootstrap:
```
0 3 * * * certbot renew --quiet --deploy-hook "docker exec psyber-nginx-1 nginx -s reload"
```

## Firewall

UFW open ports: **22, 80, 443 only**. Postgres/Redis/etc bind to Docker network, not host.

## Sizing guide

| Load | vCPU | RAM | Disk |
|---|---|---|---|
| Dev / <10 orgs | 2 | 4 GB | 40 GB SSD |
| Prod / <500 orgs | 4 | 8 GB | 100 GB SSD |
| Prod / <5k orgs | 8 | 16 GB | 250 GB SSD + separate DB VPS |

For >5k orgs, migrate Postgres to a managed instance and add a second app VPS behind a load balancer.

## Known gaps

Before you go live, address items in `docs/tech-debt-report.md` — especially **C1 (encrypt social tokens)**, **C2 (secret validation)**, **C3 (AI credit reservation)**, **C4 (Stripe webhook idempotency)**, **H9 (crawler SSRF guard)**.
