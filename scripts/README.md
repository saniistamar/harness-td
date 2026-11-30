# harness-td scripts

Deployment and generation helpers. The player's client is `../htdctl/`;
nothing here is a runtime client.

## Deploy paths

- `../server.sh` — the primary path. Run `sh server.sh` from a clone in the
  sprite console. It builds the sim, the service, the watch and the door
  with the image's toolchain (no mise), installs only what the image
  lacks, stages the six canonical payloads under `/srv/htd/payload`, then
  hands bring-up to this script. `sh server.sh --fresh-world` deletes the database
  first, so the new world gets a new roster; without the flag a re-run
  keeps the world and its roster.
- `setup-sprite.sh` — the payload path, for release assets where a build
  on the sprite is impractical. Push this script plus the six payloads,
  then run `bash /srv/htd/setup-sprite.sh`. It boots SpacetimeDB
  standalone, publishes the sim, runs the service release and the SPA,
  and registers the sprite service `htd-service`. Idempotent
  (sha-stamped steps), recovery-safe.

## Helpers

- `dev-world.sh` — a local world on :3000/:8080 with a fixed dev join
  code, for playing on one machine (README § Play).
- `build-payload.sh` — stages the payload tarballs the sprite installs
  (module wasm, service release, SPA dist, `htdctl`, authored data,
  `wasm-opt`).
- `spacetime.json` — the `spacetime generate` config: the bindings land
  in `../htdctl/src/module_bindings`.
- `strip-private-bindings.mjs` — drops the private row types the
  generator emits; idempotent; exits non-zero when one survives.
- `wasm-opt` — a wrapper for the pinned CLI that strips `-all` (binaryen
  133's compact imports break the 2.16.3 schema inspector).

Pairing: the module publishes as `htd`; the SPA bakes `VITE_DB_NAME`
(default `htd`); `htdctl` defaults `--db htd`. All three must name the
same database.
