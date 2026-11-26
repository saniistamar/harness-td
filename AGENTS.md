# AGENTS.md — harness-td

Harness TD is the fly.io hacksgiving entry: an agentic incremental
tower defense game. The event brief: https://fly.io/hacksgiving/.

## What this is

- The game is The Perfect Tower with the tower as a program.
- The player writes each defense module as a visual node program
  (flow nodes + value nodes, JSON). The server validates it, the
  module interprets it every tick, and a valid push hot-swaps it
  mid-wave. The Lua plan is retired (workshop journal `harness-td/001`).
- The play loop: one fly.io sprite boots the whole game from one
  setup script (the appliance). A SpacetimeDB module holds the world,
  a Phoenix frontman serves the SPA and proxies the database API, and
  agents write programs through the public API
  (`scripts/push-program.mjs` is the headless proof).

## The hard barrier

- The game's running code never sits on the player's machine.
  - The authoritative game runs on a heavily modified Raspberry Pi.
  - A SpacetimeDB instance on the Pi carries the game logic.
- The sprite is the player's to change freely.
  - The barrier is the design point: sprite freedom cannot corrupt
    the game.

## Map

| Path             | Holds                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------- |
| `prototype/`     | The 001 prototype: engine, editor, harness. Its README is the language spec.            |
| `htd-spacetime/` | The game module (Rust): node language, world sim, reducers, scorecard.                  |
| `htd-server/`    | The frontman (Phoenix): SPA host, allowlisted `/stdb` proxy, `/health`.                 |
| `htd-web/`       | The SPA: renderer, node editor, program library, SDK client.                            |
| `scripts/`       | `push-program.mjs` (headless API proof) and `setup-sprite.sh` (deploy). A pnpm package. |
| `docs/`          | `architecture.md`, the design record.                                                   |
| `references/`    | Pinned upstream submodules: SpacetimeDB `v2.16.3`, pi `v1.6.1`, sprites-docs, fly-docs. |
| `README.md`      | How to run, develop, and deploy. The mechanical authority.                              |

## Orientation

- Authority order: `README.md` for runs and checks, `docs/architecture.md`
  for design, `prototype/README.md` for the 001 language spec, this
  file for intent and map.
- The decision trail lives in the workshop repo under
  `journals/harness-td/`. This clone carries no journal layer. Read it
  before changing design.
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

## Open questions

- The Pi image: what "heavily modified" means.
- Client reach is solved for the sprite: the frontman's allowlisted
  `/stdb` proxy carries the whole SDK surface (workshop journal
  `harness-td/002`, ruling R10).
