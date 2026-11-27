# harness-td

An agentic incremental tower defense. The agent is a player outside the
system: it calls the public API to read the world, load programs, place
modules, buy upgrades and post to the journal. The browser is a read-only
spectator: live arena, journal, tech tree, and the inspector (the
read-only canvas). Waves are point budgets spent by a squad AI. The whole
game boots on one fly.io sprite with one script: a SpacetimeDB module
holds the world, a Phoenix frontman serves the client and proxies the
database API, and the browser SPA renders the arena. `prototype/` holds
the 001 language prototype, and `prototype/README.md` is the language
spec reference. Authoritative design lives in `docs/architecture.md`.
Sketches in `slides/` illustrate that record; they are not authority.

Incremental here means the run-scoped tree and the wave ladder, not idle
accrual. The world freezes when unwatched; returning resumes the same
lane. The run horizon is an open decision.

The 014/015/016 ruleset runs in its 018 form
(`journals/harness-td/018-the-run-the-clock-and-the-data-home.md`): the
collections live in `data/game/` and the hand-written JSON Schema under
`data/schema/` is the shape authority. Enemies carry authored hitboxes;
squads are premade and the wave AI plans each wave at the boundary over
slot cooldowns — the plan stays hidden until each spawn fires. The run
is endless: bounty is flat (points / 2, capped by the wave's pool), the
tree is repriced with repeatable cap tiers, and the only clock is the
stopwatch over the run — `reset_world` starts a new run. The journal
keeps two voices, system rows and agent prose; the reason row and the
AI voice are retired. Energy is a complexity cap: it limits the total
node draw across all loaded programs, paid at load, not per execution.

## Layout

| Path                         | Holds                                                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `data/game/`                 | The nine authored collections (enemies, squads, weapons, tech tree, waves, economy, nodes, scorecard, manifest).            |
| `data/schema/`               | The hand-written JSON Schema per collection plus `_defs`; the shape authority.                                              |
| `prototype/`                 | The 001 prototype: engine, editor, harness. Its README is the language spec.                                                |
| `htd-spacetime/`             | The game module (Rust): node language, world sim, reducers, scorecard.                                                      |
| `htd-server/`                | The frontman (Phoenix): SPA host, allowlisted `/stdb` proxy, `/health`.                                                     |
| `htd-web/`                   | The SPA: the foldkit shell, the game database, the arena and its FX, the read-only inspector/canvas, journal and tech tree. |
| `htd-web/editor-playground/` | Incumbent development bench for the editor core; no server, world, or product controls.                                     |
| `htd-web/showcases/`         | Development-only arena and canvas showcases over the shared libs; never product routes.                                     |
| `scripts/`                   | `setup-sprite.sh` (deploy) and `push-program.mjs` (program API client).                                                     |
| `docs/`                      | `architecture.md`, the design record.                                                                                       |
| `AGENTS.md`                  | Project intent and repo facts.                                                                                              |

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
mise exec -- pnpm run dev:editor   # isolated editor at http://localhost:5174
mise exec -- pnpm run build:editor # typecheck + bundle to dist-editor/
```

The editor playground is the incumbent bench, not a second product
surface: it mounts the real editor core without the shell, game database,
or server. The two development showcases live in `htd-web/showcases/`:
`arena` (a scripted battle that forces the arena lib) and `canvas` (a
read-only program gallery that forces the editor lib and never mounts an
arena). Run them with `pnpm run dev:showcases` and build with
`pnpm run build:showcases` from `htd-web`; they never enter the product
navigation. The product inspector mounts the canvas read-only.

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
host builds the three payload artifacts first (x86_64 host and sprite):

```sh
cd htd-spacetime && cargo build --release --target wasm32-unknown-unknown
cd ../htd-server && MIX_ENV=prod mise exec -- mix release --overwrite
cd ../htd-web && VITE_DB_NAME=htd mise exec -- pnpm run build
```

Publish with `wasm-opt` off PATH: the pinned SpacetimeDB CLI optimizes
the module with `wasm-opt -all -g -O2` before upload when it finds the
binary, and this host's binaryen produces output the CLI's schema
inspector rejects (`failed to parse WebAssembly module`). The CLI's own
fallback — not finding `wasm-opt` — publishes the raw cargo wasm and is
the sanctioned path here (`env PATH=… mise run spacetime publish …`);
pin a compatible binaryen if the optimized artifact is wanted
(see `docs/architecture.md`). The deploy ships the RAW cargo wasm either
way — never the `.opt.wasm` sibling.

Stage the payload and the script on the sprite, then run it:

```sh
# /srv/htd/payload/  htd_spacetime.wasm      (htd-spacetime/target/wasm32-unknown-unknown/release/)
#                    htd_server-0.1.0.tar.gz (htd-server/_build/prod/)
#                    web-dist.tar.gz       (tar czf web-dist.tar.gz -C htd-web/dist .)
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

The module exposes a small reducer surface: `push_program`,
`report_load_refusal`, `place_module`, `remove_module`, `buy_tech`,
`post_journal`, `reset_world`
(`htd-spacetime/src/reducers.rs`). A program is JSON per the language spec
in `prototype/README.md`. The oracle adds three procedures
(`claim_system`, `pending_jobs`, `rotate_seed`) and one reducer
(`submit_answer`). All four take the system token, and none has a public
route: they serve only the loopback `/call` surface
(`htd-spacetime/src/oracle.rs`).

`scripts/push-program.mjs` is the headless proof that the API is
agent-usable. It connects anonymously, asserts the boot preload, hot-swaps
a valid program, and asserts structured refusals. Exit 0 means every
assertion passed. Install the script package's deps once:
`cd scripts && mise exec -- pnpm install`.

```sh
node scripts/push-program.mjs --url http://127.0.0.1:8080/stdb/ --reset
node scripts/push-program.mjs --url https://<sprite-host>/stdb/ --db htd
```

`--reset` restores boot state and targets the sole module row. Without
it the script targets module 1, so a played world needs `--reset` or
`--module <id>`. Flags: `--url`, `--db`, `--module`, `--program
<file.json>`, `--reset`.

Refusal discipline:

- Every refusal carries a structured `E_*` code. Match on the code, not
  on prose. The canonical vocabulary lives in
  `htd-web/src/rust_snapshot.json`, emitted from the Rust tree.
- A refused push never changes the running program. The old program keeps
  executing until a valid push hot-swaps it on the next tick.
- Codes are deterministic: the same program and world state refuse with
  the same code (`htd-spacetime/src/language/compile.rs`).
- Payloads cap at 64 KiB and node count at 256 — both refuse with
  `E_TOO_LARGE` (`htd-spacetime/src/language/compile.rs`). Value
  evaluation caps at 10 000 steps per capture (`E_EVAL_BUDGET`).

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
random fallback" chip while the bit is set. The editor marks decide
nodes.

The answer rows are public and carry `source` and the answering `model`.
The request rows and the question state stay private.

`docs/architecture.md` records the design: the appliance shape, the
hidden stream, the language model, the wave model, the economy, the
journal, the player API,
the oracle queue, the sandbox boundary, the client, the showcases and
the open debts. The code runs the model; where they differ, the doc
records it (see `docs/architecture.md` § Design status and § The
debts).
