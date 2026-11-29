#!/bin/sh
# server.sh — the self-building game-sprite entry (027 R51-R53).
#
#   sh server.sh [--fresh-world]
#
# Runs from the clone root. Builds with the IMAGE's toolchain (no mise),
# stages the six canonical payloads under /srv/htd/payload, then hands the
# bring-up to scripts/setup-sprite.sh. The clone is the host's to make;
# this script never clones and never embeds a credential.
# Every step checks, then acts: a re-run rebuilds only what changed.

set -eu

ROOT=/srv/htd
PAYLOAD=$ROOT/payload
BIN=$ROOT/bin
SHIM=$ROOT/shim
STAGE=$ROOT/stage
LOGS=$ROOT/logs
SECRETS=$ROOT/secrets.env
HOME_OF_SPACETIME=$ROOT/home
FRESH=0

log() { printf '[server] %s\n' "$*"; }
die() { printf '[server] FATAL: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
usage: sh server.sh [--fresh-world]

Build the sim, service, watch and door from this clone, stage the six
canonical artifacts in /srv/htd/payload, then hand bring-up to
scripts/setup-sprite.sh.

  --fresh-world  delete database `htd` before publishing (a new roster)
  --help         print this usage and exit without touching the sprite
EOF
}

# --help exits before any directory, install, download or build.
for arg in "$@"; do
  case "$arg" in
    --fresh-world) FRESH=1 ;;
    --help | -h) usage; exit 0 ;;
    *) printf '[server] FATAL: unknown flag %s\n' "$arg" >&2; usage >&2; exit 2 ;;
  esac
done

# ---- step 1: preflight ----------------------------------------------------
for tool in git curl tar python3 node npm cargo rustup mix; do
  command -v "$tool" >/dev/null 2>&1 || die "image is missing $tool — install it in the sprite image, not through mise"
done
REPO=$(pwd)
[ -f "$REPO/scripts/setup-sprite.sh" ] || die "run sh server.sh from the clone root (scripts/setup-sprite.sh not found)"
[ -d "$REPO/htd-spacetime" ] || die "run sh server.sh from the clone root (htd-spacetime not found)"
log "preflight ok; clone=$REPO fresh-world=$FRESH"
mkdir -p "$ROOT" "$PAYLOAD" "$BIN" "$SHIM" "$STAGE" "$LOGS" "$HOME_OF_SPACETIME"

hash_of() { sha256sum "$1" | cut -d' ' -f1; }
sha_ok() { printf '%s  %s\n' "$1" "$2" | sha256sum -c - >/dev/null 2>&1; }
staged_matches() { [ -f "$1" ] && [ -f "$2" ] && [ "$(hash_of "$1")" = "$(hash_of "$2")" ]; }

# Source hashes gate a rebuild; staged artifact hashes gate a copy.
source_hash() {
  (cd "$1" && find . \( -name node_modules -o -name dist -o -name _build \
      -o -name deps -o -name target -o -name .git \) -prune -o -type f -print \
    | LC_ALL=C sort | xargs -r sha256sum | sha256sum | cut -d' ' -f1)
}
src_stamp_matches() { # project path, stamp file, built artifact
  [ -f "$3" ] && [ -f "$2" ] && [ "$(cat "$2")" = "$(source_hash "$REPO/$1")" ]
}
mark_built() { source_hash "$REPO/$1" > "$2"; }

# Deterministic tar: identical contents give identical sha256 on a re-run,
# so setup-sprite's hash stamps do not churn.
tar_dir() { tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -czf "$2" -C "$1" .; }
stage_artifact() { # built file, canonical payload name
  if ! staged_matches "$1" "$PAYLOAD/$2"; then
    cp -f "$1" "$PAYLOAD/$2" || die "cannot stage $2"
  fi
  log "staged $2 (sha256 $(hash_of "$PAYLOAD/$2"))"
}

# ---- step 2: install only what the image lacks ----------------------------
if rustup target list --installed 2>/dev/null | grep -qx wasm32-unknown-unknown; then
  log "wasm32-unknown-unknown target present — skipped"
else
  rustup target add wasm32-unknown-unknown || die "rustup target add wasm32-unknown-unknown failed"
  log "wasm32-unknown-unknown target installed"
fi

export PATH="$(npm prefix -g)/bin:$PATH"   # npm 12 installs global shims outside the image PATH
if command -v pnpm >/dev/null 2>&1 && [ "$(pnpm --version 2>/dev/null)" = "12.23.0" ]; then
  log "pnpm 12.23.0 present — skipped"
else
  npm install -g --allow-scripts=pnpm --no-audit --no-fund pnpm@12.23.0 || die "pnpm 12.23.0 install failed"
  [ "$(pnpm --version 2>/dev/null)" = "12.23.0" ] || die "pnpm --version is not 12.23.0 after install"
  log "pnpm 12.23.0 installed"
fi

SPACETIME_CLI=$BIN/spacetimedb-cli
SPACETIME_STANDALONE=$BIN/spacetimedb-standalone
SPACETIME_TAR_URL="https://github.com/clockworklabs/SpacetimeDB/releases/download/v2.16.3/spacetime-x86_64-unknown-linux-gnu.tar.gz"
SPACETIME_SHA256="e2731e956a339d01a75500b164e7922fa3dd02a7315aecd35ed22d61a13fb338"
spacetime_ok() {
  [ -x "$SPACETIME_CLI" ] && [ -x "$SPACETIME_STANDALONE" ] \
    && "$SPACETIME_CLI" --version 2>/dev/null | grep -q '2\.16' \
    && "$SPACETIME_STANDALONE" --version 2>/dev/null | grep -q '2\.16'
}
if spacetime_ok; then
  log "spacetime 2.16.3 cli and standalone present in $BIN — skipped"
else
  # Same pin and tarball setup-sprite.sh uses; it finds the cached file here.
  SPACETIME_TAR=$PAYLOAD/spacetime-x86_64-unknown-linux-gnu.tar.gz
  if ! [ -f "$SPACETIME_TAR" ] || ! sha_ok "$SPACETIME_SHA256" "$SPACETIME_TAR"; then
    log "downloading spacetime 2.16.3 release tarball"
    curl -fL --retry 3 -o "$SPACETIME_TAR" "$SPACETIME_TAR_URL" || die "spacetime tarball download failed"
  fi
  sha_ok "$SPACETIME_SHA256" "$SPACETIME_TAR" || die "spacetime tarball sha256 mismatch"
  EXTRACT=$(mktemp -d "$ROOT/extract.XXXXXX")
  tar xzf "$SPACETIME_TAR" -C "$EXTRACT" || die "spacetime tarball extract failed"
  CLI_CAND=$(find "$EXTRACT" -type f -name spacetimedb-cli | head -1)
  STANDALONE_CAND=$(find "$EXTRACT" -type f -name spacetimedb-standalone | head -1)
  [ -n "$CLI_CAND" ] && [ -n "$STANDALONE_CAND" ] || die "spacetime tarball lacks spacetimedb-cli or spacetimedb-standalone"
  install -m 755 "$CLI_CAND" "$SPACETIME_CLI" || die "cannot install spacetimedb-cli"
  install -m 755 "$STANDALONE_CAND" "$SPACETIME_STANDALONE" || die "cannot install spacetimedb-standalone"
  rm -rf "$EXTRACT"
  spacetime_ok || die "spacetime 2.16.3 binaries do not exec on this image"
  log "spacetime 2.16.3 cli and standalone installed in $BIN"
fi

# Binaryen 133: verified upstream tarball, real static binary in $BIN/wasm-opt.
# The CLI calls wasm-opt with -all (compact imports), which the 2.16.3 schema
# inspector cannot read — the PATH shim below strips that flag for the build,
# and setup-sprite.sh calls $BIN/wasm-opt with -g -O2 only.
BINAREN_URL="https://github.com/WebAssembly/binaryen/releases/download/version_133/binaryen-version_133-x86_64-linux.tar.gz"
BINAREN_SHA256="2dc9c7813f5375db93d96ead4b78222fcc3e2677bbb832297af4797782a37489"
WASM_OPT=$BIN/wasm-opt
if [ -x "$WASM_OPT" ] && "$WASM_OPT" --version 2>/dev/null | grep -q 'version 133'; then
  log "wasm-opt 133 present at $WASM_OPT — skipped"
else
  BINAREN_TAR=$STAGE/binaryen-version_133-x86_64-linux.tar.gz
  if ! [ -f "$BINAREN_TAR" ] || ! sha_ok "$BINAREN_SHA256" "$BINAREN_TAR"; then
    log "downloading binaryen 133 release tarball"
    curl -fL --retry 3 -o "$BINAREN_TAR" "$BINAREN_URL" || die "binaryen tarball download failed"
  fi
  sha_ok "$BINAREN_SHA256" "$BINAREN_TAR" || die "binaryen tarball sha256 mismatch"
  EXTRACT=$(mktemp -d "$ROOT/extract.XXXXXX")
  tar xzf "$BINAREN_TAR" -C "$EXTRACT" || die "binaryen tarball extract failed"
  WOPT_CAND=$(find "$EXTRACT" -type f -name wasm-opt | head -1)
  [ -n "$WOPT_CAND" ] || die "binaryen tarball lacks wasm-opt"
  install -m 755 "$WOPT_CAND" "$WASM_OPT" || die "cannot install wasm-opt"
  rm -rf "$EXTRACT"
  [ -x "$WASM_OPT" ] && "$WASM_OPT" --version 2>/dev/null | grep -q 'version 133' \
    || die "wasm-opt 133 does not exec on this image"
  log "wasm-opt 133 installed at $WASM_OPT"
fi
if ! [ -x "$SHIM/wasm-opt" ]; then
  cat > "$SHIM/wasm-opt" <<EOF
#!/usr/bin/env bash
set -e
args=()
for arg in "\$@"; do
  case "\$arg" in
    -all|--all-features|--enable-compact-imports) ;;
    *) args+=("\$arg") ;;
  esac
done
exec "$WASM_OPT" "\${args[@]}"
EOF
  chmod 755 "$SHIM/wasm-opt"
fi
stage_artifact "$WASM_OPT" wasm-opt

# The repo's pins live in mise.toml; the image cannot be edited from here,
# so a mismatch is reported rather than fixed. The local story follows the
# pins (mise.toml); the deploy log says which side it built with.
pin() { sed -n "s|^[[:space:]]*\"\{0,1\}$1\"\{0,1\}[[:space:]]*=[[:space:]]*\"\([^\"]*\)\".*|\1|p" "$REPO/mise.toml" | head -1; }
found_rustc=$(rustc --version 2>/dev/null | awk '{print $2}')
found_elixir=$(elixir --version 2>/dev/null | tail -1 | sed 's/^Elixir \([^ ]*\).*/\1/')
found_otp=$(elixir --version 2>/dev/null | tail -1 | sed 's/.*OTP \([0-9]*\).*/\1/')
found_node=$(node --version 2>/dev/null | tr -d 'v')
found_pnpm=$(pnpm --version 2>/dev/null)
found_wasm=$("$WASM_OPT" --version 2>/dev/null | awk '{print $3}')
log "toolchain: rustc $found_rustc | elixir $found_elixir (OTP $found_otp) | node $found_node | pnpm $found_pnpm | wasm-opt $found_wasm"
for pair in \
	"rustc:$found_rustc:$(pin rust)" \
	"elixir:$found_elixir:$(pin elixir | sed 's/-otp-.*//')" \
	"otp:$found_otp:$(pin erlang)" \
	"node:$found_node:$(pin node)" \
	"pnpm:$found_pnpm:$(pin pnpm)" \
	"wasm-opt:$found_wasm:$(pin 'ubi:WebAssembly/binaryen' | sed 's/^version_//')"
do
	name=${pair%%:*}; rest=${pair#*:}; got=${rest%%:*}; want=${rest#*:}
	[ -n "$want" ] || continue
	[ "$got" = "$want" ] || log "WARN: $name is $got here, the repo pins $want — the image and the local story drift"
done

# ---- step 3: build the sim, service, watch and door -----------------------
SIM_SRC=$REPO/htd-spacetime/target/wasm32-unknown-unknown/release/htd_spacetime.wasm
if src_stamp_matches htd-spacetime "$ROOT/sim-build-hash" "$SIM_SRC" \
   && staged_matches "$SIM_SRC" "$PAYLOAD/htd_spacetime.wasm"; then
  log "sim sources and wasm unchanged — build skipped"
else
  log "building the sim: spacetime build -p htd-spacetime"
  (cd "$REPO" && PATH="$SHIM:$PATH" "$SPACETIME_CLI" build -p htd-spacetime) \
    || die "spacetime build failed"
  [ -f "$SIM_SRC" ] || die "spacetime build did not produce $SIM_SRC"
  mark_built htd-spacetime "$ROOT/sim-build-hash"
fi
stage_artifact "$SIM_SRC" htd_spacetime.wasm

SERVICE_BIN=$REPO/htd-service/_build/prod/rel/htd_service/bin/htd_service
if src_stamp_matches htd-service "$ROOT/service-build-hash" "$SERVICE_BIN"; then
  log "service sources unchanged — mix release skipped"
else
  log "building the service: mix local.hex --force; mix local.rebar --force; mix deps.get; MIX_ENV=prod mix release --overwrite"
  (cd "$REPO/htd-service" && mix local.hex --force && mix local.rebar --force \
    && mix deps.get && MIX_ENV=prod mix release --overwrite) \
    || die "htd-service release failed"
  [ -x "$SERVICE_BIN" ] || die "mix release did not produce $SERVICE_BIN"
  mark_built htd-service "$ROOT/service-build-hash"
fi
tar_dir "$REPO/htd-service/_build/prod/rel/htd_service" "$STAGE/htd_service.tar.gz" \
  || die "cannot tar the service release"
stage_artifact "$STAGE/htd_service.tar.gz" htd_service.tar.gz

if src_stamp_matches htd-web "$ROOT/web-build-hash" "$REPO/htd-web/dist/index.html"; then
  log "watch sources unchanged — pnpm build skipped"
else
  log "building the watch: slides deps; pnpm install --frozen-lockfile; VITE_DB_NAME=htd pnpm run build"
  # htd-web/tests/tokens.test.ts imports slides' token module, whose type-only
  # `react` import needs slides' own pnpm tree for tsc to typecheck the watch.
  (cd "$REPO/slides" && pnpm install --frozen-lockfile) || die "slides deps install failed"
  (cd "$REPO/htd-web" && pnpm install --frozen-lockfile \
    && VITE_DB_NAME=htd pnpm run build) || die "htd-web build failed"
  [ -f "$REPO/htd-web/dist/index.html" ] || die "htd-web build did not produce dist/index.html"
  mark_built htd-web "$ROOT/web-build-hash"
fi
tar_dir "$REPO/htd-web/dist" "$STAGE/web-dist.tar.gz" || die "cannot tar dist"
stage_artifact "$STAGE/web-dist.tar.gz" web-dist.tar.gz

if src_stamp_matches htdctl "$ROOT/door-build-hash" "$REPO/htdctl/dist/cli.js"; then
  log "door sources unchanged — pnpm build skipped"
else
  log "building the door: pnpm install --frozen-lockfile; pnpm run build"
  (cd "$REPO/htdctl" && pnpm install --frozen-lockfile && pnpm run build) \
    || die "htdctl build failed"
  [ -f "$REPO/htdctl/dist/cli.js" ] || die "htdctl build did not produce dist/cli.js"
  mark_built htdctl "$ROOT/door-build-hash"
fi
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  -czf "$STAGE/htdctl-dist.tar.gz" -C "$REPO/htdctl" dist package.json pnpm-lock.yaml \
  || die "cannot tar the door"
stage_artifact "$STAGE/htdctl-dist.tar.gz" htdctl-dist.tar.gz

tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  -czf "$STAGE/data-dist.tar.gz" -C "$REPO" data || die "cannot tar data"
stage_artifact "$STAGE/data-dist.tar.gz" data-dist.tar.gz

for name in htd_spacetime.wasm htd_service.tar.gz web-dist.tar.gz \
            htdctl-dist.tar.gz data-dist.tar.gz wasm-opt; do
  [ -s "$PAYLOAD/$name" ] || die "canonical payload $name is missing"
done

# ---- steps 5-6: hand off to the bring-up script, then print the door ------
SETUP_ARGS=""
if [ "$FRESH" -eq 1 ]; then SETUP_ARGS="--fresh-world"; fi
if [ -n "$SETUP_ARGS" ]; then
  (cd "$REPO" && bash scripts/setup-sprite.sh "$SETUP_ARGS") || die "setup-sprite.sh failed"
else
  (cd "$REPO" && bash scripts/setup-sprite.sh) || die "setup-sprite.sh failed"
fi

JOIN_CODE=$(grep '^HTD_JOIN_CODE=' "$SECRETS" | cut -d= -f2- || true)
[ -n "$JOIN_CODE" ] || die "join code missing from $SECRETS"
# The sprite's own public URL wins over any stale appliance default.
if [ -z "${PHX_HOST:-}" ]; then
  command -v sprite-env >/dev/null 2>&1 || die "cannot learn the sprite's public URL — set PHX_HOST"
  SPRITE_INFO=$(sprite-env info 2>/dev/null) || die "cannot learn the sprite's public URL — set PHX_HOST"
  PHX_HOST=$(printf '%s' "$SPRITE_INFO" | python3 -c 'import json,sys
try:
    u=json.load(sys.stdin).get("sprite_url","")
except Exception:
    u=""
if not isinstance(u,str):
    sys.exit(1)
u=u.split("://",1)[-1].rstrip("/").split("/",1)[0]
if not u:
    sys.exit(1)
print(u)' 2>/dev/null) || die "cannot learn the sprite's public URL — set PHX_HOST"
fi
[ -n "$PHX_HOST" ] || die "cannot learn the sprite's public URL — set PHX_HOST"
log "URL: https://$PHX_HOST/  (host-side step: sprite config update --url-auth public)"
log "JOIN CODE: $JOIN_CODE"
log "the world waits in pregame until someone presses start in the browser"
log "the sprite service keeps the stack up — server.sh exits 0"
exit 0
