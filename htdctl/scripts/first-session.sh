#!/usr/bin/env bash
# The first session (024 P2.10, 027 recut): a fresh pregame world, join,
# start, read, watch, act, read back. Asserts the epoch line, the
# since-your-last-read line, and a player row. The caller's stack: --url
# or HTD_URL, the join code as HTD_CODE (or --code).
set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/.." && pwd)
out=${FIRST_SESSION_OUT:-"$root/.agents/work/proof/first-session"}
mkdir -p "$out"

url=${HTD_URL:-http://127.0.0.1:8080/stdb/}
code=${HTD_CODE:-}
while [[ $# -gt 0 ]]; do
	case "$1" in
		--url) url=$2; shift 2 ;;
		--code) code=$2; shift 2 ;;
		*) echo "usage: first-session.sh [--url <base>] [--code <code>]" >&2; exit 2 ;;
	esac
done
export HTD_URL=$url
export HTD_PLAYER=$out/player.json

[[ -n $code ]] || { echo "first-session needs the join code: --code or HTD_CODE" >&2; exit 2; }

htdctl() { node "$root/dist/cli.js" "$@"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

echo "== the pregame state"
htdctl state > "$out/state-pregame.txt"
grep -q '^pregame · the world waits for start' "$out/state-pregame.txt" \
	|| fail "the world is not in pregame"
cat "$out/state-pregame.txt"

echo "== the pregame watch blocks (and says so)"
htdctl watch --for 2s > "$out/watch-pregame.txt" || true
grep -q 'pregame · the world waits for start' "$out/watch-pregame.txt" \
	|| fail "the pregame watch did not say it waits"

echo "== join"
htdctl join "$code" first-player > "$out/join.txt"
grep -qE '^joined · player [0-9]+ · first-player · #' "$out/join.txt" \
	|| fail "join did not mint a seat"
cat "$out/join.txt"

player_id=$(sed -n 's/^joined · player \([0-9]*\) · .*/\1/p' "$out/join.txt")
colour=$(grep -oE '#[0-9a-f]{6}' "$out/join.txt" | head -1)
node -e '
const fs = require("fs");
const [id, colour, url, code] = process.argv.slice(1);
fs.writeFileSync(process.env.HTD_PLAYER, JSON.stringify(
	{ url, code, playerId: Number(id), name: "first-player", colour }, null, 2,
));
' "$player_id" "$colour" "$url" "$code"
trap 'rm -f "$HTD_PLAYER"' EXIT

echo "== the first load (a tower the player does not own yet re-owns)"
htdctl load "$root/tests/fixtures/boot.json" --tower 1 > "$out/load.txt"
grep -q 'accepted' "$out/load.txt" || fail "the boot program did not stage"
cat "$out/load.txt"

echo "== start"
htdctl start > "$out/start.txt"
grep -q '^ok · the game starts' "$out/start.txt" || fail "the game did not start"
cat "$out/start.txt"

echo "== watch until the first leak"
htdctl watch --for 180s --until leak | tee "$out/watch.txt" || fail "the boot wave never leaked"
grep -q 'world leak' "$out/watch.txt" || fail "no leak row in the stream"

echo "== the first ladder buy"
set +e
htdctl buy energyTier > "$out/buy.txt"
buy_exit=$?
set -e
grep -qE 'ok · purchased|refused · E_' "$out/buy.txt" || fail "neither purchased nor refused"
[[ $buy_exit -eq 0 || $buy_exit -eq 1 ]] || fail "buy exited $buy_exit"
cat "$out/buy.txt"

echo "== the run's own state"
htdctl state > "$out/state.txt"
grep -q '^wave 1 · run' "$out/state.txt" || fail "the run did not reach wave 1"
grep -q '^epoch · tick' "$out/state.txt" || fail "no epoch line"
grep -q 'since your last read' "$out/state.txt" || fail "no since-your-last-read line"
grep -q '^roster ' "$out/state.txt" || fail "no roster line"
grep -q ' · yours · ' "$out/state.txt" || fail "no tower marked yours"
cat "$out/state.txt"

echo "== reset confirm: a new run, the roster kept"
htdctl reset confirm > "$out/reset.txt"
grep -q '^ok · world reset' "$out/reset.txt" || fail "reset did not land"
for _ in 1 2 3 4 5 6 7 8 9 10; do
	htdctl state > "$out/state-after-reset.txt"
	grep -q '^wave 1 · run 2' "$out/state-after-reset.txt" && break
	sleep 0.3
done
grep -q '^wave 1 · run 2' "$out/state-after-reset.txt" \
	|| fail "the world did not restart at wave 1"
grep -q '^roster 1' "$out/state-after-reset.txt" \
	|| fail "the roster did not survive the reset"
cat "$out/state-after-reset.txt"
