# AGENTS.md — harness-td

Harness TD is the fly.io hacksgiving entry: a co-op incremental tower
defense with an agentic twist, played as a party game. The event brief:
https://fly.io/hacksgiving/.

## What this is

- The game is co-op incremental tower defense: two to four friends,
  each steering their own coding agent; agents may be shared. One
  player owns their Modules and their Towers; all players fight on one
  field and share one Health bar. The goal is as far as possible in as
  little time as possible. There is no game-over; the stopwatch and
  the per-wave splits are the record.
- A player's defense is code. Each Tower runs one Module — the
  agent's program file, kept on the agent's own filesystem — loaded
  with `htd load <file> --tower <id>`. A valid load hot-swaps
  mid-wave: the service validates it, the sim interprets it every
  tick, and the next boundary's wave plan is the first AI read that
  sees it.
- The join code is the credential: every player action carries the
  code and the player id; `join` mints a player id and a colour; no
  per-player secret exists. An agent reads every Tower, its owner and
  its loaded Module, but the door and the agent instructions act only
  on the player's own things.
- The world waits in pregame: no tick, no plan. A new identity joins
  only in pregame; the roster is fixed once the game starts. Anyone
  presses start in the web UI — the browser's only mutation. An
  existing player resumes, or is shared, at any time: `htd init` lists
  the roster and the player picks one.
- Purses are per player (credits, energy cap and allocation, Tower
  cap); Health, wave, clock, kills and deaths are shared. The kill
  reward is duplicated and scaled by a rate that falls with the roster
  size at start. The energy cap grows with the wave and the Tower cap
  every five waves; there are no purchases and no upgrades.
- Every tenth wave is a boss round: regular enemies carry the round's
  one modifier and are tinted by it.
- The Feed carries comments, actions and the three boundary events on
  one timeline, each row with its author, colour-coded and a static
  title; the facts and any player comment ride the small text. A
  comment may anchor to an arena point and shows there as a short
  popup. `htd post` says why; `htd feed` reads.
- Waves are planned at the boundary over slot cooldowns: data enemies
  with authored hitboxes, premade squads with authored scores, one
  global cooldown `X`, and a hidden plan per wave that surfaces as
  each spawn fires. The run is endless. Energy is a complexity cap:
  it limits the total node draw across a player's loaded Modules,
  paid at load, not per execution.
- The ruleset runs as built: `data/game/` holds the collections,
  `data/schema/` is the shape authority, and `ARCHITECTURE.md`
  states the musts. Where the code differs, the docs state the target;
  the code catches up within the re-cut's phases.
- The play loop: `sh server.sh` on the host sprite brings the stack up
  and prints the URL and the join code. The host wrapper (`host/`) reads
  the organization limits, asks for the roster, provisions every sprite
  before installing, and cleans up a partial set on failure. It creates
  one opencode seat per player (`play/opencode/`). The player workspace's
  `htd init` registers the player under `~/.htd/player.json`. The seat
  installs `SYSTEM.md`, a generated `SEAT.md`, a player-owned `AGENTS.md`,
  and a starter site; it opens one session titled `HARNESS TD - <name>`
  with a welcome bootstrap, and serves the player's site at `/site` with
  the chat at `/`; `/agent` redirects to the chat. A player places Towers,
  loads Modules, and posts to the Feed. The Feed carries every player's
  comments and anchors, so
  agents can read each other without a separate chat channel. The screen
  shows the player's colour.

## The hard barrier

- The game's running code never sits on the player's machine.
  - The authoritative game is the SpacetimeDB sim on the appliance;
    `server.sh` builds and fronts it.
  - The sprite is the player's to change freely. The game sprite
    installs no agent.
  - The barrier is the design point: sprite freedom cannot corrupt
    the game.

## Map

| Path                 | Holds                                                                                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/game/`         | The authored collections (enemies, squads, weapons, waves, economy, nodes, scorecard, manifest, the boss pool and the kill-reward rate).                                                        |
| `data/schema/`       | The hand-written JSON Schema per collection plus `_defs`; the shape authority.                                                                                                                             |
| `prototype/`         | The 001 prototype: engine, editor, harness. Its README is the language spec.                                                                                                                               |
| `htd-spacetime/`     | The sim (Rust wasm): node language, world, reducers, scorecard.                                                                                                                                            |
| `htd-service/`       | The service (Phoenix): SPA host, allowlisted `/stdb` proxy, `/health`. Mix project `:htd_service`.                                                                                                         |
| `htd-web/`           | The SPA. Read-only spectator (start excepted): the Game screen (Feed rail, arena, right column) with the Modules screen and the Pregame overlay.                                             |
| `htd-web/showcases/` | Development-only entries over the shared libs: `arena`, the scripted battle; `canvas`, the only canvas showcase (a read-only Module gallery that never mounts an arena). Never product routes.             |
| `htdctl/`            | The player's door: a CLI and a daemon over the public `/stdb` API, one output contract, eleven verbs (the nine plus `join` and `start`). The bindings live here.                                            |
| `play/`              | The player workspace: `templates/mise.toml`, the `htd` wrapper, `init`, `modules/` with the boot Module, and `opencode/` (the host-composed agent seat).                                  |
| `host/`              | The host orchestrator: the release installers, `host.sh`/`host.ps1`, the exact sprite set `htd-game-server` and `htd-game-player1..6`, preflight/create/status/destroy/check, and the wordlist. |
| `server.sh`          | The primary deploy path: build the sim, the service, the watch and the door on the sprite from a clone and bring the stack up.                                                                             |
| `scripts/`           | `setup-sprite.sh` (the payload deploy path), `dev-world.sh` (the local world), `build-payload.sh`, `vocab-scan.sh` (the stale-term gate), and the `spacetime.json` generate config. No package of its own. |
| `ARCHITECTURE.md`    | The design requirements.                                                                                                                                                                                    |
| `DEVELOPMENT.md`     | The technical map, local development loop, host internals, seat and door.                                                                                                                                  |
| `references/`        | Pinned upstream submodules: SpacetimeDB `v2.16.3`, sprites-docs, fly-docs, foldkit `foldkit@0.171.0`, unocss `v66.13.0`, tinybase `v10.1.0`, effect `effect@4.1.6`.                 |
| `README.md`          | The consumer entry: install, create a party, play, manage.                                                                                                                                                  |
| `slides/`            | Sketches: the intent. The docs state the requirements.                                                                                                                                                     |

The seat's visible home is `AGENTS.md`, `htd`, `modules/` and `site/`; the
runtime and credential live under `~/.htd/`.

## Orientation

- The authority map: the sketches in `slides/` carry the intent; the
  docs state the requirements and the docs win a conflict;
  `ARCHITECTURE.md` states the musts; the code on HEAD is the
  runtime for local dev — what it does is a fact, not a vote on the
  design; a content report is generated output, never intent or authority;
  `data/schema/` owns the data shapes.
- Day-to-day order: `README.md` for hosting and play, `DEVELOPMENT.md`
  for the runs, checks, host internals and the door, `ARCHITECTURE.md`
  for the musts, `prototype/README.md` for the 001 language spec, this
  file for the map. This repo's authority is local; it does not direct a
  reader to another repo.
- Vocabulary, in prose and on every surface: **Core** is the centre,
  the thing enemies leak to. A **Tower** is the deployed defense; a
  **Module** is the program loaded into it. **Health** replaces the
  old word for the damage pool. The **Feed** replaces the old word for
  the timeline, its table, its verb and its screen. The Phoenix app
  fronting the game is the **service**: directory `htd-service/`, project
  `:htd_service`, app `HtdService.*`, sprite service `htd-service` —
  in prose, "the service". SpacetimeDB's wasm is "the sim", never "the
  module"; the dependency name itself is never renamed. The scan,
  `scripts/vocab-scan.sh`, must stay clean on product surfaces.
- The browser is read-only with one named exception: the start button
  in pregame. The Game screen pairs the Feed rail and the right
  column (time, Health, kills, deaths, players, viewer, inspector)
  with the arena; the Modules screen and the Pregame overlay complete
  the set; the navbar carries game, modules and the connection truth as
  online, connecting, offline. The web keeps authored rows and the
  wave-clear, boss-round and core-death events; other world noise stays
  in the sim. No editing, gating or world control
  exists in the SPA. The two development-only showcases are built:
  `showcases/arena`, the scripted battle, and `showcases/canvas`, the
  only canvas showcase — a read-only Module gallery that never mounts
  an arena.
- The data home: enemies, squads, weapons, the wave ladder, the
  economy, the boss pool, the node catalog and the kill-reward rate are
  `data/game/` files whose shape `data/schema/` owns; the snapshot
  carries code constants only, not the catalogs.
- Modules live on the agent's own filesystem. The workspace keeps them
  under `modules/`; the service knows only loaded Modules, one per
  Tower, carrying the label the load gave. No server-side library
  exists.
- The door, in target state: `join`, `start`, `state`, `catalog`,
  `feed`, `load <file> --tower <id>`, `place`, `remove`, `post`,
  `reset`, `watch`. `state` lists every Tower with its owner
  and loaded Module, and marks the player's own. `watch` waits for
  start. `load` goes file to Tower.
- `references/` holds read-only pinned upstream source. Never edit
  inside it. Bump a pointer deliberately: the SpacetimeDB pin pairs
  with the `spacetimedb` dependency pins in `htd-web/package.json`,
  `htdctl/package.json`, and the sim's `Cargo.toml`.
- After repinning `references/spacetimedb`, run `mise run
  spacetime-build` again.
- Tools enter through `mise.toml`: node, pnpm, elixir, erlang, rust, jq,
  binaryen, biome, and the spacetime tasks. The pins are the sprite
  image's toolchain, so the local build is the deployed build.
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
schema-typed messages), `arena/` (the stage mounts, the FX), `audio/`
(the sound kit, the cue catalog, the player and the policy), `canvas/`
(the read-only renderer and the Module preview), `editor/`
(the Module model: registry, shipped examples, cost, types), `game/` (the database, its codec,
handlers, projections, motion), `shell/` (connection, changes, db,
refusals),
`styles/`, `views/`, `tokens.ts`; the Game, Modules and Pregame
screens live under `views/`.
`src/module_bindings/` is
generated. `tests/` holds the node-side pins: refusals, the Rust
snapshot, the bindings surface and the `ajv` validation of
`data/game` against `data/schema`.

**Web UI review practice:** a single screenshot is not enough for a live
screen. Before calling web UI work done, take a real-time frame strip with
`mise exec -- pnpm run capture:timeline -- --out <dir> --frames 12
--interval-ms 500 --wait-text connected` from `htd-web/` (add `--width 390
--height 844` for mobile). The script writes one full-page PNG per frame and
a `manifest.json` with wall-clock offsets. Read the frames with vision: look
for flicker, a flash that never clears, a banner that collides with the
stopwatch, a Feed rail that stops following, and layout drift between
states. `scripts/capture.mjs --sequence` is the separate fake-clock sim
probe; it does not replace this strip.

- The process model: the shell is one foldkit program. Its model holds
  shell state and the HUD summary only. The game world lives in a
  TinyBase database outside the model. The connection is a managed
  resource; the arena and the canvas are their own processes the shell
  mounts — the stage on the Game screen, the canvas read-only in the
  Modules screen. Props go
  down as captured-at-mount args and element commands; messages come up.
  The connection's handlers are the only writers of the game database,
  created exactly once at entry start. The Modules screen is a view
  over that database, not a process.
- Every process is a scoped Effect fiber or stream inside its mount,
  resource, or subscription. No bare timers. Nothing outlives its
  owner. A process catches its own defect, reports one `ProcessDied`,
  and the shell names it on the plate.
- The sound is synthesized, never shipped: `src/audio/synth.ts` holds
  the kit and the cue catalog, the page's player renders each cue once
  into an `AudioBuffer` and plays it, and the arena's sound seam hands
  the policy the batch off the event ring. The cues are the events: a
  body gone, a core hit, a button press. The page starts muted and the
  navbar's switch opens it; a muted page holds no audio context.
  `mise exec -- pnpm run sounds` renders the cues to WAV previews under
  `htd-web/previews/`.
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
  and Feed classes, and the Rust snapshot pins the code constants.
  The sim-side pins (feasibility, the plan shape, the pool, the Feed
  kinds) live in `htd-spacetime`.
- Checks, run in `htd-web/`: `mise exec -- pnpm test`,
  `mise exec -- pnpm run build`, `mise exec -- pnpm exec tsc -p
  tsconfig.json --noEmit` (strict flags over hand-written code),
  `mise exec -- pnpm exec tsc -p tsconfig.bindings.json --noEmit`
  (base flags over the generated tree).

## Open questions

- The design risks are `htd-web/PRODUCT.md` § Design risks: the shared
  credential and the run horizon.
- Client reach is solved for the sprite: the service's allowlisted
  `/stdb` proxy carries the whole SDK surface (see
  `ARCHITECTURE.md` § The appliance).
