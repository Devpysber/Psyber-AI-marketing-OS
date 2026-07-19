# Psyber AI Marketing OS

Production-grade multi-tenant AI Marketing Operating System.

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, TailwindCSS, Shadcn UI |
| Backend | NestJS, TypeScript |
| Database | PostgreSQL + Prisma |
| Cache | Redis |
| Queue | BullMQ |
| Storage | S3-compatible (MinIO in dev) |
| Auth | JWT (access + refresh), RBAC |
| Infra | Docker, Docker Compose |
| Monorepo | pnpm workspaces + Turborepo |

## Structure

```
.
├── apps/
│   ├── api/                  # NestJS backend
│   └── web/                  # Next.js 15 frontend
├── packages/
│   ├── config/               # Env loading & Zod validation
│   ├── database/             # Prisma client + schema
│   ├── types/                # Shared TypeScript types
│   └── ui/                   # Shared Shadcn UI components
├── .github/workflows/        # CI/CD
├── docker-compose.yml        # Local dev stack
├── docker-compose.prod.yml   # Production overlay
├── pnpm-workspace.yaml
├── turbo.json
└── tsconfig.base.json
```

## Prerequisites

- Node.js `>=20.11.0` (see `.nvmrc`)
- pnpm `>=9.0.0`
- Docker + Docker Compose

## Setup

```bash
# 1. Install deps
pnpm install

# 2. Copy env
cp .env.example .env

# 3. Start infra (Postgres, Redis, MinIO)
pnpm docker:up

# 4. Generate Prisma client + run migrations
pnpm db:generate
pnpm db:migrate

# 5. Start dev servers
pnpm dev
```

| Service | URL |
|---|---|
| Web | http://localhost:3000 |
| API | http://localhost:4000/api/v1 |
| Swagger | http://localhost:4000/api/v1/docs |
| MinIO Console | http://localhost:9001 |

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Run all apps in dev mode |
| `pnpm build` | Build all apps & packages |
| `pnpm lint` | Lint workspace |
| `pnpm test` | Run all tests |
| `pnpm typecheck` | Typecheck workspace |
| `pnpm format` | Format with Prettier |
| `pnpm db:migrate` | Run Prisma migrations |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm docker:up` | Start docker stack |
| `pnpm docker:down` | Stop docker stack |

## Packages

- **`@psyber/api`** — NestJS backend. Helmet, CORS, validation, throttling, Swagger.
- **`@psyber/web`** — Next.js 15 App Router. RSC, Tailwind, Shadcn UI.
- **`@psyber/database`** — Prisma client singleton + schema. Tenant + User root models.
- **`@psyber/types`** — Shared types & Zod schemas.
- **`@psyber/config`** — Env schema validated with Zod.
- **`@psyber/ui`** — Shared UI primitives.

## Multi-Tenancy

Tenant isolation enforced at the data layer via `tenantId` foreign key on every tenant-scoped model. RBAC roles: `OWNER`, `ADMIN`, `MEMBER`, `VIEWER`.

## Auth

JWT access token (15m) + refresh token (7d). Secrets in env. Refresh rotation handled in API layer.

## CI/CD

GitHub Actions:

- **`ci.yml`** — install, lint, typecheck, test (Postgres + Redis services), build.
- **`docker.yml`** — multi-stage Docker build, push to GHCR on `main` + tags.
- **`dependabot.yml`** — weekly updates for npm, Actions, Docker.

## Docker

Multi-stage Dockerfiles per app: `base → deps → development → build → production`. Dev compose mounts source for hot reload. Prod compose uses production targets.

## Status

Scaffold only. No business logic.
