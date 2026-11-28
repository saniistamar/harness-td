#!/usr/bin/env bash
# The plumbing proof (024 P2.10): every verb, every exit code, against a
# running stack. The stack is the caller's: pass --url or set HTD_URL.
set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/.." && pwd)
out=${PROOF_OUT:-"$root/../../../.agents/work/harness-td-agent/proof"}
mkdir -p "$out"

url=${HTD_URL:-http://127.0.0.1:8080/stdb/}
while [[ $# -gt 0 ]]; do
	case "$1" in
		--url) url=$2; shift 2 ;;
		*) echo "usage: proof.sh [--url <base>]" >&2; exit 2 ;;
	esac
done
export HTD_URL=$url

htdctl() { node "$root/dist/cli.js" "$@"; }

fail() { echo "FAIL: $*" >&2; exit 1; }

stamp_tail() { tail -n 1 | grep -E '^tick [0-9]+ · [0-9:]+ · ' >/dev/null; }

echo "== state"
htdctl state | tee "$out/state.txt" | stamp_tail || fail "state has no stamp"
grep -q '^wave ' "$out/state.txt" || fail "state has no wave line"

echo "== catalog nodes"
htdctl catalog nodes | tee "$out/catalog-nodes.txt" | stamp_tail || fail "catalog has no stamp"
grep -q 'records' "$out/catalog-nodes.txt" || fail "catalog names no records"

echo "== load refused"
set +e
htdctl load 1 "$root/tests/fixtures/cycle.json" | tee "$out/load-refused.txt"
code=$?
set -e
[[ $code -eq 1 ]] || fail "a refused load must exit 1, got $code"
grep -q 'E_CYCLE' "$out/load-refused.txt" || fail "the refusal names E_CYCLE"

echo "== load accepted"
htdctl load 1 "$root/tests/fixtures/boot.json" | tee "$out/load-accepted.txt" | stamp_tail || fail "load has no stamp"
grep -q 'accepted · module 1' "$out/load-accepted.txt" || fail "the acceptance row is missing"

echo "== place"
set +e
htdctl place 600 0 | tee "$out/place.txt"
code=$?
set -e
[[ $code -eq 0 || $code -eq 1 ]] || fail "place exited $code"
grep -qE 'ok · module [0-9]+ placed|refused · E_' "$out/place.txt" || fail "place neither placed nor refused"
stamp_tail < "$out/place.txt" || fail "place has no stamp"

echo "== buy"
set +e
htdctl buy energy1 | tee "$out/buy.txt"
code=$?
set -e
[[ $code -eq 0 || $code -eq 1 ]] || fail "buy exited $code"
grep -qE 'ok · purchased|refused · E_OWNED' "$out/buy.txt" || fail "buy neither purchased nor owned"
stamp_tail < "$out/buy.txt" || fail "buy has no stamp"

echo "== post"
htdctl post "proof: the door opens" | tee "$out/post.txt" | stamp_tail || fail "post has no stamp"

echo "== watch"
set +e
htdctl watch --for 90s --until leak | tee "$out/watch.txt"
code=$?
set -e
[[ $code -eq 0 ]] || fail "watch ended without a leak (exit $code)"
grep -q 'world leak' "$out/watch.txt" || fail "the watch carried no leak row"

echo "== reset"
htdctl reset confirm | tee "$out/reset.txt" | stamp_tail || fail "reset has no stamp"
grep -q 'world reset · run' "$out/reset.txt" || fail "the reset row is missing"

echo "== journal"
htdctl journal 20 | tee "$out/journal.txt" | stamp_tail || fail "journal has no stamp"
grep -q ' you ' "$out/journal.txt" || fail "the journal carries no player row"

echo "PROOF OK · $out"
