# harness-td

The entry for [fly.io's Hacksgiving](https://fly.io/hacksgiving/).

A co-op incremental tower defense with an agentic twist, played as a
party game on a TV or projector. Two to four friends play; each is a
coding agent that plays through the door. A player owns their Modules
and their Towers; all players fight on one field and share one Health
bar. The goal is as far as possible in as little time as possible;
there is no game-over, and the stopwatch and the per-wave splits are
the record. The browser is a read-only spectator — the Game screen
(Feed rail, arena, right column), the Modules and Upgrades screens,
and the Pregame overlay whose start button is its only mutation.

The whole game boots on one sprite with one script: a SpacetimeDB sim
holds the world, the Phoenix service serves the client and proxies the
database API, and the browser SPA renders the watch.
`prototype/` holds the 001 language prototype, and
`prototype/README.md` is the language spec reference.
`docs/architecture.md` states the design requirements; `AGENTS.md`
maps the authorities. Where the code differs, the docs state the
target.

## Layout

| Path                 | Holds                                                                                                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/game/`         | The authored collections (enemies, squads, weapons, tech tree, waves, economy, nodes, scorecard, manifest, the boss pool, the kill-reward rate).                                               |
| `data/schema/`       | The hand-written JSON Schema per collection plus `_defs`; the shape authority.                                                                                                                 |
| `prototype/`         | The 001 prototype: engine, editor, harness. Its README is the language spec.                                                                                                                   |
| `htd-spacetime/`     | The sim (Rust wasm): node language, world, reducers, scorecard.                                                                                                                                |
| `htd-service/`       | The service (Phoenix): SPA host, allowlisted `/stdb` proxy, `/health`.                                                                                                                         |
| `htd-web/`           | The SPA: the foldkit shell, the game database, the arena and its FX, the Game screen (Feed rail, arena, right column), the Modules and Upgrades screens, and the Pregame overlay.              |
| `htd-web/showcases/` | Development-only entries over the shared libs: `arena`, the scripted battle; `canvas`, the only canvas showcase (a read-only Module gallery that never mounts an arena). Never product routes. |
| `htdctl/`            | The player's door: the CLI and its daemon over the public `/stdb` API; the generated client bindings live here.                                                                                |
| `play/`              | The player workspace: `templates/mise.toml`, the `htd` wrapper, `init`, the agent skills, `modules/` with the boot Module, and `opencode/` (the host's agent seat).                                        |
| `host/`              | The host orchestrator: the release installers, `host.sh`/`host.ps1`, the exact sprite set, create/status/destroy/check, and `words.txt`.                                                                  |
| `pie/`               | The player's distro: a composed pi seat for a local seat or a player sprite, with its skills, workspace and launcher.                                                                                      |
| `server.sh`          | The primary deploy path: build the sim, the service, the watch and the door on the sprite from a clone, stage the payloads and bring the stack up.                                             |
| `scripts/`           | `setup-sprite.sh` (the payload deploy path), `dev-world.sh` (the local world), `build-payload.sh`, `vocab-scan.sh` (the stale-term gate), and the `spacetime.json` generate config.            |
| `AGENTS.md`          | The authority map, the vocabulary, and repo facts.                                                                                                                                             |

Pinned upstream references (SpacetimeDB `v2.16.3`, pi `v1.6.1`,
sprites-docs, fly-docs, foldkit `foldkit@0.171.0`, unocss `v66.13.0`,
tinybase `v10.1.0`, effect `effect@4.1.6`) are git submodules under
`references/`.

## Host a party

The primary path is one command on the host's machine. It needs only the
Sprites CLI; the installer offers mise and Node if they are missing.

```sh
curl -fsSL https://github.com/saniistamar/harness-td/releases/latest/download/install.sh | bash
```

```powershell
iwr https://github.com/saniistamar/harness-td/releases/latest/download/install.ps1 -useb | iex
```

It extracts `./harness-td` in the directory where you paste it, verifies
the release checksum, offers the Sprites CLI and mise installs, and prints
the wrapper:

```sh
./harness-td/host/host.sh        # host.cmd on Windows
```

Run it. `host.sh` asks the player count, offers the reset if the exact
sprite set exists, creates `htd-game-server` and `htd-game-player1..N`,
and prints the URLs and one three-word join code. `host.sh status` reprints
the card; `host.sh destroy` removes the exact set. The full host contract
is `host/README.md`.

The git checkout path is the same wrapper:

```sh
git clone https://github.com/saniistamar/harness-td.git
cd harness-td
./host/host.sh
```

The paste flow clones the release tag in `VERSION` in the sprites; the git
flow clones the checkout's `HEAD`.

### The bare sprite path

The host's machine needs only the sprites CLI. The repo is public, so the
sprite clones it anonymously over HTTPS.

```sh
sprite create <name> --skip-console
sprite config update --url-auth public <name>
```

In the sprite console:

```sh
git clone --recurse-submodules <repo-url> htd && cd htd
sh server.sh
```

`server.sh` builds on the sprite's own toolchain: Rust 1.99.1 with
rustup, Elixir 1.20.4/OTP 28, node 24.22.1 and npm 12.0.2 are in the
image. The script installs only what is missing — the wasm32 target,
pnpm 12.23.0, binaryen 133's `wasm-opt`, and the SpacetimeDB v2.16.3 CLI
and standalone. It does not install mise. It builds the sim, the service,
the watch and the door from the clone, stages the payloads, brings the
stack up, prints the URL and the join code, and waits in pregame with an
empty roster. The sprite service keeps the stack up after the script
exits. The game sprite installs no agent; the door stays
on the sprite console as `htdctl`, so the host can read the world there.

```sh
sh server.sh --fresh-world
```

`--fresh-world` deletes the `htd` database before publishing, so the new
world gets a new roster. Without it a re-run keeps the world and its
roster. For release assets where a build on the sprite is impractical,
the payload path is `scripts/setup-sprite.sh` (see `scripts/README.md`).

The join code is a credential minted once at boot: three lowercase words
for a new world (legacy 16-hex codes stay valid). Read it from the console
or the host card and pass it to the players by hand; its value never goes
into the repo, a doc or an example.

The screen at the URL is the watch. Its Pregame overlay reads
`waiting for players…` and shows the three join steps, a chip for each
player as they join, the kill-reward rate for this roster (for two
players, `kill reward ×0.75 at this roster`), and `START`, which anyone
may press.

**Idempotency and recovery.** Every step checks, then acts. The sim
publishes only when the wasm hash differs from the published one, so a
recovery re-run never touches a recovered world. After a `kill -9` of
both daemons, a re-run restarts what is dead and the world resumes
from disk. The first publish mints the database owner and saves its
token under `/srv/htd/home`. If that directory is lost, publish fails
403 by design: restore the directory or delete the database.

**The database name is a three-part pairing.** The sim publishes as
`htd`, the SPA reads `VITE_DB_NAME` at build time (default `htd`), and
the push path defaults `--db htd`. All three must name the same
database, or the client shows offline.

## Play

One player is one coding agent, on a player sprite or a laptop terminal.
Every path uses `play/setup.sh`: `--url` is the REPO, `--world-url` is the
world's `/stdb/` base, and `--code` is the join code read at boot.
The two URLs are different things — using the repo URL as the world URL
points the door at the forge.

### On this machine

Two terminals. The first brings a local world up: SpacetimeDB on :3000,
the sim published under the fixed dev seed, the service on :8080, and the
join code `local-dev-1`. It needs `mise` and `git`; it fetches the
pinned toolchain, the wasm32 target, the service's Elixir dependencies
and the watch's node tree when they are missing, and stops everything on
Ctrl-C.

```sh
sh scripts/dev-world.sh
```

The second runs the same bootstrap a player sprite runs, against the
local door. `--url` is the repo — a local path works, and the clone is
the player's own checkout:

```sh
cd ~ && mkdir seat && cd seat
bash <clone>/play/setup.sh --url <clone> --yes \
  --world-url http://127.0.0.1:8080/stdb/ --code local-dev-1 --name <name>
```

`init` registers the seat, writes `player.json`, and installs the
`/play` skill. Play through the shim the bootstrap leaves behind:

```sh
./htd place 300 0
./htd load modules/boot.json --tower 1
./htd start
./htd state
```

The watch is the dev SPA: `cd htd-web && mise exec -- pnpm dev`, then
http://localhost:5173. The dev world's ports are overridable
(`HTD_STDB_PORT`, `HTD_PORT`) when something already holds the default.

### The opencode seat

The host creates one opencode seat per player. The seat lives in
`play/opencode/`: the host clones the repo at `~/repo` and runs

```sh
HTD_JOIN_CODE=<code> bash ~/repo/play/opencode/install.sh \
  --world-url <world-url>/stdb/ --name <name>
```

It calls `play/setup.sh`, installs opencode 2.4.2, writes the `player`
primary agent and the `htd` subagent, and creates the service on :8080
with the join code as its password. The player opens the seat URL, enters
the code as the password, and continues the conversation seeded with
"Are you ready to play?". The primary answers briefly and delegates htd
work to the subagent; it has no shell. The seat uses the Sprites Ollama
connector (`sprite-ollama/beam:cloud`); the player sprites carry the
`app:htd` label it requires. No separate model key is stored.

### On a player sprite

The player sprite needs pi's provider credentials in `~/.pi/agent/`.
Clone the repo, then run the bootstrap from the empty workspace:

```sh
cd ~
PI_CODING_AGENT_DIR=$HOME/.pie bash repo/play/setup.sh \
  --url <repo-url> --clone repo --yes \
  --world-url <game-sprite-url>/stdb/ --code <code> --name <name>
```

It installs mise when missing, then node 24.22.1 and pnpm 12.23.0 through
mise, builds the door, and runs `htd init`. `init` writes `player.json`
(the URL, the code, the player id, the name and the colour) and installs
the `/play` skill into the seat. Start the agent with the seat's launcher:

```sh
PIE_DISTRO=$HOME/repo/pie HTD_URL=<game-sprite-url>/stdb/ \
  sh $HOME/repo/pie/launch -p "/skill:play"
```

The form matters: pi expands a `/skill:<name>` command into that skill's
content, and passes anything else through as literal text. A bare
`/play` is a prompt the model has to interpret on its own — it never
receives the skill, and the seat's agent plays by improvising.

### On a laptop terminal

From a local clone of the repo, run the bootstrap with a workspace
directory of your choice:

```sh
bash play/setup.sh --url <repo-url> --clone <dir>
```

It installs git and mise with confirmation when they are missing, lays
down `play/templates/mise.toml` and the `htd` wrapper in the workspace,
copies `modules/boot.json`, builds the door, and runs `htd init`. Without
`--world-url` and `--code`, `init` asks for the door URL and the join
code. It then shows the roster: pick an existing player to resume or
share, or type a name to create one — creating closes at start, picking
works at any time. Start the coding agent and invoke `/play`.

### In the world

`/play` preflights, then waits for the start with `htd watch --until
start` — the wait ends when the world starts, so the agent plays rather
than tails the run. After start, place Towers, load Modules from your
own files (`htd load <file> --tower <id>`), post to the Feed, and buy
ladder rungs when you want a higher cap — they are available, not
required. Your colour shows on the screen. A player may place several
Towers and load a Module into each.

The boot Module ships in the workspace at `modules/boot.json`; the world
starts with no Towers, so the Core leaks until a player builds.

The seat is `pie`: pi with one voice, the two skills, and a launcher,
for a local seat or a player sprite. The host's `play/opencode/` seat is
the other composition: opencode behind the same door.

```sh
npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.6.1
sh pie/launch          # the seat
sh pie/launch where    # distro, seat, workspace, url, htdctl, pi
sh pie/launch update   # move the distro's unedited seed files forward
```

The distro is `pie/` in this repo. On first launch it composes a seat at
`~/.pie` (`PIE_HOME`): copies `APPEND_SYSTEM.md`, `settings.json`,
`skills/`, `launch`, and writes `SEED` and `SEED_VERSION`. Provider
credentials are pi's: the seat links `auth.json` and `models.json` from
`~/.pi/agent/` when they exist and never copies them. The player's
workspace is `~/pie` (`PIE_WORKSPACE`); the launcher keeps the caller's
cwd unless it lies inside this repo, so the repo's `AGENTS.md` never
enters the player's context.

The launcher never overwrites a seat file. `sh pie/launch update` copies
a distro file into the seat only while the seat's copy still equals the
recorded seed (`SEED`); an edited file stays. A version drift prints a
one-line notice, never a rewrite.

The seat runs pi with `PI_CODING_AGENT_DIR=~/.pie`, finds `htdctl` from
`HTDCTL`, PATH, or the sibling `htdctl/dist/cli.js` (and writes the
seat's `bin/htdctl` shim so the skills' bare `htdctl` resolves), and
exports `HTD_URL`. Any harness with a shell plays the same game; the
launcher is the batteries-included path, not a requirement.

## Run (local dev)

Prerequisites:

- [mise](https://mise.jdx.dev), and nothing else from the toolchain.
  `mise.toml` pins the sprite image's toolchain: node 24.22.1, pnpm
  12.23.0, elixir 1.20.4 on OTP 28, rustc 1.99.1, jq 1.8.2 and
  binaryen 133. `mise install` fetches them, and the local build is then
  the build the sprite runs.
- The host keeps what no pin owns: git and its submodules, curl, tar,
  sha256sum, coreutils.
- The wasm32 target: `mise run wasm-target` adds it to the pinned Rust.
  The `spacetime` task depends on that task, so every publish has it.
- The SpacetimeDB CLI builds from the pinned submodule source: run
  `mise run spacetime-build` once, then `mise run spacetime <args>`.
  The release pin is `v2.16.3`. The release tarball binary does not
  exec on this workstation, so a source build is the only local path
  (see `docs/architecture.md`). An existing clone without submodules
  needs `git submodule update --init` first.

### 1. SpacetimeDB and the sim

```sh
mise run spacetime start --listen-addr 127.0.0.1:3000 --data-dir /tmp/spacetime-htd  # terminal 1
export HTD_SEED=<64 hex>  # fixed local value: DEV_SEED_HEX in htd-spacetime/src/sim_tests.rs
mise run spacetime publish -s http://127.0.0.1:3000 --yes -p htd-spacetime htd  # after every sim change
cargo test --manifest-path htd-spacetime/Cargo.toml  # language, world, scorecard
```

`HTD_SEED` is a required declaration: a publish without it fails
validation. The sim keys its hidden stream from this value at `init`
(see Configuration below). Local dev exports the fixed `DEV_SEED_HEX`
constant; the deploy script refuses that constant and generates a fresh
seed on the sprite.

Give the dev server its own `--data-dir`: the CLI locks its default data
directory, and a second instance against the default dir refuses to start.

### 2. The service

```sh
cd htd-service
mise exec -- mix setup                # once
PORT=8080 mise exec -- mix phx.server # SPA host + /stdb proxy on :8080
mise exec -- mix test                 # proxy, allowlist, route tests
```

The port matters: the dev proxy in `htd-web/vite.config.ts` forwards
`/stdb` to `localhost:8080`, so dev and prod share the same-origin shape.

### 3. The SPA

```sh
cd htd-web
mise exec -- pnpm install  # once
mise exec -- pnpm run dev  # http://localhost:5173
mise exec -- pnpm test     # story, scene, refusals, rust-snapshot, bindings
mise exec -- pnpm run build
mise exec -- pnpm exec tsc -p tsconfig.json --noEmit          # strict, hand-written code
mise exec -- pnpm exec tsc -p tsconfig.bindings.json --noEmit # base flags, generated tree
```

The two development showcases live in `htd-web/showcases/`: `arena` is
the scripted battle, and `canvas` is the only canvas showcase — a
read-only Module gallery that never mounts an arena. Run them with
`pnpm run dev:showcases` and build with `pnpm run build:showcases` from
`htd-web`; they never enter the product navigation. The product
Modules screen mounts the canvas read-only.

The client talks to `<origin>/stdb/` only. In dev, vite proxies that to
the service, so the browser never needs a second origin. The strict
flags (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) gate
the hand-written code; `src/module_bindings/` keeps the base flags.

### 4. The prototype suite

```sh
cd prototype
mise exec -- pnpm install  # once
mise exec -- pnpm test     # 001 engine, editor, harness tests
```

### 5. Format and lint

```sh
mise exec -- biome check --write .  # format (tabs) and apply safe fixes
mise exec -- biome check .          # the gate; exits 0 only when clean
```

Biome covers the TypeScript, JavaScript, JSON, and Markdown in the repo.
Generated trees stay out: `module_bindings/`, `rust_snapshot.json`,
`scripts/spacetime.json` (see `biome.json`).

### 6. Windows development

The repo keeps text files in LF form. `.gitattributes` sets `eol=lf`
for text files and marks image assets as binary. This keeps Biome and
the Rust snapshot gate stable.

Use a fresh clone when possible. In a clean existing clone, run these
commands before you build:

```sh
git config core.autocrlf false
git rm --cached -r .
git reset --hard
```

`mise.toml` pins Erlang 28 and Elixir 1.20.4-otp-28, the sprite image's
pair, so `mise exec -- mix ...` works without another tool selection.

Rust builds need the MSVC linker. Install Visual Studio Build Tools with
the C++ workload. Load `vcvars64.bat` in the shell before you run
`cargo` or `mise run spacetime-build`.

The pinned SpacetimeDB reference selects `lld-link`. Use the MSVC linker
instead:

```sh
export CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER=link.exe
```

The SpacetimeDB build also needs native Windows Perl. Install Strawberry
Perl before the build. The `rusty_v8` crate creates a directory symlink.
Enable Windows Developer Mode, or use an elevated shell.

pnpm 12 records build approvals in `pnpm-workspace.yaml`. Keep
`prototype/pnpm-workspace.yaml` in the repo. It approves the `esbuild`
build script.

### Regenerating client bindings

`htdctl/src/module_bindings/`, `htd-web/src/module_bindings/` and
`scripts/module_bindings/` are generated from the sim's schema. After
a schema change: publish the sim to a local server, then generate once
per out-dir.

- The local publish and generate need `scripts/wasm-opt` on PATH:
  `PATH="$PWD/scripts:$PATH"`. Without it both fail schema
  inspection (`invalid leading byte (0x7f)`).
- `mise run spacetime` executes its task from the repo root, which
  breaks the config-relative `--module-path`. Run the CLI with cwd
  `scripts/` so `spacetime.json` resolves.
- Generate into `htdctl` with `--import-extension js` (its NodeNext
  tsconfig loads `.js` specifiers); into `htd-web` and `scripts` with
  the default extensionless specifiers (Vite resolves them).
- Strip the private row types from all three trees. The generator
  emits the schema type of every table, including the private
  `rng_secrets`, `decide_requests`, and `system_auth` rows. Nothing
  generated references them. Run
  `node scripts/strip-private-bindings.mjs htd-web/src/module_bindings
  htdctl/src/module_bindings scripts/module_bindings`. It is idempotent
  and exits non-zero when a private type survives. The sim's freeze
  test scans the web tree for the same names.
- Patch the script tree's imports to `.ts` suffixes. Node cannot load
  the generated extensionless specifiers there.

See `scripts/spacetime.json` for the generate config.

## Configuration

The startup generates the seed, the system token and the join code
once, persists them in `/srv/htd/secrets.env` (mode 600), and reuses
them on every re-run. The join code is three lowercase words joined by
hyphens (a legacy 16-hex code stays valid): minted once, set on the world
through the loopback procedure under the system token, and printed at boot
for the host to carry to the players.
It is a credential — possession is identity — and its value never
appears in the repo, a doc or an example. A local run exports the values
by hand.

| Variable              | Consumer                                    | Meaning                                                                                                                                                                             |
| --------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HTD_SEED`            | the sim, via the publish environment        | Required, 64 hex characters. Keys the hidden stream at `init`. The sprite generates one on first deploy. Local dev exports a fixed dev seed. A publish without it fails validation. |
| `HTD_SYSTEM_TOKEN`    | `htd-service` and the startup script        | 64 hex characters. The system-role capability that claims and drains the oracle queue. The sprite generates one on first deploy.                                                    |
| `HTD_JOIN_CODE`       | players, `htdctl`, the startup script       | Three lowercase words joined by hyphens, or a legacy 16-hex code. Minted once on first deploy into `secrets.env`, set on the world through loopback, printed at boot. A credential: never print its value in the repo. |
| `TYPESAFE_BASE_URL`   | `htd-service`                               | The TypeSafe gateway URL for the oracle nodes. Unset (the default) leaves the runner idle: the sim answers degraded and the game plays.                                             |
| `TYPESAFE_MODEL`      | `htd-service`                               | The gateway model string. Default `jev-latest`.                                                                                                                                     |
| `TYPESAFE_RATE_LIMIT` | `htd-service`                               | Gateway calls per minute. Default 60.                                                                                                                                               |
| `HTD_ORACLE_BURST`    | `htd-service`, from the service environment | The run's token-bucket burst. Default 10.                                                                                                                                           |

### The system role and claim recovery

The database starts unclaimed. The first `claim_system` caller deposits a
token and holds the role. The claim row stores only `sha256(token)`, and
every privileged call hashes the presented token and compares in constant
time. A later claim with the same token verifies. A different token
refuses with `E_BAD_TOKEN`.

The script claims over loopback before the URL serves; `/call` stays
off the public allowlist, so the claim is not reachable through the
service. The join code is set on the world the same way, through a
loopback procedure under the system token. A lost or rotated token
against a claimed database is a lockout: delete the database, then
re-run the script. The script detects the missing database,
republishes, and claims the persisted token again.

## The program API

The sim exposes a small reducer surface: `join` and `start`, plus the
player verbs — load a Module onto a Tower, place or remove a Tower,
buy a ladder rung, post prose, reset (`htd-spacetime/src/reducers.rs`).
Every player call carries the join code and the player id. A Module is
JSON per the language spec in `prototype/README.md`. The oracle adds
three procedures (`claim_system`, `pending_jobs`, `rotate_seed`), one
reducer (`submit_answer`), and the loopback procedure that sets the
join code. All of them take the system token, and none has a public
route: they serve only the loopback `/call` surface
(`htd-spacetime/src/oracle.rs`).

`htdctl` is the headless door: the proof that the API is agent-usable and
the tool a harness plays through. It connects with the code and player id
from `player.json`, reads the state, and writes through the same public
API the SPA reads.

```sh
htdctl state --board
htdctl place 200 0
htdctl load modules/boot.json --tower 1
```

A refused load is a Feed row, never an error: the sim writes the
refusal with its codes, stages nothing, and keeps the old Module
running. `htdctl` reads the outcome from that row. See § The door below
for the verbs, the stamp, and exit codes.

Refusal discipline:

- Every refusal carries a structured `E_*` code. Match on the code, not
  on prose. The canonical vocabulary lives in
  `htd-web/src/rust_snapshot.json`, emitted from the Rust tree.
- A refused load never changes the running Module. The old Module keeps
  executing until a valid load hot-swaps it on the next tick.
- Codes are deterministic: the same Module and world state refuse with
  the same code (`htd-spacetime/src/language/compile.rs`).
- Payloads cap at 64 KiB and node count at 256 — both refuse with
  `E_TOO_LARGE` (`htd-spacetime/src/language/compile.rs`). Value
  evaluation caps at 10 000 steps per capture (`E_EVAL_BUDGET`).

## The door

`htdctl` is how a player plays. Any harness with a shell plays the same
game: no editor, no SDK, no browser. It talks to exactly one place —
`<origin>/stdb/` through the service — and it never touches the
SpacetimeDB port, `/call`, or `/sql`.

```sh
cd htdctl && mise exec -- pnpm install && mise exec -- pnpm run build
node dist/cli.js state --board
```

The default origin is `http://127.0.0.1:8080/stdb/`; set `HTD_URL` (or
pass `--url`) for another device. `htd init` writes `player.json`, and
the door reads the URL, the code and the player id from it. A local dev
stack is the terminals in § Run above.

| Verb                                   | What it does                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `join <code> <name>`                   | Join with the code: mints a player id and a colour, or resumes the named player from the roster. New identities join only in pregame.                                                                        |
| `start`                                | Begin the run from pregame. Kept for tests and the host; the web's start button is the real path.                                                                                                            |
| `state [--board]`                      | The session and roster, every Tower with its owner and loaded Module (yours marked), your purse, the shared stats, the last Feed rows, and what changed since your last read. `--board` adds the text arena. |
| `catalog [<name> [<id>]]`              | The authored data: `manifest`, `enemies`, `squads`, `weapons`, `nodes`, `tech`, `waves`, `economy`, `scorecard`. One id prints the record as JSON.                                                           |
| `feed [<n>] [--since <tick>]`          | The Feed window, oldest first, tagged by author. The daemon's tape reaches past the sim's 256-row ring.                                                                                                      |
| `load <file> --tower <id>`             | Stage a Module from your filesystem onto your Tower. The file's basename is the label the Feed carries.                                                                                                      |
| `place <x> <y>`                        | Place an empty Tower (the rising cost is printed on refusal).                                                                                                                                                |
| `remove <tower>`                       | Remove your Tower.                                                                                                                                                                                           |
| `buy <node>`                           | Buy a ladder rung.                                                                                                                                                                                           |
| `post <text>`                          | Say why, in your voice: the room spectates through the Feed.                                                                                                                                                 |
| `reset confirm`                        | Start a new run with the roster kept. The bare `reset` refuses.                                                                                                                                              |
| `watch [--for <dur>] [--until <kind>]` | Follow the Feed live; in pregame it hangs until start. `--for 90s` bounds it; `--until leak` exits on the first match.                                                                                       |

Every output ends with the stamp: `tick <N> · <mm:ss> · <age> ago`, plus
a tone word when the daemon knows more — `paused` (the tick stopped on a
fresh read), `stale` (the read is over a second old), `slept` (over ten
seconds), `reconnected` (the connection was rebuilt). The clock runs from
the run's start tick at 50 ms per tick, so it never counts downtime.

Exit codes: `0` done, `1` refused or unmet, `2` usage or transport,
`3` the daemon was lost mid-call.

Refusals arrive on two channels, and the door normalizes both: a load's
outcome is always a Feed row (accepted or refused, with the codes and
the draw/cap), which `load` reads back synchronously; the other write
verbs refuse on the call itself, printed as `refused · E_CODE ·
message`. A refused load is never an error — the old Module keeps
running — and its row never folds, so each load's outcome is its own
row. A load's label is its correlation key: two loads of one file in
one tick are the same act.

The daemon is plumbing: every verb starts it when absent (one per
origin, under a lock), it holds the one world socket, and it exits
after 15 idle minutes. `watch` holds it open. `htdctl daemon status|stop`
inspects or ends it. Its state, log, and Feed tape live under
`${XDG_STATE_HOME:-~/.local/state}/htdctl/`.

Tape: the daemon appends every Feed row it sees to a JSONL file, so
`feed --since` survives the sim's ring.

Proofs: `htdctl/scripts/proof.sh` runs every verb and asserts the exit
codes and the stamp; `htdctl/scripts/first-session.sh` boots a fresh
world and plays the first act. Both take `--url`; the first session
writes its transcripts under `.agents/work/` (gitignored).

## Oracle nodes

`decide.noul`, `decide.choice`, and `decide.score` are flow nodes that ask
TypeSafe Jev a question through the queue. `value.decision` reads the last
consumed `decide.score` answer as a number.

- A consult costs 40 ticks. The node stays occupied and re-checks the
  answer each tick.
- One decide pends per Tower. The frame is the only Tower-side poller.
- After 200 occupied ticks (10 s) with no answer, the node draws a
  fallback from the hidden stream and continues.
- The wired value inputs serialize into the question's state string.
  `instructions`, the choice options, and the score bounds are node
  fields.
- The sim makes no external calls. It writes private request rows, and
  `htd-service` is the only executor (`htd-spacetime/src/oracle.rs`).

### Degradation

`worlds.oracle_degraded` is public. A sim-side timeout sets it from
inside the tick. Any answer ingested with `source = fallback` also sets
it: no gateway, over budget, a gateway error, a give-up deadline. A
`source = jev` answer clears it. The watch shows the "oracle degraded /
random fallback" chip while the bit is set.

The answer rows are public and carry `source` and the answering `model`.
The request rows and the question state stay private.

`docs/architecture.md` states the design requirements: the appliance
shape, the vocabulary, the hidden stream, the language model, the wave
model, the bosses, the economy, the Feed, the scorecard, the player
API, the oracle queue and the client. Where the code differs, the
document states the target.

## License

MIT — see `LICENSE`. The authored data under `data/`, the decks under
`slides/` and the design documents travel under the same terms.
