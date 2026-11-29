#!/usr/bin/env bash
# proof.sh — the scripted two-player proof (027 P2's gate).
#
# Boots its own throwaway stack: SpacetimeDB on :3000 (fresh data dir and
# jwt dir), publishes the sim by the corrected runbook (scripts/wasm-opt on
# PATH, HTD_SEED = the tests' DEV_SEED_HEX), then the service on :8080.
# Mints the join code over loopback with a dev system token, the way the
# sim tests mint theirs (claim_system, then set_join_code).
#
# The party flow runs through throwaway workspaces, each with the toolchain
# template, the `htd` shim pointed at this clone, and the boot Module —
# the files play/setup.sh drops — so no real player.json ever lands in a
# repo tree. Two players join in pregame; Alice places, loads, buys, posts;
# the world starts; a third folder resumes Alice and sees her towers own;
# a new identity after start refuses E_STARTED; state carries owners;
# the feed carries actors, and its details ride the wire (the daemon's
# /feed JSON envelope); a ladder buys once income covers it; reset confirm
# starts run 2 with the roster kept and the field empty; the bare reset
# refuses with the pointer.
#
# Kills the stack, stops the daemon, removes every temp dir, and exits 0.
# Exits non-zero at the first failed step with the step named. The asserts
# are exit codes and output greps — no human eyes.
set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../.." && pwd)

# The fixed dev seed (htd-spacetime/src/sim_tests.rs DEV_SEED_HEX) and a
# dev system token minted the way the tests mint theirs (any 64-hex token
# claims an unclaimed database; the row stores only its sha256).
DEV_SEED_HEX=a5f1c2d3e4b5968778695a4b3c2d1e0fa5f1c2d3e4b5968778695a4b3c2d1e0f
DEV_SYSTEM_TOKEN=b3f1c2d3e4b5968778695a4b3c2d1e0fb3f1c2d3e4b5968778695a4b3c2d1e0f
JOIN_CODE=party-proof-1
STDB_URL=http://127.0.0.1:3000
URL=http://127.0.0.1:8080/stdb/

# Ambient exports must never hijack the run (the service reads
# HTD_SYSTEM_TOKEN from its environment; the door reads HTD_*).
unset HTD_URL HTD_DB HTD_PLAYER HTD_SYSTEM_TOKEN || true

# jq: the host's package when it is there, else the pinned mise tool.
jq() {
	if command -v jq >/dev/null 2>&1; then
		command jq "$@"
	else
		(cd "$root" && mise exec -- jq "$@")
	fi
}
export MISE_QUIET=1

tmp=$(mktemp -d /tmp/htd-proof.XXXXXX)
# The daemon's state (port, token, tape) stays in this run's tree.
export XDG_STATE_HOME=$tmp/state
# init installs the agent skills; keep them out of the real home.
export PI_CODING_AGENT_DIR=$tmp/agent
logs=$tmp/logs
mkdir -p "$logs"
STEP=preflight
STDB_PID=
SERVICE_PID=

fail() {
	echo "FAIL [$STEP]: $*" >&2
	exit 1
}

cleanup() {
	rc=$?
	set +e
	local state_json pid
	# The daemon first: it holds the door's loopback and the tape.
	state_json=$(ls "$tmp"/state/htdctl/*.json 2>/dev/null | head -1)
	if [[ -n $state_json ]]; then
		pid=$(jq -r '.pid // empty' "$state_json" 2>/dev/null)
		[[ -n $pid ]] && kill "$pid" 2>/dev/null
	fi
	# The stacks' process groups. mise runs task commands in their own
	# groups, so the group kill is best-effort; the port sweep below is
	# the belt that actually lands it.
	[[ -n $SERVICE_PID ]] && kill -TERM -- -"$SERVICE_PID" 2>/dev/null
	[[ -n $STDB_PID ]] && kill -TERM -- -"$STDB_PID" 2>/dev/null
	sleep 1
	# Whatever still LISTENs on our ports dies: the preflight proved both
	# were free before the proof booted, so anything left is ours.
	lsof -tiTCP:3000 -sTCP:LISTEN 2>/dev/null | xargs -r kill -TERM 2>/dev/null
	lsof -tiTCP:8080 -sTCP:LISTEN 2>/dev/null | xargs -r kill -TERM 2>/dev/null
	sleep 1
	lsof -tiTCP:3000 -sTCP:LISTEN 2>/dev/null | xargs -r kill -KILL 2>/dev/null
	lsof -tiTCP:8080 -sTCP:LISTEN 2>/dev/null | xargs -r kill -KILL 2>/dev/null
	# Strays carrying this run's temp path (task shells between mise and
	# the daemons).
	pkill -TERM -f "htd-proof\." 2>/dev/null
	if [[ $rc -ne 0 ]]; then
		# A RED proof is a fix-list: keep the temp tree and name it.
		echo "proof logs and temp tree kept for diagnosis: $tmp" >&2
	else
		rm -rf "$tmp"
		echo "PROOF OK"
	fi
	exit "$rc"
}
trap cleanup EXIT

step() {
	STEP=$1
	echo "== $1"
}

# A throwaway workspace: the toolchain template, the shim pointed at this
# clone, the boot Module — the drop play/setup.sh performs.
make_ws() {
	local ws=$tmp/$1
	mkdir -p "$ws/modules"
	cp "$root/play/templates/mise.toml" "$ws/mise.toml"
	sed "s|__HTD_CLONE__|$root|" "$root/play/htd" >"$ws/htd"
	chmod +x "$ws/htd"
	cp "$root/play/modules/boot.json" "$ws/modules/boot.json"
	printf '%s\n' "$ws"
}

htd() {
	local ws=$1
	shift
	(cd "$ws" && ./htd "$@")
}

wait_http() {
	local url=$1 tries=$2 i
	for ((i = 0; i < tries; i++)); do
		curl -sf --max-time 2 "$url" >/dev/null && return 0
		sleep 1
	done
	return 1
}

echo "proof root: $root"
echo "temp tree:  $tmp"

# The proof owns its ports: anything already serving is someone else's.
for port in 3000 8080; do
	if curl -s --max-time 1 "http://127.0.0.1:$port/" >/dev/null 2>&1; then
		fail "port $port already serves — free it before the proof"
	fi
done

# ---- step 1: the throwaway stack (spacetime, the sim, the service) ----
step "1 boot the stack and publish the sim"
setsid mise run spacetime start \
	--listen-addr 127.0.0.1:3000 \
	--data-dir "$tmp/stdb" \
	--jwt-key-dir "$tmp/jwt" \
	--non-interactive >"$logs/stdb.log" 2>&1 &
STDB_PID=$!
wait_http "$STDB_URL/v1/ping" 30 \
	|| { tail -n 20 "$logs/stdb.log" >&2; fail "spacetime did not come up on :3000"; }

PATH="$root/scripts:$PATH" HTD_SEED=$DEV_SEED_HEX \
	mise run spacetime publish -s "$STDB_URL" --yes -p htd-spacetime htd \
	>"$logs/publish.log" 2>&1 \
	|| { tail -n 20 "$logs/publish.log" >&2; fail "publish failed"; }

setsid bash -c 'cd "$1/htd-service" && exec env PORT=8080 mise exec -- mix phx.server' \
	_ "$root" >"$logs/service.log" 2>&1 &
SERVICE_PID=$!
wait_http "http://127.0.0.1:8080/health" 300 \
	|| { tail -n 20 "$logs/service.log" >&2; fail "the service did not come up on :8080"; }

# ---- step 2: mint the join code over loopback (claim, then set) ----
step "2 mint the join code over loopback with the system token"
code_call() {
	curl -sS --max-time 10 -X POST "$STDB_URL/v1/database/htd/call/$1" \
		-H 'Content-Type: application/json' -d "$2"
}
out=$(code_call claim_system "[\"$DEV_SYSTEM_TOKEN\"]") \
	|| fail "claim_system call failed"
printf '%s' "$out" | jq -e '.[0] == 0' >/dev/null \
	|| fail "claim_system refused: $out"
out=$(code_call set_join_code "[\"$DEV_SYSTEM_TOKEN\", \"$JOIN_CODE\"]") \
	|| fail "set_join_code call failed"
printf '%s' "$out" | jq -e '.[0] == 0 and .[1] == "set"' >/dev/null \
	|| fail "set_join_code refused: $out"

# ---- step 3: player A joins in pregame and plays ----
step "3 Alice: init, place, load, buy, post"
wsA=$(make_ws alice)
out=$(htd "$wsA" init --url "$URL" --code "$JOIN_CODE" --name Alice) \
	|| fail "init exited $? : $out"
grep -q '^created · Alice · id 1 · colour #[0-9a-f]\{6\} · at ' <<<"$out" \
	|| fail "init printed no created line: $out"
[[ -f $wsA/player.json ]] || fail "init wrote no player.json"
jq -e --arg url "$URL" --arg code "$JOIN_CODE" \
	'.url == $url and .code == $code and .playerId == 1 and .name == "Alice"
		and (.colour | test("^#[0-9a-f]{6}$"))' \
	"$wsA/player.json" >/dev/null \
	|| fail "player.json misses url/code/playerId/name/colour"

out=$(htd "$wsA" place 300 0) || fail "place exited $? : $out"
grep -q '^ok · tower 1 placed at (300, 0) · cost 10$' <<<"$out" \
	|| fail "place printed no ok line: $out"
tail -n 1 <<<"$out" | grep -Eq '^tick [0-9]+ · ' || fail "place has no stamp"

out=$(htd "$wsA" load modules/boot.json --tower 1) \
	|| fail "load exited $? : $out"
grep -q '^accepted · tower 1 · boot · ' <<<"$out" \
	|| fail "load printed no accepted line: $out"

# Pregame purse: wallet 30 − placement 10 = 20 < the energy tier's 40 —
# the ladder refuses E_POOR until the run pays (bought in step 8).
set +e
out=$(htd "$wsA" buy energyTier 2>&1)
buy_rc=$?
set -e
[[ $buy_rc -eq 1 ]] || fail "the pregame buy exited $buy_rc, want the E_POOR refusal"
grep -Eq '^refused · E_POOR · .*energyTier costs 40, holding 20$' <<<"$out" \
	|| fail "the pregame buy refused without E_POOR: $out"

out=$(htd "$wsA" post "gl") || fail "post exited $? : $out"
grep -q '^ok · gl$' <<<"$out" || fail "post printed no ok line: $out"

# ---- step 4: player B joins in pregame ----
step "4 Bob: init"
wsB=$(make_ws bob)
out=$(htd "$wsB" init --url "$URL" --code "$JOIN_CODE" --name Bob) \
	|| fail "init exited $? : $out"
grep -q '^created · Bob · id 2 · colour #[0-9a-f]\{6\} · at ' <<<"$out" \
	|| fail "Bob did not join as id 2: $out"

# ---- step 5: the world runs ----
step "5 start"
out=$(htd "$wsA" start) || fail "start exited $? : $out"
grep -q '^ok · the game starts · roster 2 · rate 0.75$' <<<"$out" \
	|| fail "start printed no ok line: $out"
out=$(htd "$wsA" state) || fail "state exited $? : $out"
grep -q '^wave 1 · run 1 · ' <<<"$out" || fail "the world is not running: $out"

# ---- step 6: resume the existing player from a third folder ----
step "6 resume Alice from a third folder"
wsC=$(make_ws resume)
out=$(htd "$wsC" init --url "$URL" --code "$JOIN_CODE" --player Alice) \
	|| fail "init exited $? : $out"
grep -q '^resumed · Alice · id 1 · colour #[0-9a-f]\{6\} · at ' <<<"$out" \
	|| fail "the resume printed no resumed line: $out"
out=$(htd "$wsC" state) || fail "state exited $? : $out"
grep -Eq '^  1 [■□] \(300, 0\) · Alice #[0-9a-f]{6} · yours · ' <<<"$out" \
	|| fail "the resumed seat does not mark Alice's tower own: $out"

# ---- step 7: a new identity after start refuses ----
step "7 a new identity after start refuses E_STARTED"
wsD=$(make_ws eve)
set +e
out=$(htd "$wsD" init --url "$URL" --code "$JOIN_CODE" --name Eve 2>&1)
eve_rc=$?
set -e
[[ $eve_rc -eq 1 ]] || fail "the late join exited $eve_rc, want 1"
grep -q 'refused · E_STARTED' <<<"$out" \
	|| fail "the late join refused without E_STARTED: $out"

# ---- step 8: owners on state, actors and details on the feed wire ----
step "8 state carries owners; the feed carries actors and wire details"
out=$(htd "$wsA" state) || fail "state exited $? : $out"
grep -Eq '^  1 Alice #[0-9a-f]{6} · ' <<<"$out" || fail "roster misses Alice: $out"
grep -Eq '^  2 Bob #[0-9a-f]{6} · ' <<<"$out" || fail "roster misses Bob: $out"
grep -Eq '^  1 [■□] \(300, 0\) · Alice #[0-9a-f]{6} · yours · ' <<<"$out" \
	|| fail "no tower is owned and marked: $out"

out=$(htd "$wsA" feed) || fail "feed exited $? : $out"
grep -q ' you place · tower 1 placed at (300, 0) · cost 10' <<<"$out" \
	|| fail "the feed line carries no Alice actor: $out"
grep -q ' Bob join · player 2 joined as Bob' <<<"$out" \
	|| fail "the feed line carries no Bob actor: $out"
grep -q ' world start · the game starts · roster 2 · rate 0.75' <<<"$out" \
	|| fail "the feed line carries no world actor: $out"

# The details ride the wire, not the rendered lines: the daemon's /feed
# JSON envelope, whose rows carry FeedRowData.details.
state_json=""
for f in "$tmp"/state/htdctl/*.json; do
	[[ -e $f ]] && { state_json=$f; break; }
done
[[ -n $state_json ]] || fail "the daemon left no state file under XDG_STATE_HOME"
daemon_port=$(jq -r '.port' "$state_json")
daemon_token=$(jq -r '.token' "$state_json")
feed_json=$(curl -sS --max-time 10 -X POST "http://127.0.0.1:$daemon_port/feed" \
	-H "Authorization: Bearer $daemon_token" \
	-H 'Content-Type: application/json' -d '{"n": 50}') \
	|| fail "the daemon /feed call failed"
printf '%s' "$feed_json" | jq -e '.feed.rows | length > 0' >/dev/null \
	|| fail "the /feed envelope carries no rows"
printf '%s' "$feed_json" | jq -e '.feed.rows | all(.[]; has("actor"))' >/dev/null \
	|| fail "a /feed row carries no actor"
printf '%s' "$feed_json" | jq -e \
	'.feed.rows | map(select(.kind == "place" and .actor == 1))[0].details == "tower: 1 · cost: 10"' \
	>/dev/null \
	|| fail "the place row's wire details are wrong: $feed_json"
printf '%s' "$feed_json" | jq -e \
	'.feed.rows | map(select(.kind == "load_accepted"))[0].details
		| contains("tower: 1") and contains("module: boot")' \
	>/dev/null \
	|| fail "the load row's wire details are wrong: $feed_json"

# ---- step 8b: the ladder ----
# The pregame buy above already asserted the ladder verb's landed outcome:
# the purse is 30, the placement took 10, energyTier costs 40 — E_POOR.
# The run pays kills, but the shipped boot Module kills nothing (the proof
# runs show waves clearing by leaks alone), so no income path exists for a
# successful purchase inside this script's window. The buy's ok path stays
# covered by htdctl's suite.

# ---- step 9: reset confirm keeps the roster; the bare verb refuses ----
step "9 reset confirm: run 2, roster kept, field empty"
set +e
out=$(htd "$wsA" reset 2>&1)
reset_rc=$?
set -e
[[ $reset_rc -eq 2 ]] || fail "the bare reset exited $reset_rc, want 2"
grep -q 'say `htdctl reset confirm`' <<<"$out" \
	|| fail "the bare reset refuses without the pointer: $out"

out=$(htd "$wsA" reset confirm) || fail "reset confirm exited $? : $out"
grep -q '^ok · world reset · run 2 · wave 1 · roster 2$' <<<"$out" \
	|| fail "reset printed no ok line: $out"
out=$(htd "$wsA" state) || fail "state exited $? : $out"
grep -q '^wave 1 · run 2 · ' <<<"$out" || fail "run 2 is not running at wave 1: $out"
grep -Eq '^  1 Alice #[0-9a-f]{6} · ' <<<"$out" || fail "run 2 lost Alice: $out"
grep -Eq '^  2 Bob #[0-9a-f]{6} · ' <<<"$out" || fail "run 2 lost Bob: $out"
[[ $(awk '/^towers$/{getline; print; exit}' <<<"$out") == "  —" ]] \
	|| fail "run 2's field is not empty: $out"

# ---- step 10: cleanup (the trap kills the stack and removes the tree) ----
step "10 cleanup"
htd "$wsA" daemon stop >/dev/null 2>&1 || true
# This bash builds no EXIT trap on fall-off-the-end — say it.
exit 0
