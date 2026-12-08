#!/usr/bin/env bash
# Install packages, update the database, build API and web. Runs as the vidya user.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
export NODE_OPTIONS="--max-old-space-size=1536"
pnpm install --frozen-lockfile
pnpm --filter @vidya/db build   # Prisma client + shared code (dist) used by API and web
pnpm db:deploy
pnpm --filter @vidya/api build
pnpm --filter @vidya/web build
