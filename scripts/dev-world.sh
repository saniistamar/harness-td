#!/usr/bin/env bash
# dev-world.sh — the local world, for playing on one machine.
#
# Boots the stack the way proof.sh does, minus the assertions: SpacetimeDB
# standalone on :3000, the sim published under the fixed dev seed, the
# service on :8080. Claims the system role over loopback with a dev token
# and mints a fixed join code, then prints the door URL and the code and
# waits. Ctrl-C stops everything it started.
#
# This is a local world. The seed and the code are fixtures, not secrets;
# the sprite path generates fresh ones (scripts/setup-sprite.sh).
#
# Usage: sh scripts/dev-world.sh
#   HTD_STDB_PORT  SpacetimeDB port (default 3000)
#   HTD_PORT       service port (default 8080)
#   HTD_DEV_DATA   data home (default .dev-world at the repo root)
#   HTD_DEV_CODE   join code (default local-dev-1)
set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/.." && pwd)

STDB_PORT=${HTD_STDB_PORT:-3000}
PORT=${HTD_PORT:-8080}
DATA=${HTD_DEV_DATA:-$root/.dev-world}
CODE=${HTD_DEV_CODE:-local-dev-1}
STDB_URL=http://127.0.0.1:$STDB_PORT
DOOR=http://127.0.0.1:$PORT/stdb/

# The fixed dev seed (htd-spacetime/src/sim_tests.rs DEV_SEED_HEX) and a dev
# system token: any 64-hex token claims an unclaimed database; the row
# stores only its sha256.
DEV_SEED_HEX=a5f1c2d3e4b5968778695a4b3c2d1e0fa5f1c2d3e4b5968778695a4b3c2d1e0f
DEV_SYSTEM_TOKEN=b3f1c2d3e4b5968778695a4b3c2d1e0fb3f1c2d3e4b5968778695a4b3c2d1e0f

die() {
	echo "dev-world: $*" >&2
	exit 1
}

listening() {
	(exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

wait_http() {
	local url=$1 left=${2:-300}
	while ((left--)); do
		curl -fsS -m 2 -o /dev/null "$url" 2>/dev/null && return 0
		sleep 1
	done
	return 1
}

listening "$STDB_PORT" && die "port $STDB_PORT is busy — stop what holds it, or set HTD_STDB_PORT"
listening "$PORT" && die "port $PORT is busy — stop what holds it, or set HTD_PORT"
command -v mise >/dev/null || die "mise is required (see README § Run (local dev))"
command -v curl >/dev/null || die "curl is required"
command -v git >/dev/null || die "git is required"
[ -d "$root/references/spacetimedb/crates/cli" ] \
	|| die "the SpacetimeDB submodule is missing — run: git submodule update --init"

mkdir -p "$DATA"

# The pinned toolchain: mise owns it, and the pins are the sprite image's
# (mise.toml). The wasm32 target is the one the sim's publish needs; the
# task adds it and is a no-op once it is there.
echo "dev-world: checking the pinned toolchain (mise installs what is missing)"
(cd "$root" && mise exec -- cargo --version) >/dev/null 2>&1 \
	|| die "the pinned Rust is missing — run: mise install rust@1.99.1"
(cd "$root" && mise run wasm-target) >/dev/null 2>&1 \
	|| die "the wasm32 target could not be added — run: mise run wasm-target"
(cd "$root" && mise exec -- jq --version) >/dev/null 2>&1 \
	|| die "jq is missing — run: mise install jq"

# The service's Elixir deps and the watch's node tree are not vendored;
# fetch them once, so a fresh clone boots without a second command.
if [ ! -d "$root/htd-service/deps" ]; then
	echo "dev-world: fetching the service dependencies"
	(cd "$root/htd-service" && mise exec -- mix local.hex --force \
		&& mise exec -- mix local.rebar --force \
		&& mise exec -- mix deps.get) >"$DATA/deps.log" 2>&1 \
		|| die "the service dependencies failed to fetch — see $DATA/deps.log"
fi
if [ ! -d "$root/htd-web/node_modules" ]; then
	echo "dev-world: installing the watch dependencies"
	(cd "$root/htd-web" && mise exec -- pnpm install --frozen-lockfile) \
		>"$DATA/pnpm.log" 2>&1 \
		|| die "the watch dependencies failed to install — see $DATA/pnpm.log"
fi

export MISE_QUIET=1

stb_pgid=
service_pgid=
# Each child gets its own session, and records its own pid as the group
# leader before it execs: setsid forks when the caller is already a leader,
# so the parent's $! can name a pid that is already gone. A group kill then
# takes the mise wrapper and the process it started.
stop() {
	[[ -n $service_pgid ]] && kill -TERM -- "-$service_pgid" 2>/dev/null
	[[ -n $stb_pgid ]] && kill -TERM -- "-$stb_pgid" 2>/dev/null
	wait 2>/dev/null
}
trap 'stop; exit 0' INT TERM
trap stop EXIT

# spawn <pgid-file> <command...> — start in a new session and wait for the
# leader's pid to land in the file.
spawn() {
	local pgid_file=$1
	shift
	rm -f "$pgid_file"
	setsid bash -c 'echo $$ > "$1"; shift; exec "$@"' _ "$pgid_file" "$@" &
	local i
	for i in $(seq 50); do
		[[ -s $pgid_file ]] && return 0
		sleep 0.1
	done
	die "no pid file at $pgid_file"
}

echo "dev-world: starting SpacetimeDB on :$STDB_PORT (data $DATA)"
spawn "$DATA/stdb.pgid" mise run spacetime start \
	--listen-addr "127.0.0.1:$STDB_PORT" \
	--data-dir "$DATA/stdb" \
	--jwt-key-dir "$DATA/jwt" \
	--non-interactive >"$DATA/stdb.log" 2>&1
stb_pgid=$(cat "$DATA/stdb.pgid")
wait_http "$STDB_URL/v1/ping" 60 \
	|| die "SpacetimeDB did not come up — see $DATA/stdb.log"

echo "dev-world: publishing the sim"
(cd "$root" && PATH="$root/scripts:$PATH" HTD_SEED=$DEV_SEED_HEX \
	mise run spacetime publish -s "$STDB_URL" --yes -p htd-spacetime htd \
	>"$DATA/publish.log" 2>&1) \
	|| die "publish failed — see $DATA/publish.log"

echo "dev-world: starting the service on :$PORT"
spawn "$DATA/service.pgid" bash -c 'cd "$1/htd-service" && exec env PORT="$2" SPACETIME_URL="$3" \
	HTD_JOIN_CODE="$4" HTD_SYSTEM_TOKEN="$5" mise exec -- mix phx.server' _ "$root" "$PORT" "$STDB_URL" "$CODE" "$DEV_SYSTEM_TOKEN" \
	>"$DATA/service.log" 2>&1
service_pgid=$(cat "$DATA/service.pgid")
wait_http "http://127.0.0.1:$PORT/health" 300 \
	|| die "the service did not come up — see $DATA/service.log"

call() {
	curl -sS --max-time 10 -X POST "$STDB_URL/v1/database/htd/call/$1" \
		-H 'Content-Type: application/json' -d "$2"
}

# jq is a pinned mise tool; run it through mise so the script does not
# depend on a host package.
jq_() { (cd "$root" && mise exec -- jq "$@"); }

out=$(call claim_system "[\"$DEV_SYSTEM_TOKEN\"]") || die "claim_system failed: $out"
[[ $(jq_ -r '.[0]' <<<"$out") == 0 ]] || die "claim_system refused: $out"
out=$(call set_join_code "[\"$DEV_SYSTEM_TOKEN\", \"$CODE\"]") || die "set_join_code failed: $out"
[[ $(jq_ -r '.[0]' <<<"$out") == 0 ]] || die "set_join_code refused: $out"

cat <<EOF

world up.
  door:      $DOOR
  join code: $CODE
  watch:     cd htd-web && mise exec -- pnpm dev   (http://localhost:5173)

Ctrl-C stops the service and SpacetimeDB.
EOF

wait
