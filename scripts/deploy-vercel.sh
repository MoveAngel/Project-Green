#!/usr/bin/env bash
set -euo pipefail

# Deterministic Vercel deployment pipeline for standalone prod/ root.
# Strictly WSL / Linux Bash.
# Usage:
#   ./scripts/deploy-vercel.sh                 # Preview deployment
#   ./scripts/deploy-vercel.sh --prod          # Production deployment
#   ./scripts/deploy-vercel.sh --fresh-install # Force clean npm install in prod/
#   ./scripts/deploy-vercel.sh --dry-run       # Sync + build verification only (no deploy)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROD_DIR="$ROOT_DIR/prod"

DEPLOY_PROD=0
FRESH_INSTALL=0
DRY_RUN=0

for arg in "$@"; do
  case "$arg" in
    --prod)
      DEPLOY_PROD=1
      ;;
    --fresh-install)
      FRESH_INSTALL=1
      ;;
    --dry-run|--build-only)
      DRY_RUN=1
      ;;
    *)
      echo "[deploy-vercel] Unknown option: $arg" >&2
      echo "Usage: $0 [--prod] [--fresh-install] [--dry-run]" >&2
      exit 1
      ;;
  esac
done

# 1. Sync dev/ -> prod/
bash "$ROOT_DIR/scripts/sync-prod.sh"

# 2. Ensure standalone prod/node_modules are installed
if [[ ! -d "$PROD_DIR/node_modules" || "$FRESH_INSTALL" -eq 1 ]]; then
  echo "[deploy-vercel] Installing standalone dependencies in prod/..."
  npm --prefix "$PROD_DIR" install --no-audit --no-fund
fi

# 3. Standalone TypeScript + Vite build verification gate
echo "[deploy-vercel] Running standalone prod build & API typecheck..."
npm --prefix "$PROD_DIR" run build
npm --prefix "$PROD_DIR" run typecheck:api

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[deploy-vercel] --dry-run: sync + build verified OK; skipping Vercel deploy."
  exit 0
fi

if [[ -z "${VERCEL_TOKEN:-}" ]] && ! npx --no-install vercel whoami >/dev/null 2>&1 && ! [[ -d "$PROD_DIR/.vercel" ]]; then
  echo "[deploy-vercel] WARN: Vercel CLI not logged in/linked. Run 'npx vercel login' or use --dry-run." >&2
fi

# 4. Deploy via Vercel CLI using prod/ as cwd (preserving prod/.vercel linkage)
VERCEL_ARGS=(deploy --cwd "$PROD_DIR")
if [[ "$DEPLOY_PROD" -eq 1 ]]; then
  VERCEL_ARGS+=(--prod)
fi

echo "[deploy-vercel] Executing: npx vercel ${VERCEL_ARGS[*]}"
npx vercel "${VERCEL_ARGS[@]}"
