#!/usr/bin/env bash
# The first session (024 P2.10): a fresh world, read, watch, act, read back.
# Asserts the epoch line, the since-your-last-read line, and a player row.
set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/.." && pwd)
out=${FIRST_SESSION_OUT:-"$root/../../../.agents/work/harness-td-agent/proof/first-session"}
mkdir -p "$out"

url=${HTD_URL:-http://127.0.0.1:8080/stdb/}
while [[ $# -gt 0 ]]; do
	case "$1" in
		--url) url=$2; shift 2 ;;
		*) echo "usage: first-session.sh [--url <base>]" >&2; exit 2 ;;
	esac
done
export HTD_URL=$url

htdctl() { node "$root/dist/cli.js" "$@"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

echo "== reset"
htdctl reset confirm > "$out/reset.txt"
grep -q 'world reset · run' "$out/reset.txt" || fail "reset did not land"
cat "$out/reset.txt"

echo "== state --board"
# The world row lands a message after the reset's row: give the read a
# moment to see the boot state.
for _ in 1 2 3 4 5 6 7 8 9 10; do
	htdctl state --board > "$out/state-board.txt"
	grep -q '^wave 1 · run' "$out/state-board.txt" && break
	sleep 0.3
done
grep -q '^wave 1 · run' "$out/state-board.txt" || fail "the world did not boot at wave 1"
cat "$out/state-board.txt"

echo "== the first load"
htdctl load 1 "$root/tests/fixtures/boot.json" > "$out/load.txt"
grep -q 'accepted' "$out/load.txt" || fail "the boot program did not load"
cat "$out/load.txt"

echo "== watch until the first leak"
htdctl watch --for 180s --until leak | tee "$out/watch.txt" || fail "the boot wave never leaked"
grep -q 'world leak' "$out/watch.txt" || fail "no leak row in the stream"

echo "== the first buy"
set +e
htdctl buy energy1 > "$out/buy.txt"
set -e
grep -qE 'ok · purchased|refused · E_OWNED' "$out/buy.txt" || fail "neither purchased nor owned"
cat "$out/buy.txt"

echo "== state"
htdctl state > "$out/state.txt"
grep -q '^epoch · tick' "$out/state.txt" || fail "no epoch line"
grep -q 'since your last read' "$out/state.txt" || fail "no since-your-last-read line"
cat "$out/state.txt"

echo "== journal"
htdctl journal 20 > "$out/journal.txt"
grep -q ' you ' "$out/journal.txt" || fail "no player row"
cat "$out/journal.txt"

echo "FIRST SESSION OK · $out"
