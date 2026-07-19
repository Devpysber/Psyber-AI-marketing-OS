#!/usr/bin/env bash
# Zero-downtime deploy: pull → build → migrate → recreate services.
# Run as `psyber` user inside /srv/psyber/app.
set -euo pipefail

BRANCH="${BRANCH:-main}"
COMPOSE_FILE="docker-compose.prod.yml"

echo "==> git pull origin $BRANCH"
git fetch --all --prune
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "==> building images"
docker compose -f "$COMPOSE_FILE" build --pull

echo "==> running database migrations"
docker compose -f "$COMPOSE_FILE" run --rm api pnpm db:migrate:deploy

echo "==> restarting services (rolling)"
docker compose -f "$COMPOSE_FILE" up -d --remove-orphans

echo "==> pruning old images"
docker image prune -f

echo "==> health check"
sleep 5
curl -fsS "http://localhost:80/api/v1/health" >/dev/null && echo "API healthy" || {
  echo "health check FAILED — check: docker compose logs api"
  exit 1
}

echo "==> deploy complete"
