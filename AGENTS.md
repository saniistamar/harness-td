# AGENTS.md — harness-td

Harness TD is the fly.io hacksgiving entry: an agentic incremental
tower defense game. The event brief: https://fly.io/hacksgiving/.

## What this is

- The game is The Perfect Tower with the tower as a program.
- A modified pi-coding-agent is a player outside the system. It calls
  public queries and public actions through `htdctl`: load a program,
  place or remove a module, buy a tech-tree node, post to the journal,
  reset the world.
  Modules move through their programs (`flow.move`), never through the
  door. The player steers that agent; the browser only watches.
- A valid load hot-swaps mid-wave: the server validates it, the module
  interprets it every tick, and the next boundary's wave plan is the
  first AI read that sees it.
- Waves are planned at the boundary over slot cooldowns: data enemies
  with authored hitboxes, premade squads with authored scores, one
  global cooldown `X`, and a hidden plan per wave that surfaces as each
  spawn fires. Difficulty is the total points and the slot count; the
  run is endless. The economy is flat: a kill pays the record's bounty
  (points / 2), each wave's payout caps at half its budget, and one
  credit wallet pays placement, moves and the repriced tree with its
  repeatable cap ladders. Energy is a complexity cap: it limits the
  total node draw across all loaded programs, paid at load, not per
  execution.
- The ruleset runs as built: `data/game/` holds the collections,
  `data/schema/` is the shape authority, and `docs/architecture.md`
  states the musts.
- The play loop: one fly.io sprite boots the whole game from one
  setup script (the appliance). A SpacetimeDB module holds the world,
  a Phoenix frontman serves the SPA and proxies the database API, and
  agents write programs through the public API (`htdctl` is the headless
  door and its proof).

## The hard barrier

- The game's running code never sits on the player's machine.
  - The authoritative game is the SpacetimeDB module in the appliance;
    the sprite boots and fronts it.
  - The sprite is the player's to change freely.
  - The barrier is the design point: sprite freedom cannot corrupt
    the game.

## Map

| Path                 | Holds                                                                                                                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/game/`         | The nine authored collections (enemies, squads, weapons, tech tree, waves, economy, nodes, scorecard, manifest).                                                                                |
| `data/schema/`       | The hand-written JSON Schema per collection plus `_defs`; the shape authority.                                                                                                                  |
| `prototype/`         | The 001 prototype: engine, editor, harness. Its README is the language spec.                                                                                                                    |
| `htd-spacetime/`     | The game module (Rust): node language, world sim, reducers, scorecard.                                                                                                                          |
| `htd-server/`        | The frontman (Phoenix): SPA host, allowlisted `/stdb` proxy, `/health`.                                                                                                                         |
| `htd-web/`           | The SPA. Read-only spectator: the board screen (board + records column) with the inspector, journal and tech tree as full screens.                                                              |
| `htd-web/showcases/` | Development-only entries over the shared libs: `arena`, the scripted battle; `canvas`, the only canvas showcase (a read-only program gallery that never mounts an arena). Never product routes. |
| `htdctl/`            | The player's door: a CLI and a daemon over the public `/stdb` API, one output contract, ten verbs. The bindings live here.                                                                      |
| `pie/`               | The player's distro: a composed pi seat (`~/.pie`) with two skills, a workspace (`~/pie`), and a launcher.                                                                                      |
| `scripts/`           | `setup-sprite.sh` (deploy), `build-payload.sh`, and the `spacetime.json` generate config. No package of its own.                                                                                |
| `docs/`              | `architecture.md`, the design requirements.                                                                                                                                                     |
| `references/`        | Pinned upstream submodules: SpacetimeDB `v2.16.3`, pi agent CLI `v1.6.1`, sprites-docs, fly-docs, foldkit `foldkit@0.171.0`, unocss `v66.13.0`, tinybase `v10.1.0`, effect `effect@4.1.6`.      |
| `README.md`          | How to run, develop, and deploy.                                                                                                                                                                |
| `slides/`            | Sketches: the intent. The docs state the requirements.                                                                                                                                          |

## Orientation

- The authority map: the sketches in `slides/` carry the intent; the
  docs state the requirements and the docs win a conflict;
  `docs/architecture.md` states the musts; the code on HEAD is the
  runtime for local dev — what it does is a fact, not a vote on the
  design; the workshop journal is history, and no reader needs it; a
  content report is generated output, never intent or authority;
  `data/schema/` owns the data shapes.
- Day-to-day order: `README.md` for runs and checks,
  `docs/architecture.md` for the musts, `prototype/README.md` for the
  001 language spec, this file for the map. This repo's authority is
  local; it does not direct a reader to another repo.
- The browser is read-only: a global strip carries the doors and connection
  truth; the board screen pairs the arena (with its stopwatch overlay) with
  a run-ladder rail — wave and caps, module chips, a two-voice spectator
  chat journal, and a fixed scoreline. Hover or focus a chip for transient
  program detail; click opens the inspector. The inspector, journal and
  tech tree are full screens from the strip; Escape returns to the board.
  The web filters per-tick leaks and all but the latest tower death; the
  module keeps the full journal. No editing, gating or world control exists
  in the SPA. The two development-only showcases are built:
  `showcases/arena`, the scripted battle, and `showcases/canvas`, the only
  canvas showcase — a read-only program gallery that never mounts an arena.
- The data home: enemies, squads, weapons, the tech tree, the wave
  ladder, the economy and the node catalog are `data/game/` files whose
  shape `data/schema/` owns; the snapshot carries code constants only,
  not the catalogs.
- `references/` holds read-only pinned upstream source. Never edit
  inside it. Bump a pointer deliberately: the SpacetimeDB pin pairs
  with the `spacetimedb` dependency pins in `htd-web/package.json`,
  `htdctl/package.json`, and the module's `Cargo.toml`.
- After repinning `references/spacetimedb`, run `mise run
  spacetime-build` again.
- Tools enter through `mise.toml`: node, pnpm, elixir, biome, and the
  spacetime tasks. Rust runs through rustup stable, not mise.
- The formatting gate is `mise exec -- biome check .` (tabs).
  Generated trees stay out of biome: `module_bindings/`,
  `rust_snapshot.json`, `scripts/spacetime.json` (see `biome.json`).

## Webapp

`htd-web/` runs on foldkit (the shell) with UnoCSS and a TinyBase game
database. The product application is `htd-web/index.html`: it boots
`htd-web/src/entry.ts` and the product build emits `index.html` only.
The development showcases — `showcases/arena`, the scripted battle,
and `showcases/canvas`, the only canvas showcase — build over the
shared arena and canvas libs (`pnpm dev:showcases`); the canvas
showcase never mounts an arena. The tree
under `src/`: `entry.ts`, `main.ts` (the shell), `message.ts` (the
schema-typed messages), `arena/` (the stage mounts, the FX), `canvas/`
(the read-only renderer and the inspector mount), `editor/`
(the program model: registry, shipped examples, cost, types), `game/` (the database, its codec,
handlers, projections, motion), `shell/` (connection, feed, db, refusals),
`styles/`, `views/`, `tokens.ts`; the journal and tech-tree
views live under `views/`, and the spectate screen seats the run-ladder
rail beside the stage. `src/module_bindings/` is
generated. `tests/` holds the node-side pins: refusals, the Rust
snapshot, the bindings surface and the `ajv` validation of
`data/game` against `data/schema`.

**Web UI review practice:** a single screenshot is not enough for a live
board. Before calling web UI work done, take a real-time frame strip with
`mise exec -- pnpm run capture:timeline -- --out <dir> --frames 12
--interval-ms 500 --wait-text connected` from `htd-web/` (add `--width 390
--height 844` for mobile). The script writes one full-page PNG per frame and
a `manifest.json` with wall-clock offsets. Read the frames with vision: look
for flicker, a flash that never clears, a banner that collides with the
stopwatch, a scrolled feed that stops following, and layout drift between
states. `scripts/capture.mjs --sequence` is the separate fake-clock sim
probe; it does not replace this strip.

- The process model: the shell is one foldkit program. Its model holds
  shell state and the HUD summary only. The game world lives in a
  TinyBase database outside the model. The connection is a managed
  resource; the arena and the canvas are their own processes the shell
  mounts — the stage on the board screen, the canvas read-only in the
  inspector. Props go
  down as captured-at-mount args and element commands; messages come up.
  The connection's handlers are the only writers of the game database,
  created exactly once at entry start. The tech tree and journal are
  views over that database, not processes.
- Every process is a scoped Effect fiber or stream inside its mount,
  resource, or subscription. No bare timers. Nothing outlives its
  owner. A process catches its own defect, reports one `ProcessDied`,
  and the shell names it on the plate.
- Pins: `foldkit` 0.171.0, `effect` 4.1.6, `@effect/platform-browser`
  4.1.6, `@foldkit/vite-plugin` 0.29.1, `unocss` 66.13.0, `tinybase`
  10.1.0. The upstreams sit in `references/` at the same tags.
  Imports come from the npm packages, never from `references/`.
- Follow the conventions template at
  `references/foldkit/packages/create-foldkit-app/templates/base/FOLDKIT.md`:
  a Schema-typed model, `defineMessageUnion`, `Message.match`,
  `modifyFields`, the entry and definitions split, commands named for
  the effect they perform.
- Mount is the escape hatch for an imperative canvas or widget; the
  arena and the canvas mount through `Mount.defineStream`. `foldkit/canvas`
  stays closed (five shapes, no device-pixel ratio): the arena draws
  through its own painter module.
- UnoCSS runs `preset-wind3` (`htd-web/uno.config.ts`); the theme reads
  `src/tokens.ts`. Class extraction reads the TypeScript sources; every
  class name composed at run time must join the `safelist`, and
  `src/uno-safelist.test.ts` is the guard. Design tokens are the one
  source of colors and curves.
- Tests: vitest runs two projects — `app` (`src/**/*.test.ts`,
  happy-dom, foldkit's setup; story tests drive `update`, scene tests
  drive the rendered view, beside the code) and `node` (`tests/`: the
  refusal surface, the Rust snapshot pins, the bindings surface, the
  `data-schema` `ajv` validation).
  Clocks are injected. No test sleeps. The model's web-side pins: the
  editor registry's vocabularies read `data/game/nodes.json` and
  `weapons.json`, the safelist guard covers the composed slot, roster
  and journal classes, and the Rust snapshot pins the code constants.
  The sim-side pins (feasibility, the plan shape, the pool, the journal
  kinds) live in `htd-spacetime`.
- Checks, run in `htd-web/`: `mise exec -- pnpm test`,
  `mise exec -- pnpm run build`, `mise exec -- pnpm exec tsc -p
  tsconfig.json --noEmit` (strict flags over hand-written code),
  `mise exec -- pnpm exec tsc -p tsconfig.bindings.json --noEmit`
  (base flags over the generated tree).

## Open questions

- The design risks are `htd-web/PRODUCT.md` § Design risks: the run
  horizon, the single-tenant public door, and the missing multi-module
  score axis.
- Client reach is solved for the sprite: the frontman's allowlisted
  `/stdb` proxy carries the whole SDK surface (see `docs/architecture.md`
  § The appliance).
