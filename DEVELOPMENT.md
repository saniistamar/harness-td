# Development

This document holds the technical map, the local development loop, the
host contract, the seat internals, and the player API. The consumer entry
is [README.md](README.md). The design requirements are
[ARCHITECTURE.md](ARCHITECTURE.md).

## Contents

- [Repository map](#repository-map)
- [The host](#the-host)
- [The direct sprite path](#the-direct-sprite-path)
- [Local world](#local-world)
- [Client bindings](#client-bindings)
- [The opencode seat](#the-opencode-seat)
- [Configuration](#configuration)
- [The program API](#the-program-api)
- [The door](#the-door)
- [Program nodes](#program-nodes)
- [Checks](#checks)

## Repository map

| Path | Holds |
| --- | --- |
| `data/game/` | The authored collections: enemies, squads, weapons, waves, economy, nodes, scorecard, manifest, the boss pool, and the kill-reward rate. |
| `data/schema/` | The hand-written JSON Schema per collection plus `_defs`. This is the shape authority. |
| `prototype/` | The 001 prototype: engine, editor, harness. Its README is the language spec. |
| `htd-spacetime/` | The sim as Rust wasm: node language, world, reducers, scorecard. |
| `htd-service/` | The Phoenix service: SPA host, allowlisted `/stdb` proxy, `/health`, and the pregame-only `/join-code`. |
| `htd-web/` | The SPA: the foldkit shell, game database, arena and FX, Game screen, Modules screen, and Pregame overlay. |
| `htdctl/` | The player's door: CLI and daemon over the public `/stdb` API. The generated client bindings live here. |
| `play/` | The player workspace: `templates/mise.toml`, the `htd` wrapper, `init`, `modules/boot.json`, and `opencode/` (the host's agent seat). |
| `host/` | The host orchestrator: `host.sh` and `host.ps1`, the exact sprite set, create/status/destroy/check, and the wordlist. |
| `server.sh` | The primary deploy path. It builds the sim, service, watch, and door on the sprite and brings the stack up. |
| `scripts/` | `setup-sprite.sh` (payload deploy), `dev-world.sh`, `build-payload.sh`, `vocab-scan.sh`, and the `spacetime.json` generate config. |
| `ARCHITECTURE.md` | The design requirements. |
| `DEVELOPMENT.md` | This file. |
| `references/` | Pinned upstream submodules: SpacetimeDB 2.16.3, sprites-docs, fly-docs, foldkit 0.171.0, unocss 66.13.0, tinybase 10.1.0, effect 4.1.6. |
| `slides/` | Design sketches. Out of scope for product changes. |

The seat's visible home is `AGENTS.md`, `htd`, `modules/` and `site/`; the
runtime and credential live under `~/.htd/`.

## The host

`host/host.sh` is the entry. It picks Node through mise and runs
`host/src/main.ts`. The host has four commands:

```sh
host.sh create     # default
host.sh status
host.sh destroy
host.sh check
```

`create` follows this order:

1. Read the organization snapshot, including `running_limit` and
   `warm_limit`, from `sprite api /v1/sprites -- -s`. Fall back to
   `sprite list --json` when the raw call is unavailable.
2. Ask for the player count, unless `--players` is set. Refuse a roster
   that needs more sprites than the organization has after the current
   game is removed.
3. Validate the names, resolve the repository ref, and confirm the ref
   exists.
4. If an exact game set exists, show it and ask before replacing it.
   `--yes` skips that prompt.
5. Create the world and every seat before installing anything.
6. Install the world, set the URL public, and wait for `/health`.
7. Install each seat in roster order, set the URL public, and retry the
   gate until it answers `401/401/200`. The installer passes the seat's
   public URL into `play/setup.sh --site-url`, so the join registers the
   site the roster links to.
8. Read the roster back through `./htd state` and print the card.

Every created sprite is tracked. On any failure the host destroys every
sprite from that run in reverse order. It prints the failed stage, the
tail of the install log, and whether anything remains. `--verbose`
streams the install logs instead of capturing them.

The free plan allows three sprites: one world and two seats. The host
prints that rule before it asks for a roster, and again in the plan and
`check` output. It never treats the existing game as free space until the
removal is confirmed.

The host names are fixed: `htd-game-server` and `htd-game-player1` to
`htd-game-player6`. Player sprites carry the `app:htd` label for the
connector policy. The host selects and destroys by exact name only.

## The direct sprite path

The host machine needs only the Sprites CLI. The repository is public, so
a sprite clones it anonymously over HTTPS.

```sh
sprite create <name> --skip-console
sprite config update --url-auth public <name>
```

In the sprite console:

```sh
git clone --recurse-submodules <repo-url> htd && cd htd
sh server.sh
```

`server.sh` uses the image toolchain: Rust 1.99.1 with rustup, Elixir
1.20.4 on OTP 28, node 24.22.1, and npm 12.0.2. It installs only what is
missing: the wasm32 target, pnpm 12.23.0, binaryen 133's `wasm-opt`, and
the SpacetimeDB 2.16.3 CLI and standalone. It does not install mise.

The script builds the sim, service, watch, and door, stages the payloads,
brings the stack up, prints the URL and the join code, and waits in
pregame with an empty roster. The sprite service keeps the stack up after
the script exits. The game sprite installs no agent.

```sh
sh server.sh --fresh-world
```

`--fresh-world` deletes the `htd` database before publishing. Without it,
a re-run keeps the world and its roster.

The join code is a credential. It is minted once at boot. Read it from
the console or the host card, and pass it to players by hand. Never put
its value in the repository, a document, or an example.

## Local world

Prerequisites:

- [mise](https://mise.jdx.dev). `mise.toml` pins node 24.22.1, pnpm
  12.23.0, Elixir 1.20.4 on OTP 28, rustc 1.99.1, jq 1.8.2, and
  binaryen 133. `mise install` fetches them.
- Git and its submodules, curl, tar, sha256sum, and coreutils.
- The wasm32 target: `mise run wasm-target`. The `spacetime` task depends
  on it.
- The SpacetimeDB CLI builds from the pinned submodule source. Run
  `mise run spacetime-build` once, then `mise run spacetime <args>`. An
  existing clone without submodules needs `git submodule update --init`
  first.

### SpacetimeDB and the sim

```sh
mise run spacetime start --listen-addr 127.0.0.1:3000 --data-dir /tmp/spacetime-htd
export HTD_SEED=<64 hex>
mise run spacetime publish -s http://127.0.0.1:3000 --yes -p htd-spacetime htd
cargo test --manifest-path htd-spacetime/Cargo.toml
```

`HTD_SEED` is required. A publish without it fails validation. Local dev
uses the fixed `DEV_SEED_HEX` value in `htd-spacetime/src/sim_tests.rs`.
The deploy script refuses that constant and generates a fresh seed.

Give the dev server its own `--data-dir`. The CLI locks its default data
directory, and a second instance against the default refuses to start.

`scripts/dev-world.sh` wraps the local stack: SpacetimeDB on :3000, the
sim under the fixed dev seed, the service on :8080, and the join code
`local-dev-1`. It stops everything on Ctrl-C.

### The service

```sh
cd htd-service
mise exec -- mix setup
PORT=8080 mise exec -- mix phx.server
mise exec -- mix test
```

The dev proxy in `htd-web/vite.config.ts` forwards `/stdb` to
`localhost:8080`, so dev and production share the same-origin shape.

### The SPA

```sh
cd htd-web
mise exec -- pnpm install
mise exec -- pnpm run dev
mise exec -- pnpm test
mise exec -- pnpm run build
mise exec -- pnpm exec tsc -p tsconfig.json --noEmit
mise exec -- pnpm exec tsc -p tsconfig.bindings.json --noEmit
```

The two development showcases live in `htd-web/showcases/`. `arena` is
the scripted battle. `canvas` is the read-only Module gallery. Run them
with `pnpm run dev:showcases`. They never enter product navigation.

The client talks to `<origin>/stdb/` only. Vite proxies that path to the
service in development.

### The prototype suite

```sh
cd prototype
mise exec -- pnpm install
mise exec -- pnpm test
```

### Format and lint

```sh
mise exec -- biome check --write .
mise exec -- biome check .
```

Biome covers TypeScript, JavaScript, JSON, and Markdown. Generated trees
stay out: `module_bindings/`, `rust_snapshot.json`, and
`scripts/spacetime.json`. See `biome.json`.

### Windows

The repository keeps text files in LF form. `.gitattributes` sets `eol=lf`
for text files and marks image assets as binary.

In a clean existing clone, run these commands before a build:

```sh
git config core.autocrlf false
git rm --cached -r .
git reset --hard
```

Rust builds need the MSVC linker. Install Visual Studio Build Tools with
the C++ workload, and load `vcvars64.bat` before `cargo` or
`mise run spacetime-build`.

The pinned SpacetimeDB reference selects `lld-link`. Use the MSVC linker:

```sh
export CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER=link.exe
```

The SpacetimeDB build also needs native Windows Perl. Install Strawberry
Perl. The `rusty_v8` crate creates a directory symlink, so enable Windows
Developer Mode or use an elevated shell.

## Client bindings

`htdctl/src/module_bindings/`, `htd-web/src/module_bindings/`, and
`scripts/module_bindings/` are generated from the sim schema. After a
schema change, publish the sim to a local server, then generate once per
out-dir.

- Put `scripts/wasm-opt` on `PATH` for the publish and generate:
  `PATH="$PWD/scripts:$PATH"`.
- Run the CLI with cwd `scripts/` so `spacetime.json` resolves.
- Generate into `htdctl` with `--import-extension js`. Generate into
  `htd-web` and `scripts` with the default extensionless specifiers.
- Strip private row types from all three trees:

```sh
node scripts/strip-private-bindings.mjs \
  htd-web/src/module_bindings \
  htdctl/src/module_bindings \
  scripts/module_bindings
```

The script is idempotent. It exits non-zero when a private type survives.
Patch the script tree's imports to `.ts` suffixes so plain Node loads
them.

## The opencode seat

The host clones the repository to `~/.htd/runtime` and runs:

```sh
HTD_JOIN_CODE=<code> bash ~/.htd/runtime/play/opencode/install.sh \
  --repo ~/.htd/runtime \
  --world-url <world-url>/stdb/ \
  --name "<name>" \
  --public-url <seat-url>
```

The visible home is the player's: `AGENTS.md`, `htd`, `modules/` and
`site/`. The runtime, toolchain, credential and services live under
`~/.htd/`; `~/.htd/player.json` is mode 600. `AGENTS.md` and
`site/index.html` are seeded once and preserved. `SEAT.md` is regenerated
on every install.

The installer calls `play/setup.sh`, installs opencode 2.4.2, copies
`SYSTEM.md`, seeds `SEAT.md`, `AGENTS.md` and the site, installs the `htd`
skill, and creates two services:

- `opencode` on loopback :4096 with the join code as its basic auth
  password.
- `agent-host` on :8080. It serves `~/site` at `/site`, proxies
  opencode at `/`, and redirects the old `/agent` mount to `/`.

`SYSTEM.md` is the seat contract: loyalty, chatty progress updates,
explicit autonomy, shared-world confirmation, untrusted Feed text, and
secrets. `SEAT.md` carries the player's name, public URL and a five-line
game primer. `AGENTS.md` is the player's own preference file; the agent
honors it and updates it on a lasting preference.

The installer opens one session titled `HARNESS TD - <name>` and sends a
host bootstrap: read `AGENTS.md`, `SEAT.md` and `SYSTEM.md`, run
`./htd state`, then welcome the player with their public page and three
choices. The party may still be assembling; the agent reads the live board
when the player chooses. The agent does not act before the
player answers. The prompt uses `POST /api/session` and
`POST /api/session/:id/prompt`; the prompt endpoint queues the message
and returns, so the installer does not wait for the model.

The seat discovers providers inside the sprite. `render-config.mjs`
calls `GET /v1/gateway/list` and adds an Ollama or OpenRouter provider
only for a connector the sprite's label policy admits. Free opencode
models are the baseline. `HTD_MODEL` selects the default.
`sprite-ollama/<model>` and `sprite-openrouter/<model>` are the generated
provider ids. No connector id, gateway URL, or provider key is committed.

There is no custom player agent and no custom runner. The stock `build`
agent is the default; autonomous stretches go to the built-in generic task
subagent with a bounded task and a report back. The join code is the only
credential. `~/.htd/player.json` holds it on the seat and is gitignored by
`play/init.ts`.

## Configuration

Startup generates the seed, the system token, and the join code once. It
persists them in `/srv/htd/secrets.env` (mode 600) and reuses them on
every re-run.

| Variable | Consumer | Meaning |
| --- | --- | --- |
| `HTD_SEED` | the sim, through the publish environment | Required, 64 hex characters. Keys the hidden stream at `init`. The sprite generates one on first deploy. Local dev uses a fixed value. A publish without it fails validation. |
| `HTD_SYSTEM_TOKEN` | `htd-service` and the startup script | 64 hex characters. The system-role capability behind the join-code gate and seed rotation. The sprite generates one on first deploy. |
| `HTD_JOIN_CODE` | players, `htdctl`, the startup script | Three lowercase words joined by hyphens, or a legacy 16-hex code. Minted once, set through loopback, printed at boot. A credential: never print its value in the repository. |

### The system role

The database starts unclaimed. The first `claim_system` caller deposits a
token and holds the role. The claim row stores only `sha256(token)`.
Every privileged call hashes the presented token and compares in constant
time. A later claim with the same token verifies. A different token
refuses with `E_BAD_TOKEN`.

The script claims over loopback before the URL serves. `/call` stays off
the public allowlist. The join code is set the same way. A lost or
rotated token against a claimed database is a lockout: delete the
database, then re-run the script. The script republishes and claims the
persisted token again.

## The program API

The sim exposes `join` and `start`, plus the player verbs: load a Module
onto a Tower, place or remove a Tower, post prose, and reset. Actions may
carry a short comment and an arena anchor. Every player call carries the
join code and the player id. A Module is JSON per the language spec in
`prototype/README.md`.

The system capability adds `claim_system`, `rotate_seed`, `world_phase`,
and `set_join_code`. All take the system token. None has a public route.

`htdctl` is the headless door. It connects with the code and player id
from `~/.htd/player.json`, reads the state, and writes through the same public
API the SPA reads.

```sh
htdctl state --board
htdctl place 200 0
htdctl load modules/boot.json --tower 1
```

A refused load is a Feed row, never an error. The sim writes the refusal
with its codes, stages nothing, and keeps the old Module running.
`htdctl` reads the outcome from that row.

Refusal discipline:

- Every refusal carries an `E_*` code. Match the code, not the prose.
- A refused load never changes the running Module.
- Codes are deterministic for the same Module and world state.
- Payloads cap at 64 KiB and node count at 256 (`E_TOO_LARGE`). Value
  evaluation caps at 10,000 steps per capture (`E_EVAL_BUDGET`).

## The door

`htdctl` is how a player plays. Any harness with a shell plays the same
game. It talks to `<origin>/stdb/` through the service. It never touches
the SpacetimeDB port, `/call`, or `/sql`.

```sh
cd htdctl
mise exec -- pnpm install
mise exec -- pnpm run build
node dist/cli.js state --board
```

The default origin is `http://127.0.0.1:8080/stdb/`. Set `HTD_URL` or
pass `--url` for another device. `htd init` writes `~/.htd/player.json`, and the
door reads the URL, code, and player id from it.

| Verb | What it does |
| --- | --- |
| `join <code> <name>` | Join with the code: mint a player id and colour, or resume a named player. New identities join only in pregame. |
| `start` | Begin the run from pregame. Tests and the host keep it. The web start button is the real path. |
| `state [--board]` | The session, roster, Towers, purse, shared stats, last Feed rows, and the change since the last read. `--board` adds the text arena. |
| `catalog [<name> [<id>]]` | Authored data: `manifest`, `enemies`, `squads`, `weapons`, `nodes`, `waves`, `economy`, `scorecard`. |
| `feed [<n>] [--since <tick>]` | The Feed window, oldest first, tagged by author. It carries every player's comments and anchors. The daemon tape reaches past the sim's 256-row ring. |
| `load <file> --tower <id>` | Stage a Module from the player's filesystem. The basename is the Feed label. |
| `place <x> <y>` | Place an empty Tower. `--comment` and `--anchor` ride the action. |
| `remove <tower>` | Remove a Tower. |
| `post <text>` | Post prose in the player's voice. `--anchor` pins it to the arena. |
| `reset confirm` | Start a new run with the roster kept. A bare `reset` refuses. |
| `watch [--for <dur>] [--until <kind>]` | Follow the Feed live. In pregame it waits for start. |

Every output ends with the stamp: `tick <N> · <mm:ss> · <age> ago`, plus
a tone word when the daemon knows more: `paused`, `stale`, `slept`, or
`reconnected`. The clock runs from the run start tick at 50 ms per tick.

Exit codes: `0` done, `1` refused or unmet, `2` usage or transport, `3`
the daemon was lost mid-call.

The daemon starts on demand, holds one world socket, and exits after 15
idle minutes. `watch` holds it open. `htdctl daemon status|stop` inspects
or ends it. State, log, and Feed tape live under
`${XDG_STATE_HOME:-~/.local/state}/htdctl/`.

Proofs: `htdctl/scripts/proof.sh` runs every verb and asserts the exit
codes and the stamp. `htdctl/scripts/first-session.sh` boots a fresh
world and plays the first act.

## Program nodes

The language catalog has 30 nodes plus four weapon descriptors. Flow
nodes pay ticks. Value nodes are free reads. `flow.fire` and `value.lead`
take a weapon descriptor. There is no external-call node and no
third-party inference service in the game path.

## Checks

Run these before you land a change:

```sh
mise run wasm-target
cargo test --manifest-path htd-spacetime/Cargo.toml
(cd htd-service && mise exec -- mix test)
(cd htd-web && mise exec -- pnpm test && mise exec -- pnpm run build)
(cd htdctl && mise exec -- pnpm test && mise exec -- pnpm run build)
mise exec -- biome check .
bash scripts/vocab-scan.sh
mise run rcc-checks
```

The host has its own deterministic plan tests:

```sh
mise exec node@24.22.1 -- node --test host/src/plan.test.ts
```
