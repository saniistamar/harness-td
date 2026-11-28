#!/usr/bin/env bash
# The plumbing proof (024 P2.10, 027 recut): every verb, every exit code,
# against a running stack. The stack is the caller's: pass --url or set
# HTD_URL, and the join code as HTD_CODE (the host mints it at boot).
set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/.." && pwd)
out=${PROOF_OUT:-"$root/../../../.agents/work/harness-td-agent/proof"}
mkdir -p "$out"

url=${HTD_URL:-http://127.0.0.1:8080/stdb/}
code=${HTD_CODE:-}
while [[ $# -gt 0 ]]; do
	case "$1" in
		--url) url=$2; shift 2 ;;
		--code) code=$2; shift 2 ;;
		*) echo "usage: proof.sh [--url <base>] [--code <code>]" >&2; exit 2 ;;
	esac
done
export HTD_URL=$url

[[ -n $code ]] || { echo "proof needs the join code: --code or HTD_CODE" >&2; exit 2; }

htdctl() { node "$root/dist/cli.js" "$@"; }

fail() { echo "FAIL: $*" >&2; exit 1; }

stamp_tail() { tail -n 1 | grep -E '^tick [0-9]+ · [0-9:]+ · ' >/dev/null; }

echo "== state without a credential"
htdctl state | tee "$out/state.txt" | stamp_tail || fail "state has no stamp"
grep -q '^pregame\|^wave ' "$out/state.txt" || fail "state has no world line"

echo "== catalog nodes and bosses"
htdctl catalog nodes | tee "$out/catalog-nodes.txt" | stamp_tail || fail "catalog has no stamp"
grep -q 'records' "$out/catalog-nodes.txt" || fail "catalog names no records"
htdctl catalog bosses > "$out/catalog-bosses.txt" || true
stamp_tail < "$out/catalog-bosses.txt" || fail "bosses catalog has no stamp"

echo "== join"
set +e
htdctl join "$code" proof-player > "$out/join.txt"
join_code=$?
set -e
[[ $join_code -eq 0 || $join_code -eq 1 ]] || fail "join exited $join_code"
grep -qE '^joined · player [0-9]+ · proof-player · #' "$out/join.txt" \
	|| grep -q '^refused · E_' "$out/join.txt" \
	|| fail "join neither joined nor refused"

echo "== the credential (player.json beside the caller)"
player_id=$(sed -n 's/^joined · player \([0-9]*\) · .*/\1/p' "$out/join.txt")
[[ -n $player_id ]] || fail "the join did not mint an id"
player_colour=$(grep -oE '#[0-9a-f]{6}' "$out/join.txt" | head -1)
[[ -n $player_colour ]] || fail "the join did not name a colour"
node -e '
const fs = require("fs");
const [id, colour, url, code] = process.argv.slice(1);
fs.writeFileSync("player.json", JSON.stringify(
	{ url, code, playerId: Number(id), name: "proof-player", colour }, null, 2,
));
' "$player_id" "$player_colour" "$url" "$code"
trap 'rm -f player.json' EXIT

echo "== player verbs refuse without a credential (a folder without one)"
set +e
( cd "$(mktemp -d)" && node "$root/dist/cli.js" place 300 0 ) > "$out/no-credential.txt" 2>&1
refused=$?
set -e
[[ $refused -eq 1 ]] || fail "the bare place exited $refused"
grep -q 'no player.json here — run `htd init` first' "$out/no-credential.txt" \
	|| fail "the refusal does not point at htd init"

echo "== load accepted (the file's stem is the label)"
set +e
htdctl load "$root/tests/fixtures/boot.json" --tower 1 > "$out/load.txt"
load_exit=$?
set -e
[[ $load_exit -eq 0 || $load_exit -eq 1 ]] || fail "load exited $load_exit"
grep -qE 'accepted · tower 1|refused · E_' "$out/load.txt" \
	|| fail "load neither staged nor refused"

echo "== place"
set +e
htdctl place 600 0 | tee "$out/place.txt"
place_exit=$?
set -e
[[ $place_exit -eq 0 || $place_exit -eq 1 ]] || fail "place exited $place_exit"
grep -qE 'ok · tower [0-9]+ placed|refused · E_' "$out/place.txt" || fail "place neither placed nor refused"
stamp_tail < "$out/place.txt" || fail "place has no stamp"

echo "== buy the energy ladder"
set +e
htdctl buy energyTier > "$out/buy.txt"
buy_exit=$?
set -e
[[ $buy_exit -eq 0 || $buy_exit -eq 1 ]] || fail "buy exited $buy_exit"
grep -qE 'ok · purchased|refused · E_' "$out/buy.txt" || fail "buy neither purchased nor refused"

echo "== post"
htdctl post "proof from the door" > "$out/post.txt"
grep -q '^ok' "$out/post.txt" || fail "post did not land"

echo "== the roster and the owners"
htdctl state > "$out/state-owners.txt"
grep -q '^roster ' "$out/state-owners.txt" || fail "state lists no roster"
grep -qE '^  [0-9]+ proof-player #' "$out/state-owners.txt" || fail "the joined seat is not on the roster"
grep -q ' · yours · ' "$out/state-owners.txt" || fail "no tower is marked yours"

echo "== start"
htdctl start > "$out/start.txt"
grep -q '^ok · the game starts' "$out/start.txt" || grep -q '^refused · E_RUNNING' "$out/start.txt" \
	|| fail "start neither started nor refused"
grep -q 'the game starts' "$out/start.txt" && grep -q 'roster' "$out/start.txt" \
	&& echo "started: $(head -1 "$out/start.txt")"

echo "== a second join refuses (the roster locked at start)"
set +e
htdctl join "$code" latecomer > "$out/join-late.txt"
late=$?
set -e
[[ $late -eq 1 ]] || fail "the late join exited $late"
grep -q 'refused · E_STARTED' "$out/join-late.txt" || fail "the late join refuses with E_STARTED"

echo "== feed with actors"
htdctl feed > "$out/feed.txt" || fail "feed exited nonzero"
grep -qE '^(world|proof-player) ' "$out/feed.txt" || fail "the feed lines carry no actors"
stamp_tail < "$out/feed.txt" || fail "feed has no stamp"

echo "== reset confirm (a new run; the roster stays)"
htdctl reset confirm > "$out/reset.txt"
grep -q '^ok · world reset' "$out/reset.txt" || fail "reset did not land"

echo "== watch streams once running"
htdctl watch --for 5s > "$out/watch.txt" || true
grep -qE '^(world|proof-player) ' "$out/watch.txt" || fail "the watch streamed no rows"
grep -q 'pregame · the world waits for start' "$out/watch.txt" \
	&& fail "a running world must not print the pregame wait line"

echo "PROOF OK"
