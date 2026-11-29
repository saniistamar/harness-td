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
#     (prebuilt wasm from the host build, optimized on the sprite with the
#     staged static binaryen 133; no cargo on the sprite unless the
#     quarantine fallback fires; see SPACETIME FALLBACK below)
#   - the htd-service Phoenix release on :8080 (SPA + /stdb proxy),
#     registered as the sprite service `htd-service` with --http-port 8080
#   - the htd-web SPA dist at /srv/htd/web/dist
#   - the oracle runner inside htd-service (006 D4): claims the system role
#     over loopback, drains decide jobs, consults the TypeSafe gateway
#     (HTD_SYSTEM_TOKEN rides secrets.env; TYPESAFE_* ride env — steps 3/6)
#
# Process model (sprite facts, journals/002 D5 + probe-sprite-ws F3/F6):
#   - spacetime runs as a raw daemon: `nohup setsid`, survives sprite
#     pause/resume, invisible to `sprite sessions`.
#   - htd-service runs under `sprite-env services` as `htd-service`: the
#     service surface creates-and-runs the process, routes the sprite URL
#     to :8080, auto-starts it on a request after a crash, and streams
#     its logs to /.sprite/logs/services/htd-service.log. Daemon stdout is
#     ALSO captured to /srv/htd/logs/ (the brief's recorded log path).
#     The brief's `nohup setsid` start is subsumed by the service
#     registration for htd-service; spacetime keeps the raw-daemon form.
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
# /srv/htd/payload/ (the six canonical artifacts), then
#   bash /srv/htd/setup-sprite.sh.

set -euo pipefail

ROOT=/srv/htd
PAYLOAD=$ROOT/payload
BIN=$ROOT/bin
LOGS=$ROOT/logs
SECRETS=$ROOT/secrets.env          # chmod 600; SECRET_KEY_BASE + HTD_SEED + HTD_SYSTEM_TOKEN + HTD_JOIN_CODE (F11, 006 D6, 027 D3)
ENVFILE=$ROOT/env                  # chmod 644; the plain boot env, sourced alongside
STDBD=$ROOT/stddb
STDDB_NAME=htd
STDB_URL=http://127.0.0.1:3000
HOME_OF_SPACETIME=$ROOT/home       # spacetime CLI config (owner identity)
SERVER_DIR=$ROOT/server            # untarred htd-service release
WEB_DIST=$ROOT/web/dist
SERVICE_NAME=htd-service
PHX_HOST=${PHX_HOST:-}             # environment wins; otherwise discovered from sprite-env info below

SPACETIME_TAR_URL="https://github.com/clockworklabs/SpacetimeDB/releases/download/v2.16.3/spacetime-x86_64-unknown-linux-gnu.tar.gz"
# sha256 pinned at download
SPACETIME_SHA256="e2731e956a339d01a75500b164e7922fa3dd02a7315aecd35ed22d61a13fb338"

RELEASE_TAR=$PAYLOAD/htd_service.tar.gz
WASM=$PAYLOAD/htd_spacetime.wasm
OPT_WASM=$PAYLOAD/htd_spacetime.opt.wasm
PUBLISH_WASM=$WASM
WASM_OPT=$BIN/wasm-opt
DIST_TAR=$PAYLOAD/web-dist.tar.gz

log() { printf '[setup] %s\n' "$*"; }
die() { printf '[setup] FATAL: %s\n' "$*" >&2; exit 1; }
stamp_is() { [[ -f "$1" ]] && [[ "$(cat "$1")" == "$2" ]]; }


FRESH_WORLD=0
for arg in "$@"; do
  case "$arg" in
    --fresh-world) FRESH_WORLD=1 ;;
    *) die "unknown flag: $arg (usage: bash scripts/setup-sprite.sh [--fresh-world])" ;;
  esac
done
# ---- step 0: arch + base-image prereqs ------------------------------------
# Step zero per the brief: record arch. The release tarball and the
# spacetime tarball are linux-x64; anything else aborts here (a mismatch
# needs a Ruling and rebuilds, not a half-deploy).
ARCH=$(uname -m)
mkdir -p "$ROOT"
printf '%s\n' "$ARCH" > "$ROOT/arch"
[[ "$ARCH" == "x86_64" ]] || die "arch $ARCH is not x86_64 — release artifacts are linux-x64 (rebuild required, Ruling)"
for tool in curl python3 tar sha256sum bash node npm; do
  command -v "$tool" >/dev/null || die "base image missing $tool"
done
node_major=$(node -p 'process.versions.node.split(".")[0]')
node_minor=$(node -p 'process.versions.node.split(".")[1]')
[[ "$node_major" -gt 22 || ( "$node_major" -eq 22 && "$node_minor" -ge 19 ) ]] \
  || die "node $(node -v) is older than 22.19 — the door and the seat run on type-stripped TS"
mkdir -p "$PAYLOAD" "$BIN" "$LOGS" "$HOME_OF_SPACETIME"
log "arch=$ARCH prereqs ok"

# The sprite's public URL: an explicit PHX_HOST wins; otherwise ask the
# sprite itself. No stale appliance default — a wrong URL fails loudly.
if [[ -z "$PHX_HOST" ]]; then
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
[[ -n "$PHX_HOST" ]] || die "cannot learn the sprite's public URL — set PHX_HOST"
log "public URL host: $PHX_HOST"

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

# ---- step 3: secrets (SECRET_KEY_BASE, HTD_SEED, HTD_SYSTEM_TOKEN, HTD_JOIN_CODE) ----
# Before publish: the module's hidden chain is keyed at publish from the
# declared required env HTD_SEED (006 D1), and the system role is claimed
# with HTD_SYSTEM_TOKEN (006 D6) — both generated once from the host CSPRNG
# and persisted beside SECRET_KEY_BASE (chmod 600). Existing values are
# KEPT: an idempotent re-run never re-keys a live world. Paste detector
# (P2 volley ruling): a generated value equal to the module's dev-seed
# constant — DEV_SEED_HEX, htd-spacetime/src/sim_tests.rs:25 — or an
# all-same-digit 64-hex string refuses the deploy.
DEV_SEED_HEX="a5f1c2d3e4b5968778695a4b3c2d1e0fa5f1c2d3e4b5968778695a4b3c2d1e0f"

gen_hex64() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }

# The hygiene rules (F6): 64-hex shape, not the module's dev-seed constant,
# not all-identical characters. GENERATED and PRE-EXISTING values pass the
# SAME rules — an existing value that fails dies here; a re-run never
# silently re-keys a live world.
value_rule_violated() { # value → echoes the rule name, or exits 0 when clean
  local value=$1
  if ! [[ "$value" =~ ^[0-9a-fA-F]{64}$ ]]; then
    printf '64-hex shape'
  elif [[ "$value" == "$DEV_SEED_HEX" ]]; then
    printf 'dev-seed constant (sim_tests.rs DEV_SEED_HEX)'
  elif [[ "$(printf '%s' "$value" | tr -d "${value:0:1}")" == "" ]]; then
    printf 'all-identical characters'
  else
    return 0
  fi
}

refuse_bad_value() { # name value kind(existing|generated)
  local name=$1 value=$2 kind=$3 rule
  rule=$(value_rule_violated "$value")
  [[ -z "$rule" ]] && return 0
  if [[ "$kind" == "existing" ]]; then
    die "the existing $name in secrets.env fails the $rule rule; edit the file or delete the line to regenerate"
  else
    die "$name fails the $rule rule — paste detector fired"
  fi
}

ensure_secret() { # name — generate once into secrets.env, keep forever
  local name=$1
  if grep -q "^${name}=" "$SECRETS"; then
    local existing
    existing=$(grep "^${name}=" "$SECRETS" | head -1 | cut -d= -f2-)
    refuse_bad_value "$name" "$existing" existing
    log "$name already in secrets.env — kept (hygiene checks passed)"
  else
    local value
    value=$(gen_hex64)
    refuse_bad_value "$name" "$value" generated
    printf '%s=%s\n' "$name" "$value" >> "$SECRETS"
    chmod 600 "$SECRETS"
    log "$name generated into secrets.env (chmod 600)"
  fi
}

gen_join_code() { od -An -N8 -tx1 /dev/urandom | tr -d ' \n'; }

# The join code is the credential players hold. A new world mints three
# lowercase words from host/words.txt (the party format); a code supplied
# in HTD_JOIN_CODE wins, so the host can print it before boot. Existing
# 16-hex codes stay valid — a re-run never locks a live roster out.
WORDS_FILE=${WORDS_FILE:-$PWD/host/words.txt}
code_shape_ok() {
  [[ "$1" =~ ^[a-z]+(-[a-z]+){2}$ || "$1" =~ ^[0-9a-f]{16}$ ]]
}
gen_words_code() {
  [[ -f "$WORDS_FILE" ]] || return 1
  local code
  code=$(grep -Ev '^[[:space:]]*(#|$)' "$WORDS_FILE" | shuf -n 3 | paste -sd- -)
  [[ "$code" =~ ^[a-z]+(-[a-z]+){2}$ ]] || return 1
  printf '%s' "$code"
}

ensure_join_code() {
  if grep -q '^HTD_JOIN_CODE=' "$SECRETS"; then
    local existing
    existing=$(grep '^HTD_JOIN_CODE=' "$SECRETS" | head -1 | cut -d= -f2-)
    code_shape_ok "$existing" \
      || die "the existing HTD_JOIN_CODE in secrets.env is neither three lowercase words nor 16 hex — restore it; players hold this code"
    log "HTD_JOIN_CODE already in secrets.env — kept"
  else
    local value
    value=${HTD_JOIN_CODE:-}
    if [[ -z "$value" ]]; then
      value=$(gen_words_code) || value=$(gen_join_code)
    fi
    code_shape_ok "$value" && [[ "$value" != "$DEV_SEED_HEX" ]] \
      || die "HTD_JOIN_CODE is not three lowercase words or 16 hex — refusing an empty or malformed code"
    printf '%s=%s\n' HTD_JOIN_CODE "$value" >> "$SECRETS"
    chmod 600 "$SECRETS"
    log "HTD_JOIN_CODE generated into secrets.env (chmod 600)"
  fi
}

if [[ -f "$SECRETS" ]]; then
  log "secrets.env present — format checked"
  grep -q '^SECRET_KEY_BASE=' "$SECRETS" || die "secrets.env lost its SECRET_KEY_BASE line — restore it or delete the file to regenerate"
  [[ -s "$ENVFILE" ]] || grep -q '^SPACETIME_URL=' "$SECRETS" || die "neither $ENVFILE nor the old boot env in secrets.env exists"
else
  printf 'SECRET_KEY_BASE=%s\n' "$(gen_hex64)" > "$SECRETS"
  chmod 600 "$SECRETS"
  log "secrets.env generated (chmod 600)"
fi
# Migrate: strip any non-secret lines an older deploy parked in secrets.env
# (the three HTD secrets are secrets; everything else is 644 boot-env matter).
grep -E '^(SECRET_KEY_BASE|HTD_SEED|HTD_SYSTEM_TOKEN|HTD_JOIN_CODE)=' "$SECRETS" > "$SECRETS.tmp"
mv "$SECRETS.tmp" "$SECRETS"
chmod 600 "$SECRETS"
ensure_secret HTD_SEED
ensure_secret HTD_SYSTEM_TOKEN
ensure_join_code
grep -q '^HTD_JOIN_CODE=' "$SECRETS" || die "HTD_JOIN_CODE missing after the secrets step"
grep -q '^HTD_SEED=' "$SECRETS" || die "HTD_SEED missing after the secrets step"
grep -q '^HTD_SYSTEM_TOKEN=' "$SECRETS" || die "HTD_SYSTEM_TOKEN missing after the secrets step"

# ---- step 3.5: optimize the module wasm on the sprite ---------------------
# The payload carries the static binaryen 133 `wasm-opt`. Run it without
# `-all`: that flag enables compact imports, which the 2.16.3 schema
# inspector rejects (`invalid leading byte (0x7f) for external kind`).
# The raw wasm stays as provenance; the optimized wasm is what publishes.
if [[ -x "$PAYLOAD/wasm-opt" ]]; then
  install -m 755 "$PAYLOAD/wasm-opt" "$WASM_OPT"
fi
if [[ -x "$WASM_OPT" ]]; then
  log "optimizing module wasm ($("$WASM_OPT" --version | head -1))"
  "$WASM_OPT" -g -O2 "$WASM" -o "$OPT_WASM" || die "wasm-opt failed"
  PUBLISH_WASM=$OPT_WASM
else
  log "wasm-opt absent on the sprite — publishing the raw wasm"
  PUBLISH_WASM=$WASM
fi

# ---- --fresh-world: wipe the world, keep the publisher identity ----------
if [[ "$FRESH_WORLD" == 1 ]]; then
  log "--fresh-world: deleting database $STDDB_NAME (publisher identity $HOME_OF_SPACETIME kept)"
  if ! HOME="$HOME_OF_SPACETIME" "$SPACETIME_CLI" delete -s "$STDB_URL" -y "$STDDB_NAME"; then
    # An absent database is the desired end state; anything else is fatal.
    if curl -sf --max-time 5 "$STDB_URL/v1/database/$STDDB_NAME" >/dev/null 2>&1; then
      die "fresh-world delete failed and database $STDDB_NAME still exists"
    fi
    log "--fresh-world: no such database — tolerated"
  fi
  rm -f "$ROOT/module-hash" # the stamp that would otherwise skip the publish
  log "--fresh-world: module-hash cleared; the publish will run"
fi

# ---- step 4: publish the module as database `htd` (hash-gated) ------------
# Skip when the published module hash is unchanged: /srv/htd/module-hash
# records the sha256 of the wasm that was last published. Recovery re-runs
# therefore never republish — a recovered world is never touched. The belt
# behind the stamp is `--delete-data=on-conflict`: even a forced republish
# only clears data on a BREAKING schema change (which wipes the claim row —
# step 5 re-claims every run). The shell HTD_SEED wins precedence over the
# spacetime.json env map (the P1b record); secrets never enter spacetime.json.
# F3: the block is a FUNCTION because step 5's claim recovery re-runs it —
# after a `spacetime delete` the stale stamp must not keep the world dead.
publish_module() {
  MODULE_HASH=$(sha256sum "$PUBLISH_WASM" | cut -d' ' -f1)
  if stamp_is "$ROOT/module-hash" "$MODULE_HASH"; then
    log "module hash unchanged ($MODULE_HASH) — publish skipped, world untouched"
  else
    log "publishing module (wasm sha256 $MODULE_HASH)"
    HTD_SEED="$(grep '^HTD_SEED=' "$SECRETS" | cut -d= -f2-)" \
    HOME="$HOME_OF_SPACETIME" \
      "$SPACETIME_CLI" publish "$STDDB_NAME" \
      -b "$PUBLISH_WASM" -s "$STDB_URL" --delete-data=on-conflict --yes \
      || die "publish failed — if 403, the owner identity in $HOME_OF_SPACETIME was lost; restore it or delete the database"
    printf '%s\n' "$MODULE_HASH" > "$ROOT/module-hash"
  fi
}
publish_module

# ---- step 5: claim the system role over loopback (006 D6) -----------------
# After publish, before any service start: the database must be claimed
# while the only door is loopback (URL auth stays private until the
# host-side flip at the end — that flip is the deploy order's last leg).
# Idempotent: an already-claimed world verifies our token.
HTD_SYSTEM_TOKEN=$(grep '^HTD_SYSTEM_TOKEN=' "$SECRETS" | cut -d= -f2-)
[[ "$HTD_SYSTEM_TOKEN" =~ ^[0-9a-fA-F]{64}$ ]] || die "HTD_SYSTEM_TOKEN in secrets.env is not 64 hex — restore or delete the line"

# One claim attempt; CLAIM_OUT carries the raw body for the diagnostics.
claim_once() {
  local out word
  out=$(curl -sS -X POST "$STDB_URL/v1/database/$STDDB_NAME/call/claim_system" \
    -H 'Content-Type: application/json' \
    -d "[\"$HTD_SYSTEM_TOKEN\"]") || { CLAIM_OUT="<claim_system call failed>"; return 1; }
  CLAIM_OUT=$out
  # The live procedure result is a 2-array with a numeric tag: [0, payload]
  # = Ok, [1, message] = refusal. The pre-probe {"Ok": word} map form stays
  # tolerated; anything else fails loudly into the diagnostics below.
  word=$(printf '%s' "$out" | python3 -c 'import json,sys
r = json.load(sys.stdin)
if isinstance(r, list) and len(r) == 2 and r[0] in (0, 1):
    print(r[1] if r[0] == 0 else "")
elif isinstance(r, dict):
    print(r.get("Ok", ""))
else:
    sys.exit(1)' 2>/dev/null) || return 1
  case "$word" in
    claimed | verified) log "system role $word (db $STDDB_NAME)"; return 0 ;;
    *) return 1 ;;
  esac
}

if ! claim_once; then
  # F3: probe the database BEFORE diagnosing the token. After a
  # `spacetime delete` the stale module-hash stamp made step 4 skip the
  # republish, and the claim dies against an ABSENT database — the lockout
  # text would send the operator into a forever loop. Absent → recover.
  # (GET /v1/database/:name 404s a missing database — NO_SUCH_DATABASE in
  # the pinned client-api; auth-free on the standalone loopback door.)
  if curl -sf --max-time 5 "$STDB_URL/v1/database/$STDDB_NAME" >/dev/null 2>&1; then
    die "claim_system refused: $CLAIM_OUT — the database exists but holds a different system token (lockout; the claim row stores the other token's sha256). Recovery: delete the database (spacetime delete $STDDB_NAME -s $STDB_URL), then re-run — the script republishes when the database is missing (the $ROOT/module-hash stamp no longer gates that recovery)"
  fi
  log "RECOVERY: database $STDDB_NAME is absent but a claim was attempted — the stale $ROOT/module-hash stamp suppressed the republish"
  log "RECOVERY: removing $ROOT/module-hash, republishing (HTD_SEED env prefix rides along), re-claiming once"
  rm -f "$ROOT/module-hash"
  publish_module
  claim_once || die "claim_system refused even after the recovery republish: $CLAIM_OUT — delete the database (spacetime delete $STDDB_NAME -s $STDB_URL), then re-run — the script republishes when the database is missing"
fi

# Verify the token WITHOUT draining (F5): the wrong-token probe must refuse.
# There is deliberately NO right-token pending_jobs probe: pending_jobs
# DRAINS — it marks rows dispatched (at-most-once, 006 R7) — so a
# verification call would steal a live frame's job from the runner. The
# claim's claimed|verified answer above already exercised the privileged
# path with our token; this probe proves the refusal half.
wrong_out=$(curl -sS -X POST "$STDB_URL/v1/database/$STDDB_NAME/call/pending_jobs" \
  -H 'Content-Type: application/json' \
  -d '["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", 1]') \
  || die "wrong-token pending_jobs call failed: $wrong_out"
printf '%s' "$wrong_out" | python3 -c 'import json,sys
r = json.load(sys.stdin)
assert isinstance(r, list) and len(r) == 2 and r[0] == 1 and isinstance(r[1], str) and r[1].startswith("E_BAD_TOKEN"), r' \
  || die "a WRONG token was NOT refused on pending_jobs — token RBAC is broken: $wrong_out"
log "queue verified: wrong token refuses (no right-token drain probe — pending_jobs marks dispatched, R7)"

# ---- step 5.5: set the join code on the module (027 D3/R37) ---------------
# The same loopback /call shape as claim_system; the procedure answers the
# single word `set`. A re-run re-sets the SAME code, so players keep working.
HTD_JOIN_CODE=$(grep '^HTD_JOIN_CODE=' "$SECRETS" | cut -d= -f2-)
code_shape_ok "$HTD_JOIN_CODE" \
  || die "HTD_JOIN_CODE missing or malformed in $SECRETS (three words or 16 hex)"
join_out=$(curl -sS -X POST "$STDB_URL/v1/database/$STDDB_NAME/call/set_join_code" \
  -H 'Content-Type: application/json' \
  -d "[\"$HTD_SYSTEM_TOKEN\", \"$HTD_JOIN_CODE\"]") \
  || die "set_join_code call failed: $join_out"
join_word=$(printf '%s' "$join_out" | python3 -c 'import json,sys
r = json.load(sys.stdin)
if isinstance(r, list) and len(r) == 2 and r[0] in (0, 1):
    print(r[1] if r[0] == 0 else "")
elif isinstance(r, dict):
    print(r.get("Ok", ""))
else:
    sys.exit(1)' 2>/dev/null) || die "set_join_code returned an unreadable answer: $join_out"
[[ "$join_word" == "set" ]] \
  || die "set_join_code did not answer set — deploy aborted: $join_out"
log "join code set on db $STDDB_NAME (kept from secrets.env)"

# ---- step 6: htd-service release + env -------------------------------------
RELEASE_HASH=$(sha256sum "$RELEASE_TAR" | cut -d' ' -f1)
if ! stamp_is "$ROOT/release-hash" "$RELEASE_HASH"; then
  log "installing htd-service release (tarball sha256 $RELEASE_HASH)"
  rm -rf "$SERVER_DIR"
  mkdir -p "$SERVER_DIR"
  tar xzf "$RELEASE_TAR" -C "$SERVER_DIR"
  [[ -x "$SERVER_DIR/bin/htd_service" ]] || die "release tarball did not yield bin/htd_service"
  printf '%s\n' "$RELEASE_HASH" > "$ROOT/release-hash"
else
  log "htd-service release unchanged — untar skipped"
fi

# The boot contract env is plain 644 configuration: SPACETIME_URL (the
# runner's loopback door) and, when the operator supplies one, the D8
# gateway trio. The token and seed live in the 600 secrets.env and reach
# the service via the same sourcing below.
TYPESAFE_BASE_URL=${TYPESAFE_BASE_URL:-}
TYPESAFE_MODEL=${TYPESAFE_MODEL:-jev-latest}
TYPESAFE_RATE_LIMIT=${TYPESAFE_RATE_LIMIT:-60}
{
  cat <<EOF
SPACETIME_URL=$STDB_URL
SPA_DIST=$WEB_DIST
PORT=8080
PHX_HOST=$PHX_HOST
EOF
  if [[ -n "$TYPESAFE_BASE_URL" ]]; then
    # the D8 gateway trio; the real key attaches server-side — none of these is secret
    printf 'TYPESAFE_BASE_URL=%s\n' "$TYPESAFE_BASE_URL"
    printf 'TYPESAFE_MODEL=%s\n' "$TYPESAFE_MODEL"
    printf 'TYPESAFE_RATE_LIMIT=%s\n' "$TYPESAFE_RATE_LIMIT"
  fi
} > "$ENVFILE"
chmod 644 "$ENVFILE"
log "boot env written to $ENVFILE (chmod 644)"

# Egress probe (006 Risk): degraded mode is the DESIGNED steady state, so a
# dead gateway warns and moves on, and no gateway at all is the plain local
# shape. A probe POST; any reachable HTTP answer counts (404/405 included —
# reachability, not authorization).
if [[ -n "$TYPESAFE_BASE_URL" ]]; then
  probe_code=$(curl -sS -m 10 -o /dev/null -w '%{http_code}' -X POST "$TYPESAFE_BASE_URL" 2>/dev/null || true)
  probe_code=${probe_code:-000}
  if [[ "$probe_code" == "000" ]]; then
    log "WARN: gateway unreachable at $TYPESAFE_BASE_URL (probe 000) — runner will idle degraded; egress may need sprite-side attention"
  else
    log "gateway probe code=$probe_code (reachable)"
  fi
else
  log "no TYPESAFE_BASE_URL set — the oracle answers degraded; the game runs without it"
fi

# ---- step 7: SPA dist ------------------------------------------------------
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

# ---- step 8: htd-service as the sprite service `htd-service` -----------------
# Re-create only on drift (release/env changed); a healthy service is
# left alone so a recovery re-run never bounces a live world. SERVICE_ENV
# concatenates secrets.env + env: the runner's HTD_SYSTEM_TOKEN rides
# secrets.env and the TYPESAFE_* trio rides env — any edit to either
# file changes the env-hash stamp and re-creates the service.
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
    --cmd "$SERVER_DIR/bin/htd_service" \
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
printf 'htd-service stdout: /.sprite/logs/services/%s.log\nspacetime stdout: %s/spacetime.log\n' "$SERVICE_NAME" "$LOGS" > "$LOGS/README"

# ---- step 8.5: the door, not the seat (024 P5.2; 027 D14) -----------------
HTDCTL_DIR="$ROOT/htdctl"


data_hash=$(sha256sum "$PAYLOAD/data-dist.tar.gz" | cut -d' ' -f1)
if [[ "$(cat "$ROOT/data-hash" 2>/dev/null)" == "$data_hash" && -d "$ROOT/data" ]]; then
  log "authored data current — untouched"
else
  rm -rf "$ROOT/data"
  tar xzf "$PAYLOAD/data-dist.tar.gz" -C "$ROOT"
  printf '%s\n' "$data_hash" > "$ROOT/data-hash"
  log "authored data installed"
fi

htdctl_hash=$(sha256sum "$PAYLOAD/htdctl-dist.tar.gz" | cut -d' ' -f1)
if [[ "$(cat "$ROOT/htdctl-hash" 2>/dev/null)" == "$htdctl_hash" && -x "$HTDCTL_DIR/dist/cli.js" ]]; then
  log "htdctl current — untouched"
else
  rm -rf "$HTDCTL_DIR"
  mkdir -p "$HTDCTL_DIR"
  tar xzf "$PAYLOAD/htdctl-dist.tar.gz" -C "$HTDCTL_DIR"
  (cd "$HTDCTL_DIR" && npm install --omit=dev --ignore-scripts --no-audit --no-fund >/dev/null)
  printf '%s\n' "$htdctl_hash" > "$ROOT/htdctl-hash"
  log "htdctl installed"
fi


mkdir -p "$HOME/.local/bin"
printf '#!/bin/sh\nexec node %s/htdctl/dist/cli.js "$@"\n' "$ROOT" > "$HOME/.local/bin/htdctl"
chmod +x "$HOME/.local/bin/htdctl"
log "htdctl shim written to $HOME/.local/bin"


# ---- step 9: health --------------------------------------------------------
for _ in $(seq 1 60); do
  code=$(curl -s --max-time 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/health || true)
  [[ "$code" == "200" ]] && break
  sleep 1
done
[[ "$(curl -s --max-time 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/health)" == "200" ]] \
  || die "htd-service /health never went 200 on :8080"

log "URL: https://$PHX_HOST/  (host-side step: sprite config update --url-auth public)"
log "JOIN CODE: $HTD_JOIN_CODE"
log "health: /health 200; spacetime :3000 up; db $STDDB_NAME module $MODULE_HASH"
log "world check: browser or htdctl (HTD_URL=https://$PHX_HOST/stdb/ htdctl state)"
echo "SETUP OK"
