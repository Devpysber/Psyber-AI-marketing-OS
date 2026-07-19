# syntax=docker/dockerfile:1.7
ARG NODE_VERSION=20.11.0

#############################
# Base
#############################
FROM node:${NODE_VERSION}-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl

#############################
# Deps
#############################
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* .npmrc ./
COPY turbo.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/config/package.json ./packages/config/
COPY packages/database/package.json ./packages/database/
COPY packages/types/package.json ./packages/types/
RUN pnpm install --frozen-lockfile || pnpm install

#############################
# Development
#############################
FROM base AS development
ENV NODE_ENV=development
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm --filter @psyber/database generate || true
EXPOSE 4000
CMD ["pnpm", "--filter", "@psyber/api", "dev"]

#############################
# Build
#############################
FROM base AS build
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm --filter @psyber/database generate || true
RUN pnpm --filter @psyber/api... build
RUN pnpm prune --prod

#############################
# Production
#############################
FROM node:${NODE_VERSION}-alpine AS production
RUN apk add --no-cache libc6-compat openssl tini
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/packages ./packages
EXPOSE 4000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/api/dist/main.js"]
