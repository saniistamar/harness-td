# AGENTS.md — harness-td

Harness TD is the fly.io hacksgiving entry: an agentic incremental
tower defense game. The event brief: https://fly.io/hacksgiving/.

## What this is

- The game is The Perfect Tower with the tower as a program.
- A modified pi-coding-agent is a player outside the system. It calls
  public queries and public actions: load a program, place, move or
  remove a module, buy a tech-tree node, post to the journal. The player
  steers that agent; the browser only watches.
- A valid load hot-swaps mid-wave: the server validates it, the module
  interprets it every tick, and the next boundary's wave plan is the
  first AI read that sees it.
  The Lua plan is retired.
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
- The ruleset is built in its 019 form
  (`journals/harness-td/019-the-run-the-clock-and-the-data-home.md`):
  `data/game/` holds the collections, `data/schema/` is the shape
  authority, and the docs state the running model.
  `docs/architecture.md` § Design status is the boundary.
- The play loop: one fly.io sprite boots the whole game from one
  setup script (the appliance). A SpacetimeDB module holds the world,
  a Phoenix frontman serves the SPA and proxies the database API, and
  agents write programs through the public API
  (`scripts/push-program.mjs` is the headless proof).

## The hard barrier

- The game's running code never sits on the player's machine.
  - The authoritative game is the SpacetimeDB module in the appliance;
    the sprite boots and fronts it.
  - The sprite is the player's to change freely.
  - The barrier is the design point: sprite freedom cannot corrupt
    the game.

## Map

| Path                         | Holds                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `data/game/`                 | The nine authored collections (enemies, squads, weapons, tech tree, waves, economy, nodes, scorecard, manifest).                                                                           |
| `data/schema/`               | The hand-written JSON Schema per collection plus `_defs`; the shape authority.                                                                                                             |
| `prototype/`                 | The 001 prototype: engine, editor, harness. Its README is the language spec.                                                                                                               |
| `htd-spacetime/`             | The game module (Rust): node language, world sim, reducers, scorecard.                                                                                                                     |
| `htd-server/`                | The frontman (Phoenix): SPA host, allowlisted `/stdb` proxy, `/health`.                                                                                                                    |
| `htd-web/`                   | The SPA. Design target: read-only board, records column (journal and tree), inspector/canvas; the incumbent code still carries the retired editor.                                         |
| `htd-web/editor-playground/` | Incumbent development bench around the editor core; no server, world, or product controls.                                                                                                 |
| `htd-web/showcases/`         | Development-only arena and canvas showcases over the shared libs; never product routes.                                                                                                    |
| `scripts/`                   | `push-program.mjs` (headless API proof) and `setup-sprite.sh` (deploy). A pnpm package.                                                                                                    |
| `docs/`                      | `architecture.md`, the design record.                                                                                                                                                      |
| `references/`                | Pinned upstream submodules: SpacetimeDB `v2.16.3`, pi agent CLI `v1.6.1`, sprites-docs, fly-docs, foldkit `foldkit@0.171.0`, unocss `v66.13.0`, tinybase `v10.1.0`, effect `effect@4.1.6`. |
| `README.md`                  | How to run, develop, and deploy. The mechanical authority.                                                                                                                                 |
| `slides/`                    | Sketches: illustrations of authority, not authority. Change usually begins here.                                                                                                           |

## Orientation

- Authority order: `README.md` for runs and checks, `docs/architecture.md`
  for design, `prototype/README.md` for the 001 language spec, this
  file for intent and map. This repo's authority is local; it does not
  direct a reader to another repo.
- Sketches in `slides/` are illustrations of that authority, never
  authority themselves. Change usually begins in a sketch, then lands
  in the docs.
- Sketches and docs lead; code lands when the work needs it. Authority
  stays in docs and journal entries, never in a sketch.
- The browser design is read-only: board, records column (journal and
  tech tree) and the
  inspector (the read-only canvas). `htd-web` offers no editing, gating
  or world controls; the agent's steering surface is outside this repo's
  SPA and undecided. The editor playground is the incumbent bench; the
  two development-only showcases are built: `showcases/arena` (a
  scripted battle) and `showcases/canvas` (a read-only program gallery).
  The canvas showcase never mounts an arena.
- The data home: enemies, squads, weapons, the tech tree, the wave
  ladder, the economy and the node catalog are `data/game/` files whose
  shape `data/schema/` owns; the snapshot carries code constants only,
  not the catalogs. The docs are authority; the sketches lead them in
  time.
- `references/` holds read-only pinned upstream source. Never edit
  inside it. Bump a pointer deliberately: the SpacetimeDB pin pairs
  with the `spacetimedb` dependency pins in `htd-web/package.json`,
  `scripts/package.json`, and the module's `Cargo.toml`.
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
`htd-web/editor-playground/` is the incumbent, development-only Foldkit
entry that mounts the editor core with no shell, game database, or
server; run it with `pnpm dev:editor` from `htd-web`. The development
showcases — `showcases/arena` and `showcases/canvas` — build over the
shared arena and canvas libs, and the canvas showcase never mounts an
arena (`pnpm dev:showcases`). The tree
under `src/`: `entry.ts`, `main.ts` (the shell), `message.ts` (the
schema-typed messages), `arena/` (the stage mounts, the FX), `editor/`
(the editor core and its canvas mount), `game/` (the database, its codec,
handlers, projections, motion), `shell/` (connection, feed, commands,
refusals), `styles/`, `views/`, `tokens.ts`; the journal and tech-tree
views live under `views/`, and the spectate face seats them in the
records column beside the board. `src/module_bindings/` is
generated. `tests/` holds the node-side pins: refusals, the Rust
snapshot, the bindings surface and the `ajv` validation of
`data/game` against `data/schema`.

- The process model: the shell is one foldkit program. Its model holds
  shell state and the HUD summary only. The game world lives in a
  TinyBase database outside the model. The connection is a managed
  resource; the arena and the canvas are their own processes the shell
  mounts — the stage on the spectate screen, the canvas read-only in the
  inspector. The play mode and its live miniature are retired. Props go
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

- The authoritative list is `docs/architecture.md` § The Debts. The
  headline open items: the run horizon, the agent's decision cadence
  mid-wave, a multi-module score axis, the single-tenant door, and
  the missing authoring desk.
- Client reach is solved for the sprite: the frontman's allowlisted
  `/stdb` proxy carries the whole SDK surface (see `docs/architecture.md`
  § The frontman's door).
