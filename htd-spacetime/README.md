# htd-spacetime

The harness-td game module for SpacetimeDB v2.16.3: the 001 program
language (registry, compiler, interpreter) plus the 002 world sim
(waves, arena, economy), published as one wasm module.

Before touching the module's public surface — node catalogue, caps,
tuning constants, refusal codes — re-emit the client mirror and commit
it with the change: `cd htd-spacetime && HTD_UPDATE_SNAPSHOT=1 cargo
test client_snapshot` (writes `../htd-web/src/rust_snapshot.json`,
which `htd-web`'s tests pin against).
