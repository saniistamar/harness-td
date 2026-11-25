#!/usr/bin/env bash
# setup-sprite.sh — boot the whole harness-td game on a fresh fly.io sprite.
#
# Idempotent: every step checks-then-acts; safe to re-run. A recovery
# re-run after kill -9 restarts only what is dead and NEVER touches a
# recovered world (the module publish is skipped while the published
# module hash is unchanged).
#
# Stack it installs:
#   - SpacetimeDB standalone v2.16.3 on 127.0.0.1:3000 (data: /srv/htd/stddb)
#   - the htd-spacetime game module, published as database `htd`
#     (prebuilt wasm from the host build — no cargo on the sprite unless
#     the quarantine fallback fires; see SPACETIME FALLBACK below)
#   - the htd-server Phoenix release on :8080 (SPA + /stdb proxy),
#     registered as the sprite service `htd-front` with --http-port 8080
#   - the htd-web SPA dist at /srv/htd/web/dist
#
# Process model (sprite facts, journals/002 D5 + probe-sprite-ws F3/F6):
#   - spacetime runs as a raw daemon: `nohup setsid`, survives sprite
#     pause/resume, invisible to `sprite sessions`.
#   - htd-server runs under `sprite-env services` as `htd-front`: the
#     service surface creates-and-runs the process, routes the sprite URL
#     to :8080, auto-starts it on a request after a crash, and streams
#     its logs to /.sprite/logs/services/htd-front.log. Daemon stdout is
#     ALSO captured to /srv/htd/logs/ (the brief's recorded log path).
#     The brief's `nohup setsid` start is subsumed by the service
#     registration for htd-server; spacetime keeps the raw-daemon form.
#   - URL auth is a HOST-side sprite-CLI concern (`sprite config update
#     --url-auth public` from the workstation); this sprite-side script
#     cannot reach it and prints a reminder instead.
#
# Publisher identity: the first `spacetime publish` mints an identity and
# saves its token under $HOME_OF_SPACETIME; later publishes reuse it (the
# database owner must publish every update). If that config dir is lost
# while the database still exists, publish fails 403 BY DESIGN — restore
# /srv/htd/home or delete the database; never silently re-own a world.
#
# Re-runnable by a stranger with a fresh sprite: push this script plus
# /srv/htd/payload/ (release tarball, module wasm, web dist tarball),
# then `bash /srv/htd/setup-sprite.sh`.

set -euo pipefail

ROOT=/srv/htd
PAYLOAD=$ROOT/payload
BIN=$ROOT/bin
LOGS=$ROOT/logs
SECRETS=$ROOT/secrets.env          # chmod 600; SECRET_KEY_BASE only (F11)
ENVFILE=$ROOT/env                  # chmod 644; the plain boot env, sourced alongside
STDBD=$ROOT/stddb
STDDB_NAME=htd
STDB_URL=http://127.0.0.1:3000
HOME_OF_SPACETIME=$ROOT/home       # spacetime CLI config (owner identity)
SERVER_DIR=$ROOT/server            # untarred htd-server release
WEB_DIST=$ROOT/web/dist
SERVICE_NAME=htd-front
PHX_HOST=${PHX_HOST:-htd-appliance-ihhd.sprites.app}

SPACETIME_TAR_URL="https://github.com/clockworklabs/SpacetimeDB/releases/download/v2.16.3/spacetime-x86_64-unknown-linux-gnu.tar.gz"
# sha256 pinned at download (execution-notes.md; .agents/work/htd-first-pass/p6-probe/tools/sha256.txt)
SPACETIME_SHA256="e2731e956a339d01a75500b164e7922fa3dd02a7315aecd35ed22d61a13fb338"

RELEASE_TAR=$PAYLOAD/htd_server-0.1.0.tar.gz
WASM=$PAYLOAD/htd_spacetime.wasm
DIST_TAR=$PAYLOAD/web-dist.tar.gz

log() { printf '[setup] %s\n' "$*"; }
die() { printf '[setup] FATAL: %s\n' "$*" >&2; exit 1; }
stamp_is() { [[ -f "$1" ]] && [[ "$(cat "$1")" == "$2" ]]; }

# ---- step 0: arch + base-image prereqs ------------------------------------
# Step zero per the brief: record arch. The release tarball and the
# spacetime tarball are linux-x64; anything else aborts here (a mismatch
# needs a Ruling and rebuilds, not a half-deploy).
ARCH=$(uname -m)
mkdir -p "$ROOT"
printf '%s\n' "$ARCH" > "$ROOT/arch"
[[ "$ARCH" == "x86_64" ]] || die "arch $ARCH is not x86_64 — release artifacts are linux-x64 (rebuild required, Ruling)"
for tool in curl python3 tar sha256sum bash; do
  command -v "$tool" >/dev/null || die "base image missing $tool"
done
mkdir -p "$PAYLOAD" "$BIN" "$LOGS" "$HOME_OF_SPACETIME"
log "arch=$ARCH prereqs ok"

# ---- step 1: spacetime binary (exec probe + quarantine fallback) ---------
# R20: the workstation quarantines release-tarball ELF members; the sprite
# is a different kernel — probe exec-ability here first. Only if exec
# fails do we fall back to building the pinned source on the sprite:
#   rustup quick-install (https://sh.rustup.rs) into /srv/htd/rustup-home,
#   then `cargo install spacetime-cli --version 2.16.3` — the crates.io
#   version pin IS the v2.16.3 tag, so provenance matches the pinned
#   submodule build the module wasm came from (8 vCPU, minutes; rustup
#   and cargo CARGO_HOME live under /srv/htd so they persist on disk).
SPACETIME_CLI=$BIN/spacetimedb-cli
SPACETIME_STANDALONE=$BIN/spacetimedb-standalone

spacetime_ok() {
  [[ -x "$SPACETIME_CLI" && -x "$SPACETIME_STANDALONE" ]] \
    && "$SPACETIME_CLI" --version 2>/dev/null | grep -q '2\.16' \
    && "$SPACETIME_STANDALONE" --version 2>/dev/null | grep -q '2\.16'
}

if spacetime_ok; then
  log "spacetime binaries present and exec: $("$SPACETIME_CLI" --version | head -1)"
else
  TARFILE=$PAYLOAD/spacetime-x86_64-unknown-linux-gnu.tar.gz
  if ! [[ -f "$TARFILE" ]] || ! sha256sum -c <(printf '%s  %s\n' "$SPACETIME_SHA256" "$TARFILE") >/dev/null 2>&1; then
    log "downloading spacetime release tarball v2.16.3"
    curl -fL --retry 3 -o "$TARFILE" "$SPACETIME_TAR_URL"
  fi
  echo "$SPACETIME_SHA256  $TARFILE" | sha256sum -c - || die "spacetime tarball sha256 mismatch"
  # The v2.16.3 release tarball ships two raw binaries (no `spacetime` shim):
  #   spacetimedb-cli          — publish/call/sql/...
  #   spacetimedb-standalone   — the server binary (`start`)
  EXTRACT=$(mktemp -d)
  tar xzf "$TARFILE" -C "$EXTRACT"
  CLI_CAND=$(find "$EXTRACT" -type f -name 'spacetimedb-cli' | head -1)
  STANDALONE_CAND=$(find "$EXTRACT" -type f -name 'spacetimedb-standalone' | head -1)
  [[ -n "$CLI_CAND" && -n "$STANDALONE_CAND" ]] || die "release tarball members missing (need spacetimedb-cli + spacetimedb-standalone)"
  if "$CLI_CAND" --version 2>/dev/null | grep -q '2\.16' \
     && "$STANDALONE_CAND" --version 2>/dev/null | grep -q '2\.16'; then
    install -m 755 "$CLI_CAND" "$BIN/spacetimedb-cli"
    install -m 755 "$STANDALONE_CAND" "$BIN/spacetimedb-standalone"
    log "release binaries exec on the sprite: cli=$("$BIN/spacetimedb-cli" --version | head -1)"
  else
    # Quarantine/exec failure path: build the pinned source instead.
    log "release binaries do not exec (exec probe failed) — falling back to source build"
    export RUSTUP_HOME=$ROOT/rustup-home CARGO_HOME=$ROOT/cargo-home
    if ! command -v cargo >/dev/null; then
      curl -fL --retry 3 https://sh.rustup.rs | sh -s -- -y --no-modify-path \
        || die "rustup quick-install failed (quarantine fallback unavailable)"
    fi
    export PATH="$CARGO_HOME/bin:$PATH"
    # The crates.io version pins ARE the v2.16.3 tag: provenance matches the
    # pinned-submodule build the module wasm came from (R20's toolchain story).
    cargo install spacetimedb-cli --version 2.16.3 --locked \
      || die "cargo install spacetimedb-cli failed"
    cargo install spacetimedb-standalone --version 2.16.3 --locked \
      || die "cargo install spacetimedb-standalone failed"
    install -m 755 "$CARGO_HOME/bin/spacetimedb-cli" "$BIN/spacetimedb-cli"
    install -m 755 "$CARGO_HOME/bin/spacetimedb-standalone" "$BIN/spacetimedb-standalone"
    log "source-built spacetime installed: $("$BIN/spacetimedb-cli" --version | head -1)"
  fi
  rm -rf "$EXTRACT"
fi

# ---- step 2: spacetime daemon on :3000 (nohup setsid) --------------------
STDB_PATTERN="spacetimedb-standalone start --listen-addr 127.0.0.1:3000"
if pgrep -f "$STDB_PATTERN" >/dev/null; then
  log "spacetime daemon already running (pid $(pgrep -f "$STDB_PATTERN" | head -1))"
else
  log "starting spacetime daemon (data dir $STDBD)"
  # 2.16.3 standalone requires a JWT key source (it refuses bare start):
  # --jwt-key-dir points at the CLI config dir, where the keypair
  # (id_ecdsa / id_ecdsa.pub) AUTO-GENERATES on first boot — the same
  # wiring `spacetime start` uses (crates/cli/src/subcommands/start.rs).
  nohup setsid env HOME="$HOME_OF_SPACETIME" "$SPACETIME_STANDALONE" start \
    --listen-addr 127.0.0.1:3000 --data-dir "$STDBD" --jwt-key-dir "$HOME_OF_SPACETIME" --non-interactive \
    >>"$LOGS/spacetime.log" 2>&1 </dev/null &
fi
for _ in $(seq 1 60); do
  curl -s --max-time 2 -o /dev/null "$STDB_URL/v1/ping" && break
  sleep 1
done
curl -s --max-time 2 -o /dev/null "$STDB_URL/v1/ping" || die "spacetime did not come up on :3000 (see $LOGS/spacetime.log)"
log "spacetime up on :3000"

# ---- step 3: publish the module as database `htd` ------------------------
# Skip when the published module hash is unchanged: /srv/htd/module-hash
# records the sha256 of the wasm that was last published. Recovery re-runs
# therefore never republish — a recovered world is never touched. The
# belt behind the stamp is `--delete-data=on-conflict`: even a forced
# republish only clears data on a BREAKING schema change.
MODULE_HASH=$(sha256sum "$WASM" | cut -d' ' -f1)
if stamp_is "$ROOT/module-hash" "$MODULE_HASH"; then
  log "module hash unchanged ($MODULE_HASH) — publish skipped, world untouched"
else
  log "publishing module (wasm sha256 $MODULE_HASH)"
  HOME="$HOME_OF_SPACETIME" "$SPACETIME_CLI" publish "$STDDB_NAME" \
    -b "$WASM" -s "$STDB_URL" --delete-data=on-conflict --yes \
    || die "publish failed — if 403, the owner identity in $HOME_OF_SPACETIME was lost; restore it or delete the database"
  printf '%s\n' "$MODULE_HASH" > "$ROOT/module-hash"
fi

# ---- step 4: htd-server release + env -------------------------------------
RELEASE_HASH=$(sha256sum "$RELEASE_TAR" | cut -d' ' -f1)
if ! stamp_is "$ROOT/release-hash" "$RELEASE_HASH"; then
  log "installing htd-server release (tarball sha256 $RELEASE_HASH)"
  rm -rf "$SERVER_DIR"
  mkdir -p "$SERVER_DIR"
  tar xzf "$RELEASE_TAR" -C "$SERVER_DIR"
  [[ -x "$SERVER_DIR/bin/htd_server" ]] || die "release tarball did not yield bin/htd_server"
  printf '%s\n' "$RELEASE_HASH" > "$ROOT/release-hash"
else
  log "htd-server release unchanged — untar skipped"
fi

# SECRET_KEY_BASE: generate once, persist forever — the only secret (F11).
# The boot contract env (SPACETIME_URL, SPA_DIST, PORT, PHX_HOST) is plain
# configuration: /srv/htd/env, chmod 644, sourced alongside secrets.env on
# every start (a config edit no longer needs the secret's file permissions).
# An older deploy carried the boot env inside secrets.env — migrate it here.
if [[ -f "$SECRETS" ]]; then
  log "secrets.env present — key kept, format checked"
  grep -q '^SECRET_KEY_BASE=' "$SECRETS" || die "secrets.env lost its SECRET_KEY_BASE line — restore it or delete the file to regenerate"
  [[ -s "$ENVFILE" ]] || grep -q '^SPACETIME_URL=' "$SECRETS" || die "neither $ENVFILE nor the old boot env in secrets.env exists"
else
  KEY=$(od -An -N64 -tx1 /dev/urandom | tr -d ' \n')
  printf 'SECRET_KEY_BASE=%s\n' "$KEY" > "$SECRETS"
  chmod 600 "$SECRETS"
  log "secrets.env generated (chmod 600, SECRET_KEY_BASE only)"
fi
# Migrate: strip any non-secret lines an older deploy parked in secrets.env.
grep '^SECRET_KEY_BASE=' "$SECRETS" > "$SECRETS.tmp"
mv "$SECRETS.tmp" "$SECRETS"
chmod 600 "$SECRETS"
cat > "$ENVFILE" <<EOF
SPACETIME_URL=$STDB_URL
SPA_DIST=$WEB_DIST
PORT=8080
PHX_HOST=$PHX_HOST
EOF
chmod 644 "$ENVFILE"
log "boot env written to $ENVFILE (chmod 644)"

# ---- step 5: SPA dist ------------------------------------------------------
DIST_HASH=$(sha256sum "$DIST_TAR" | cut -d' ' -f1)
if ! stamp_is "$ROOT/dist-hash" "$DIST_HASH"; then
  log "installing SPA dist"
  rm -rf "$WEB_DIST"
  mkdir -p "$WEB_DIST"
  tar xzf "$DIST_TAR" -C "$WEB_DIST"
  [[ -f "$WEB_DIST/index.html" ]] || die "dist tarball did not yield index.html"
  printf '%s\n' "$DIST_HASH" > "$ROOT/dist-hash"
else
  log "SPA dist unchanged — skipped"
fi

# ---- step 6: htd-server as the sprite service `htd-front` -----------------
# Re-create only on drift (release/env changed); a healthy service is
# left alone so a recovery re-run never bounces a live world.
SERVICE_ENV=$(cat "$SECRETS" "$ENVFILE" | grep -v '^#' | tr '\n' ',' | sed 's/,$//')
need_recreate=0
state=$(sprite-env services get "$SERVICE_NAME" 2>/dev/null | grep -io 'running\|stopped\|exited\|created' | head -1 || true)
if [[ -z "$state" ]]; then
  need_recreate=1
  log "service $SERVICE_NAME absent — will create"
elif ! stamp_is "$ROOT/service-release-hash" "$RELEASE_HASH" || ! stamp_is "$ROOT/service-env-hash" "$(cat "$SECRETS" "$ENVFILE" | sha256sum | cut -d' ' -f1)"; then
  need_recreate=1
  log "service $SERVICE_NAME drifted (release or env changed) — will re-create"
fi

if [[ "$need_recreate" == 1 ]]; then
  sprite-env services delete "$SERVICE_NAME" >/dev/null 2>&1 || true
  sprite-env services create "$SERVICE_NAME" \
    --cmd "$SERVER_DIR/bin/htd_server" \
    --args start \
    --dir "$SERVER_DIR" \
    --env "$SERVICE_ENV" \
    --http-port 8080 \
    --no-stream \
    || die "sprite-env services create failed"
  printf '%s\n' "$RELEASE_HASH" > "$ROOT/service-release-hash"
  cat "$SECRETS" "$ENVFILE" | sha256sum | cut -d' ' -f1 > "$ROOT/service-env-hash"
  rm -f "$ROOT/service-secrets-hash" # the pre-F11 stamp covered secrets.env alone
  log "service $SERVICE_NAME created (sprite URL routes :8080; logs /.sprite/logs/services/$SERVICE_NAME.log)"
elif [[ "$state" != "running" ]]; then
  sprite-env services start "$SERVICE_NAME" || die "sprite-env services start failed"
  log "service $SERVICE_NAME started (was: $state)"
elif ! pgrep -f 'beam\.smp' >/dev/null; then
  # sprite-env's service record can be STALE: after a kill -9 of the beam it
  # keeps reporting `running` with the dead pid (found in the P7 kill -9
  # proof) — and a stale `running` record also suppresses the proxy's
  # auto-start-on-request. Liveness is the process, not the record — and
  # the probe must be beam.smp-specific: epmd (erts-*/bin/epmd) survives
  # daemon kills and shares the release's erts path, so release-dir
  # patterns false-positive on it.
  sprite-env services restart "$SERVICE_NAME" || die "sprite-env services restart failed"
  log "service record said running but the beam process is dead — restarted"
else
  log "service $SERVICE_NAME running with current release+secrets — untouched"
fi
# Daemon stdout ALSO lands in the brief's recorded log path via the
# service's own log (sprite-env streams it); mirror a pointer for ops.
printf 'htd-server stdout: /.sprite/logs/services/%s.log\nspacetime stdout: %s/spacetime.log\n' "$SERVICE_NAME" "$LOGS" > "$LOGS/README"

# ---- step 7: health --------------------------------------------------------
for _ in $(seq 1 60); do
  code=$(curl -s --max-time 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/health || true)
  [[ "$code" == "200" ]] && break
  sleep 1
done
[[ "$(curl -s --max-time 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/health)" == "200" ]] \
  || die "htd-server /health never went 200 on :8080"

log "URL: https://$PHX_HOST/  (host-side step: sprite config update --url-auth public)"
log "health: /health 200; spacetime :3000 up; db $STDDB_NAME module $MODULE_HASH"
log "world check: browser or push script (scripts/push-program.mjs --url https://$PHX_HOST/stdb/ --db $STDDB_NAME)"
echo "SETUP OK"
