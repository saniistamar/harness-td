#!/usr/bin/env bash
# Stage the payload the sprite installs (024 P5.1): module wasm, frontman
# release, SPA dist, htdctl, the pie distro, and the wasm-opt wrapper.
# Writes into dist/payload/ and prints the five sha256 sums.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
out="$root/dist/payload"
rm -rf "$out"
mkdir -p "$out"

echo "== module wasm"
(cd "$root/htd-spacetime" && cargo build --release --target wasm32-unknown-unknown)
cp "$root/htd-spacetime/target/wasm32-unknown-unknown/release/htd_spacetime.wasm" \
	"$out/htd_spacetime.wasm"

echo "== frontman release"
(cd "$root/htd-service" && MIX_ENV=prod mise exec -- mix release --overwrite)
tar czf "$out/htd_service.tar.gz" -C "$root/htd-service/_build/prod/rel" .

echo "== the watch"
(cd "$root/htd-web" && VITE_DB_NAME=htd mise exec -- pnpm run build)
tar czf "$out/web-dist.tar.gz" -C "$root/htd-web/dist" .

echo "== the door"
(cd "$root/htdctl" && mise exec -- pnpm run build)
tar czf "$out/htdctl-dist.tar.gz" -C "$root/htdctl" dist package.json pnpm-lock.yaml

echo "== the authored data (the door's projections read it)"
tar czf "$out/data-dist.tar.gz" -C "$root" data

echo "== the seat"
tar czf "$out/pie-dist.tar.gz" -C "$root" pie

# The sprite gets the static binaryen 133 binary (not the host wrapper: the
# CLI's -all flag strip is a host-publish concern, and the sprite runs
# wasm-opt without -all explicitly).
cp -L "${WASM_OPT_BIN:-$HOME/.local/bin/wasm-opt}" "$out/wasm-opt"

sha256sum "$out"/* | tee "$out/SHA256SUMS"
echo "payload: $out"
