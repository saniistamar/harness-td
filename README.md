# harness-td

An agentic incremental tower defense. The agent is a player outside the
system: it calls the public API to read the world, load programs, place
modules, buy upgrades and post to the journal. The browser is a
read-only spectator: the board screen with its records column, plus the
inspector, journal and tech tree as full screens. Waves are point
budgets spent by a squad AI. The whole game boots on one fly.io sprite
with one script: a SpacetimeDB module holds the world, a Phoenix
frontman serves the client and proxies the database API, and the
browser SPA renders the arena. `prototype/` holds the 001 language
prototype, and `prototype/README.md` is the language spec reference.
`docs/architecture.md` states the design requirements; `AGENTS.md`
maps the authorities.

## Layout

| Path                 | Holds                                                                                                                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/game/`         | The nine authored collections (enemies, squads, weapons, tech tree, waves, economy, nodes, scorecard, manifest).                                                                                |
| `data/schema/`       | The hand-written JSON Schema per collection plus `_defs`; the shape authority.                                                                                                                  |
| `prototype/`         | The 001 prototype: engine, editor, harness. Its README is the language spec.                                                                                                                    |
| `htd-spacetime/`     | The game module (Rust): node language, world sim, reducers, scorecard.                                                                                                                          |
| `htd-server/`        | The frontman (Phoenix): SPA host, allowlisted `/stdb` proxy, `/health`.                                                                                                                         |
| `htd-web/`           | The SPA: the foldkit shell, the game database, the arena and its FX, the read-only board screen (board + records column), and the inspector, journal and tech tree screens.                     |
| `htd-web/showcases/` | Development-only entries over the shared libs: `arena`, the scripted battle; `canvas`, the only canvas showcase (a read-only program gallery that never mounts an arena). Never product routes. |
| `htdctl/`            | The player's door: the CLI and its daemon over the public `/stdb` API; the generated client bindings live here.                                                                                 |
| `pie/`               | The player's distro: a composed pi seat with two skills, a workspace, and a launcher.                                                                                                           |
| `scripts/`           | `setup-sprite.sh` (deploy), `build-payload.sh`, and the `spacetime.json` generate config.                                                                                                       |
| `docs/`              | `architecture.md`, the design requirements.                                                                                                                                                     |
| `AGENTS.md`          | The authority map and repo facts.                                                                                                                                                               |

Pinned upstream references (SpacetimeDB `v2.16.3`, pi `v1.6.1`,
sprites-docs, fly-docs, foldkit `foldkit@0.171.0`, unocss `v66.13.0`,
tinybase `v10.1.0`, effect `effect@4.1.6`) are git submodules under
`references/`.

## Run (local dev)

Prerequisites:

- [mise](https://mise.jdx.dev). `mise.toml` pins node 24.22.1, pnpm
  12.23.0, elixir 1.19.4.
- Rust stable through rustup. The module builds with cargo, not mise.
- The SpacetimeDB CLI builds from the pinned submodule source: run
  `mise run spacetime-build` once, then `mise run spacetime <args>`.
  The release pin is `v2.16.3`. The release tarball binary does not
  exec on this workstation, so a source build is the only local path
  (see `docs/architecture.md`).

### 1. SpacetimeDB and the module

```sh
mise run spacetime start --listen-addr 127.0.0.1:3000 --data-dir /tmp/spacetime-htd  # terminal 1
export HTD_SEED=<64 hex>  # fixed local value: DEV_SEED_HEX in htd-spacetime/src/sim_tests.rs
mise run spacetime publish -s http://127.0.0.1:3000 --yes -p htd-spacetime htd  # after every module change
cargo test --manifest-path htd-spacetime/Cargo.toml  # language, sim, scorecard
```

`HTD_SEED` is a required declaration: a publish without it fails
validation. The module keys its hidden stream from this value at `init`
(see Configuration below). Local dev exports the fixed `DEV_SEED_HEX`
constant; the deploy script refuses that constant and generates a fresh
seed on the sprite.

Give the dev server its own `--data-dir`: the CLI locks its default data
directory, and a second instance against the default dir refuses to start.

### 2. The frontman

```sh
cd htd-server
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
read-only program gallery that never mounts an arena. Run them with
`pnpm run dev:showcases` and build with `pnpm run build:showcases` from
`htd-web`; they never enter the product navigation. The product
inspector mounts the canvas read-only.

The client talks to `<origin>/stdb/` only. In dev, vite proxies that to
the frontman, so the browser never needs a second origin. The strict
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

`mise.toml` pins Erlang 26.2.5.18. The pin matches Elixir 1.19.4, so
`mise exec -- mix ...` works without another tool selection.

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

`htd-web/src/module_bindings/` and `scripts/module_bindings/` are
generated from the module schema. After a schema change, run
`mise run spacetime generate` against the module. Two post-steps are
required.

- Strip the private row types. The generator emits the schema type of
  every table, including the private `rng_secrets`, `decide_requests`,
  and `system_auth` rows. Nothing generated references them. Run
  `node scripts/strip-private-bindings.mjs htd-web/src/module_bindings
  scripts/module_bindings`. It is idempotent and exits non-zero when a
  private type survives. The module's freeze test scans the web tree for
  the same names.
- Patch the script tree's imports to `.ts` suffixes. Node cannot load the
  generated extensionless specifiers, and `spacetime generate` accepts no
  import-extension flag. The web tree keeps its extensionless imports;
  Vite resolves them.

See `scripts/spacetime.json` for the generate config.

## Deploy

`scripts/setup-sprite.sh` boots the whole game on a fresh fly.io sprite.
The sprite runs no docker and no cargo unless a fallback fires, so the
host builds the three payload artifacts and stages the static binaryen
133 `wasm-opt` (x86_64 host and sprite):

```sh
cd htd-spacetime && cargo build --release --target wasm32-unknown-unknown
cd ../htd-server && MIX_ENV=prod mise exec -- mix release --overwrite
cd ../htd-web && VITE_DB_NAME=htd mise exec -- pnpm run build
```

The pinned CLI optimizes with `wasm-opt -all -g -O2` when it finds the
binary. Binaryen 133's `-all` enables compact imports; the 2.16.3 schema
inspector rejects that encoding (`invalid leading byte (0x7f) for external
kind`). The repo carries `scripts/wasm-opt`, which strips `-all` and
forwards the rest. A host-side publish therefore runs:

```sh
PATH="$PWD/scripts:$PATH" mise run spacetime publish …
```

The deploy stages the host's static binaryen 133 `wasm-opt` and optimizes
the raw wasm on the sprite with `-g -O2`, then publishes the optimized
wasm. The raw wasm remains as provenance. If the sprite has no
`wasm-opt`, the script falls back to the raw wasm and says so.

Stage the payload and the script on the sprite, then run it:

```sh
# /srv/htd/payload/  htd_spacetime.wasm      (htd-spacetime/target/wasm32-unknown-unknown/release/)
#                    htd_server-0.1.0.tar.gz (htd-server/_build/prod/)
#                    web-dist.tar.gz       (tar czf web-dist.tar.gz -C htd-web/dist .)
#                    wasm-opt              (static binaryen 133, cp -L ~/.local/bin/wasm-opt)
# /srv/htd/setup-sprite.sh
bash /srv/htd/setup-sprite.sh
```

Then flip the URL public from the host that holds the `sprite` CLI:

```sh
PHX_HOST=<sprite-host>                     # env for the script. It prints the URL
sprite config update --url-auth public
```

The script installs SpacetimeDB standalone from the release tarball and
checks the sha256. If the binary does not exec, the script falls back to
a sprite-side source build. It publishes the module as database `htd`,
untars the frontman release and the SPA dist, registers the frontman as
the sprite service `htd-front` on `:8080`, and waits for `/health` to
answer 200.

**Idempotency and recovery.** Every step checks, then acts. The module
publishes only when the wasm hash differs from the published one, so a
recovery re-run never touches a recovered world. After a `kill -9` of both
daemons, a re-run restarts what is dead and the world resumes from disk.
The first publish mints the database owner and saves its token under
`/srv/htd/home`. If that directory is lost, publish fails 403 by
design: restore the directory or delete the database.

**The database name is a three-part pairing.** The module publishes as
`htd`, the SPA reads `VITE_DB_NAME` at build time (default `htd`), and the
push script defaults `--db htd`. All three must name the same database, or
the client shows an offline chip.

## Configuration

The setup script generates the seed and the system token once, persists
them in `/srv/htd/secrets.env` (mode 600), and reuses them on every
re-run. A local run exports the values by hand.

| Variable              | Consumer                                   | Meaning                                                                                                                                                                             |
| --------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HTD_SEED`            | the module, via the publish environment    | Required, 64 hex characters. Keys the hidden stream at `init`. The sprite generates one on first deploy. Local dev exports a fixed dev seed. A publish without it fails validation. |
| `HTD_SYSTEM_TOKEN`    | `htd-server` and the setup script          | 64 hex characters. The system-role capability that claims and drains the oracle queue. The sprite generates one on first deploy.                                                    |
| `TYPESAFE_BASE_URL`   | `htd-server`                               | The TypeSafe gateway URL. The script defaults to the sprite gateway recorded in `scripts/setup-sprite.sh`.                                                                          |
| `TYPESAFE_MODEL`      | `htd-server`                               | The gateway model string. Default `jev-latest`.                                                                                                                                     |
| `TYPESAFE_RATE_LIMIT` | `htd-server`                               | Gateway calls per minute. Default 60.                                                                                                                                               |
| `HTD_ORACLE_BURST`    | `htd-server`, from the service environment | The run's token-bucket burst. Default 10.                                                                                                                                           |

### The system role and claim recovery

The database starts unclaimed. The first `claim_system` caller deposits a
token and holds the role. The claim row stores only `sha256(token)`, and
every privileged call hashes the presented token and compares in constant
time. A later claim with the same token verifies. A different token
refuses with `E_BAD_TOKEN`.

The script claims over loopback before the URL turns public. `/call` stays
off the public allowlist, so the claim is not reachable through the
frontman. A lost or rotated token against a claimed database is a
lockout: delete the database, then re-run the script. The script detects
the missing database, republishes, and claims the persisted token again.

## The program API

The module exposes a small reducer surface: `load_program` (with its
program label), `place_module`, `remove_module`, `buy_tech`,
`post_journal`, `reset_world`
(`htd-spacetime/src/reducers.rs`). A program is JSON per the language spec
in `prototype/README.md`. The oracle adds three procedures
(`claim_system`, `pending_jobs`, `rotate_seed`) and one reducer
(`submit_answer`). All four take the system token, and none has a public
route: they serve only the loopback `/call` surface
(`htd-spacetime/src/oracle.rs`).

`htdctl` is the headless door: the proof that the API is agent-usable and
the tool a harness plays through. It connects anonymously, reads the
state, and writes through the same public API the SPA reads.

```sh
htdctl state --board
htdctl load 1 programs/boot.json
```

A refused load is a journal row, never an error: the module writes
`load_refused` with its codes, stages nothing, and keeps the old program
running. `htdctl` reads the outcome from that row. See § The door below
for the verbs, the stamp, and exit codes.

Refusal discipline:

- Every refusal carries a structured `E_*` code. Match on the code, not
  on prose. The canonical vocabulary lives in
  `htd-web/src/rust_snapshot.json`, emitted from the Rust tree.
- A refused load never changes the running program. The old program keeps
  executing until a valid load hot-swaps it on the next tick.
- Codes are deterministic: the same program and world state refuse with
  the same code (`htd-spacetime/src/language/compile.rs`).
- Payloads cap at 64 KiB and node count at 256 — both refuse with
  `E_TOO_LARGE` (`htd-spacetime/src/language/compile.rs`). Value
  evaluation caps at 10 000 steps per capture (`E_EVAL_BUDGET`).

## The door

`htdctl` is how a player plays. Any harness with a shell plays the same
game: no editor, no SDK, no browser. It talks to exactly one place —
`<origin>/stdb/` through the frontman — and it never touches the
SpacetimeDB port, `/call`, or `/sql`.

```sh
cd htdctl && mise exec -- pnpm install && mise exec -- pnpm run build
node dist/cli.js state --board
```

The default origin is `http://127.0.0.1:8080/stdb/`; set `HTD_URL` (or
pass `--url`) for another device. A local dev stack is the two terminals
in § Run above.

| Verb                                   | What it does                                                                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state [--board]`                      | Counters, energy, roster, tree, the last journal rows, the epoch scorelines since your loads, and what changed since your last read. `--board` adds the text arena. |
| `catalog [<name> [<id>]]`              | The authored data: `manifest`, `enemies`, `squads`, `weapons`, `nodes`, `tech`, `waves`, `economy`, `scorecard`. One id prints the record as JSON.                  |
| `journal [<n>] [--since <tick>]`       | The journal window, oldest first, tagged `you` or `world`. The daemon's tape reaches past the module's 256-row ring.                                                |
| `load <module> <file>`                 | Stage a program. The file's basename is the label the journal carries.                                                                                              |
| `place <x> <y>`                        | Place an empty module (the rising cost is printed on refusal).                                                                                                      |
| `remove <module>`                      | Remove a module.                                                                                                                                                    |
| `buy <node>`                           | Buy a tech-tree node.                                                                                                                                               |
| `post <text>`                          | Say why, in your voice: the human spectates through the journal.                                                                                                    |
| `reset confirm`                        | Restore the boot state. The bare `reset` refuses.                                                                                                                   |
| `watch [--for <dur>] [--until <kind>]` | Follow the journal live. `--for 90s` bounds it; `--until leak` exits on the first match.                                                                            |

Every output ends with the stamp: `tick <N> · <mm:ss> · <age> ago`, plus
a tone word when the daemon knows more — `paused` (the tick stopped on a
fresh read), `stale` (the read is over a second old), `slept` (over ten
seconds), `reconnected` (the connection was rebuilt). The clock runs from
the run's start tick at 50 ms per tick, so it never counts downtime.

Exit codes: `0` done, `1` refused or unmet, `2` usage or transport,
`3` the daemon was lost mid-call.

Refusals arrive on two channels, and the door normalizes both: a load's
outcome is always a journal row (`load_accepted` / `load_refused`, with
the codes and the draw/cap), which `load` reads back synchronously; the
other write verbs refuse on the call itself, printed as
`refused · E_CODE · message`. A refused load is never an error — the old
program keeps running — and its row never folds, so each load's outcome
is its own row. A load's label is its correlation key: two loads of one
file in one tick are the same act.

The daemon is plumbing: every verb starts it when absent (one per origin,
under a lock), it holds the one world socket, and it exits after 15 idle
minutes. `watch` holds it open. `htdctl daemon status|stop` inspects or
ends it. Its state, log, and journal tape live under
`${XDG_STATE_HOME:-~/.local/state}/htdctl/`.

Tape: the daemon appends every journal row it sees to a JSONL file, so
`journal --since` and the epoch scorelines survive the module's ring.
`state` prints the last two epochs — the counters at each of your
accepted loads — so you can read a program change against the run it
changed.

Proofs: `htdctl/scripts/proof.sh` runs every verb and asserts the exit
codes and the stamp; `htdctl/scripts/first-session.sh` boots a fresh
world and plays the first act. Both take `--url`, and both write their
transcripts under `.agents/work/harness-td-agent/proof/`.

## The seat

`pie` is the player's harness: pi with one voice, two skills, and a
launcher.

```sh
npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.6.1
pie            # the seat
pie where      # distro, seat, workspace, url, htdctl, pi
pie update     # move the distro's unedited seed files forward
```

The distro is `pie/` in this repo. On first launch it composes a seat at
`~/.pie` (`PIE_HOME`): copies `APPEND_SYSTEM.md`, `settings.json`,
`skills/`, `launch`, and writes `SEED` and `SEED_VERSION`. Provider
credentials are pi's: the seat links `auth.json` and `models.json` from
`~/.pi/agent/` when they exist and never copies them. The player's
workspace is `~/pie` (`PIE_WORKSPACE`); the launcher keeps the caller's
cwd unless it lies inside this repo, so the repo's `AGENTS.md` never
enters the player's context.

`pie` never overwrites a seat file on launch. `pie update` copies a
distro file into the seat only while the seat's copy still equals the
recorded seed (`SEED`); an edited file stays. A version drift prints a
one-line notice, never a rewrite.

The seat runs pi with `PI_CODING_AGENT_DIR=~/.pie`, finds `htdctl` from
`HTDCTL`, PATH, or the sibling `htdctl/dist/cli.js` (and writes the
seat's `bin/htdctl` shim so the skills' bare `htdctl` resolves), and
exports `HTD_URL`. Any harness with a shell plays the same game; `pie` is
the batteries-included path, not a requirement.

## Oracle nodes

`decide.noul`, `decide.choice`, and `decide.score` are flow nodes that ask
TypeSafe Jev a question through the queue. `value.decision` reads the last
consumed `decide.score` answer as a number.

- A consult costs 40 ticks. The node stays occupied and re-checks the
  answer each tick.
- One decide pends per module. The frame is the only module-side poller.
- After 200 occupied ticks (10 s) with no answer, the node draws a
  fallback from the hidden stream and continues.
- The wired value inputs serialize into the question's state string.
  `instructions`, the choice options, and the score bounds are node
  fields.
- The module makes no external calls. It writes private request rows, and
  `htd-server` is the only executor (`htd-spacetime/src/oracle.rs`).

### Degradation

`worlds.oracle_degraded` is public. A module-side timeout sets it from
inside the tick. Any answer ingested with `source = fallback` also sets
it: no gateway, over budget, a gateway error, a give-up deadline. A
`source = jev` answer clears it. The HUD shows the "oracle degraded /
random fallback" chip while the bit is set.

The answer rows are public and carry `source` and the answering `model`.
The request rows and the question state stay private.

`docs/architecture.md` states the design requirements: the appliance
shape, the hidden stream, the language model, the wave model, the
economy, the journal, the scorecard, the player API, the oracle queue,
the sandbox boundary and the client. Where the code differs, the
document states the target.
