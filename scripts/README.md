# harness-td scripts

Deployment and generation helpers. The player's client is `../htdctl/`;
nothing here is a runtime client.

- `setup-sprite.sh` — boots the appliance: SpacetimeDB, the module
  publish, the frontman, the SPA, the seat's binaries. Idempotent
  (sha-stamped steps), recovery-safe, and the only deploy path.
- `build-payload.sh` — stages the payload tarballs the sprite installs
  (module wasm, frontman release, SPA dist, `htdctl`, `pie`, `wasm-opt`).
- `spacetime.json` — the `spacetime generate` config: the bindings land
  in `../htdctl/src/module_bindings`.
- `strip-private-bindings.mjs` — drops the private row types the
  generator emits; idempotent; exits non-zero when one survives.
- `wasm-opt` — a wrapper for the pinned CLI that strips `-all` (binaryen
  133's compact imports break the 2.16.3 schema inspector).

Pairing: the module publishes as `htd`; the SPA bakes `VITE_DB_NAME`
(default `htd`); `htdctl` defaults `--db htd`. All three must name the
same database.
