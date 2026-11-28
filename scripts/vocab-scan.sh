#!/usr/bin/env bash
# The stale-term scan for the co-op re-cut vocabulary (harness-td/027 R2).
# Exits 0 when no stale term survives on the scanned surfaces.
# Usage: scripts/vocab-scan.sh [paths...]   (default: the product trees)
set -u
cd "$(dirname "$0")/.."

default_paths=(
  htd-spacetime/src htd-spacetime/tests htd-spacetime/Cargo.toml
  data htd-web/src htd-web/tests htd-web/PRODUCT.md htd-web/DESIGN.md
  htdctl/src htdctl/tests htdctl/README.md htdctl/package.json
  htd-server htd-service docs scripts server.sh
  AGENTS.md README.md biome.json mise.toml
)

paths=()
if [ "$#" -gt 0 ]; then
  paths=("$@")
else
  for p in "${default_paths[@]}"; do [ -e "$p" ] && paths+=("$p"); done
fi

hits=$(rg -i --no-heading \
  -g '!**/node_modules/**' -g '!**/dist/**' -g '!**/pnpm-lock.yaml' \
  '\b(integrity|journal)\b|htd_server|htd-front|HtdServer' \
  "${paths[@]}" 2>/dev/null | grep -v 'keel:' || true)

if [ -n "$hits" ]; then
  printf '%s\n' "$hits"
  exit 1
fi
echo "vocab scan: clean"
