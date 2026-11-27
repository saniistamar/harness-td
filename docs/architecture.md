# harness-td architecture

The design record for the sprite appliance. Ground truth is the code
at the cited paths and the decisions stated here. Decision IDs kept in
the text are historical labels from the design round; this document is
the local authority. Sketches in `slides/` illustrate it and never
override it. Another repo's record is not required to read this one.

## The appliance

One fly.io sprite runs the whole game. Three components, one public
door:

```
browser
  │ HTTPS (websocket upgrades included)
  ▼
sprite edge ── TLS, public URL, routes to :8080
  │
  ▼
htd-server (Phoenix, sprite service "htd-front")
  ├── /            → the SPA dist (htd-web)
  ├── /health      → {"status":"ok"}
  └── /stdb/v1/*   → allowlisted SDK routes only
        │ reverse proxy, raw streaming
        ▼
SpacetimeDB standalone (loopback 127.0.0.1:3000, raw daemon)
  └── database "htd" ← the game module (htd-spacetime, wasm)
```

What runs where:

- The sprite edge terminates TLS and routes the sprite URL to port
  8080. The frontman never sees public plaintext, so it carries no
  `force_ssl` (`harness-td/002 R8`, superseding R7).
- `htd-server` runs as the sprite-env service `htd-front`. The service
  surface routes the URL, streams the logs to
  `/.sprite/logs/services/htd-front.log`, and restarts the process on
  request after a crash (`harness-td/002 R33`). Its stdout also lands
  in `/srv/htd/logs/`.
- SpacetimeDB standalone runs as a raw daemon (`nohup setsid`) on
  loopback `127.0.0.1:3000`, data at `/srv/htd/stddb`. It is invisible
  to `sprite sessions` and survives sprite pause and resume.
- The module publishes as database `htd` from a prebuilt wasm the host
  builds. The sprite builds nothing unless the release binary fails its
  exec probe (`harness-td/002 R34`, R20).

Attended time: the world runs while the sprite is awake and freezes on
pause. No offline progress, no catch-up (`harness-td/002 D2`). A request
wakes the sprite, the world resumes from disk, and the tick gap guard
handles the jump (see the wave model below).

### The frontman's door

The `/stdb` forward admits exactly the audited TypeScript SDK surface:
`POST /v1/identity/websocket-token` and
`GET /v1/database/<name>/subscribe`. Everything else under `/stdb`
answers 404 — publish, SQL, metrics, admin, unknown routes
(`harness-td/002 R10`).

The why: the door is public. Publish is arbitrary module upload to a
paid sprite, and SQL is arbitrary row read. The narrow door keeps the
control plane off the internet. The allowlist is data
(`:stdb_allowlist` in `htd-server/config/config.exs`), and the negative
tests in `htd-server/test/htd_server/route_allowlist_test.exs` freeze
it: a new entry needs a proxied-route test, and a refused route stays
404. An SDK update that adds routes makes this loud at the freeze.

This is also the wall that closes the system-role claim window. `/call`
is not on the allowlist and is loopback-only; a live probe received 404
at the public door (`harness-td/006 R13`). The oracle procedures ride
loopback `/call` and gain no public route.

Proxy mechanics:

- `HtdServerWeb.StdbProxy` is a runtime wrapper: it re-reads
  `SPACETIME_URL` per boot, so the backend is a deploy knob, not a
  compile-time bake (`harness-td/002 R4`).
- The endpoint has no `Plug.Parsers`. Parsers buffer request bodies
  and starve the proxy's raw streaming (`harness-td/002 R6`).
- The websocket frame budget is 32 MiB. BSATN frames batch past the
  16 MiB default (`harness-td/002 R5`).
- Idle teardown is ThousandIsland's client-leg `read_timeout`, raised
  to 900 000 ms. Quiet subscriptions sit silent between updates, and
  only inbound client data resets the timer (`harness-td/002 R9`).
  `READ_TIMEOUT_MS` tunes it (`htd-server/README.md`).
- Ops edge: an invalid `SPACETIME_URL` surfaces as a 500 on the first
  `/stdb` request, not at boot.

The prod release refuses to boot without `SECRET_KEY_BASE`. The setup
script generates it once, persists it in `/srv/htd/secrets.env` with
mode 600, and sources it on every start — alongside `/srv/htd/env`
(mode 644), which carries the plain boot env (`SPACETIME_URL`,
`SPA_DIST`, `PORT`, `PHX_HOST`).

### Publish and recovery

The first `spacetime publish` mints the database owner and saves its
token under `/srv/htd/home`. Every later publish reuses it. The setup
script records the published wasm hash in `/srv/htd/module-hash` and
skips publish while the hash is unchanged, so a recovery re-run never
republishes and never touches a recovered world. If the owner
directory is lost while the database still exists, publish fails 403
by design: restore the directory or delete the database. The script
never silently re-owns a world (`scripts/setup-sprite.sh`).

Publish also supplies the module's hidden-stream key. `HTD_SEED` is a
declared required environment key, so the script exports the value from
`/srv/htd/secrets.env` on every publish, and a publish without it fails
validation (`harness-td/006 D1`). A data-wiping republish clears stored
environment values, so the script re-supplies the seed each time.

The deploy order owns the system role (`harness-td/006 D6`). The URL
stays private while the script publishes, claims the role over loopback,
and verifies the refusal path. The host flips the URL public last. The
order is defense in depth. The allowlist is the wall (`harness-td/006
R13`). A `--delete-data` republish wipes the claim row, and the next
script run re-claims. A token file lost against a claimed database is a
lockout: delete the database, then re-run. The script probes for the
missing database and republishes when the stale module-hash stamp would
otherwise skip publish (`harness-td/006 R11`).

## The module

One wasm module owns the language, the world, and the economy
(`htd-spacetime/src/`). Publish issues one world keyed by the module's
database identity (`harness-td/002 R11`). Every world-scoped row
carries that identity key, so per-player worlds under a future master
stay additive, not a migration. Entity ids are core-assigned
(`world.next_id`), not `#[auto_inc]`, so the sim's id space round-trips
through the rows without colliding with a database sequence
(`harness-td/002 R15`).

The `init` reducer issues the world, starts the 20 Hz tick schedule,
and preloads the deliberately naive boot program (`SWEEPER` in
`htd-spacetime/src/programs.rs`) — the world boots beatable and visibly
leaking (`harness-td/002 D8`).

Clients subscribe to the public tables: the world, waves, modules,
enemies, projectiles, beams, and oracle answers. Three tables are
private (`htd-spacetime/src/tables.rs`): `rng_secrets` holds the hidden
chain key and the digest salt, `decide_requests` holds the oracle queue,
and `system_auth` holds the claim row. The TS codegen filters private
tables. The generator still emits their row types, so
`scripts/strip-private-bindings.mjs` clears those blocks after every
generate, and a cargo freeze test scans the web bindings for the same
names (`harness-td/006 D1`, R1). The tick reducer writes only what
changed.

### The hidden stream

The live world draws from a keyed ChaCha12 forward chain, not from a
public register (`harness-td/006 D1`). The `init` reducer reads the
declared required environment key `HTD_SEED` (64 hex characters,
generated on the sprite host) and XORs it with a publish-timestamp
stream. Each tick draws 32 fresh bytes and stores them as the next seed
in `rng_secrets`. Every observable draw of a tick happens before the
next seed is drawn, so no public row exposes forward state. A wiped and
republished world gets a new key. `reset_world` keeps the key and lets
the chain advance, so a reset world never replays spawn angles
(`harness-td/002 R19`).

Determinism stays at the `SimState::new` seam: the constructor takes the
32-byte key, so headless runs and tests inject fixed keys, and the
scorecard stays exact at a fixed seed.

The trust boundary is the sprite host, not the wire. `HTD_SEED` and
`HTD_SYSTEM_TOKEN` live in `/srv/htd/secrets.env` on the sprite. The
sprite host and its owner credentials are inside the trust boundary.
The threat model is the playing agent: a subscriber that reads every
public row and runs arbitrary programs. A missing or malformed seed
fails publish validation loudly. The deploy script refuses the module's
fixed dev-seed constant and all-identical values.

`rotate_seed` XORs 64 hex characters of operator-supplied material into
the chain (`harness-td/006 R5`). It is a deliberate re-key, not
autonomous leak recovery: the runner never calls it, and a
timestamp-derived rotation is brute-forceable offline because public
spawn rows bracket the tick time. The strong recovery for a suspected
leak is delete and republish with a fresh `HTD_SEED`, the same path as
the claim lockout. The digest salt is never rotated, so digests stay
stable across a re-key.

### The language model

The language starts from the 001 node graph (`harness-td/002 D1`): a
program is JSON with `nodes` and `edges`. Flow nodes execute, value
nodes are pure functions. Every value input accepts a typed literal or
a wire. Tick costs live in the registry as data
(`htd-spacetime/src/language/registry.rs`), so retuning is a table
edit.

The 002 extensions: `flow.move` moves the module (movement lives
inside programs), `flow.target` selects a target by mode (`nearest`,
`strongest`, `advanced`), and `flow.init` is the restart-safe latch
that runs exactly once per program start. The full catalogue ships in
`htd-web/src/rust_snapshot.json`.

The 006 extension is the decide family plus its read
(`harness-td/006 D3`): `decide.noul` (yes/no, with true and false exec
outs), `decide.choice` (2–4 options, one exec out per option),
`decide.score` (scale bounds, one `next` exec out), and `value.decision`
(the last consumed score answer, as a number). Each decide node occupies
the frame for a 40-tick consult. The registry is the authority
(`htd-spacetime/src/language/registry.rs`). The oracle section below
describes the queue behind it.

Caps and discipline:

- 256 nodes max (`MAX_NODES`, `htd-spacetime/src/language/types.rs`);
  over the cap refuses with `E_TOO_LARGE`
  (`htd-spacetime/src/language/compile.rs`).
- 64 KiB payload max at `push_program`
  (`MAX_PROGRAM_BYTES`, `htd-spacetime/src/reducers.rs`), checked
  before parse.
- `compile.rs` is the validation authority. Refusals carry structured
  `E_*` codes in deterministic order. A refused push leaves the old
  program running.
- Clearing is an armed idiom: an empty or start-only program is valid,
  so the editor arms a two-push danger state before a clear commits
  (`harness-td/002 R26`, refined in the P5 fix round).

Hot swap works by node identity. `push_program` validates, stages the
program in the module row's `pending_json`, and the next tick swaps it
in. The interpreter frame carries by node id: same id and type keeps
the in-flight frame. A vanished or retyped node restarts the program
at `start` (`prototype/README.md`, the spec). Behavior changes
mid-wave within one tick.

### The sandbox boundary

Value nodes evaluate per capture, with memoization and a hard budget.
The budget exists because the first shape breached: a diamond value
graph paid double per node (the cycle guard re-walked each path), and
at depth ~30 the scheduled tick hung forever inside the serial
reducer's capture — before any writeback. The rescue push queued
forever, and a sprite restart rehydrated the hang. One valid program
killed the world permanently (P3 volley, boundary-hunter seat,
`harness-td/002`).

The fix, both belted:

- Memoized per-capture evaluation turns diamonds linear
  (`htd-spacetime/src/language/values.rs`). A 256-node worst case
  costs ~1.3k evals.
- `EVAL_STEP_CAP` (10 000) with `E_EVAL_BUDGET`: exhaustion clamps the
  capture's remaining values to 0, the tick proceeds, and the refusal
  is visible. The cap is unreachable for valid programs — belt and
  braces.

Regression tests cover the diamond in debug and release
(`htd-spacetime/src/language/tests.rs`).

### The wave model

Waves are the idle-incremental core (`harness-td/002 D8`): numbered
waves, each stronger, a lost wave restarts with no player progress
lost, higher waves pay more, and mid-wave loads by the external author are expected. The
persistent rising number is `highest_wave`.

Waves roll from the hidden stream at each boundary
(`harness-td/006 D2`). The boundary draws three pacing jitters — spawn
interval, HP, and speed, each ×U(0.85, 1.15) — a band-edge shift of ±0.1
per mix edge the wave uses, and one event in roughly three waves: surge
(spawn interval ×1.6), armored (HP ×1.4, speed ×0.75), or swarm (speed
×1.3, HP ×0.6). The wave row carries the result before the wave's first
spawn. Elites are two-stage (`harness-td/006 R2`): a 20% boundary roll
marks an elite wave from wave 6, each spawn then fires an elite with
p = 1/12, capped at 4 per wave, and elite stats roll at spawn (HP
×U(1.5, 2.5), speed ×U(1.1, 1.4)).

Publication cadence hides the elite's numbers, not the roll timing. The
spawn row publishes the stats when the enemy appears, so a spawn-time
roll hides exactly what a boundary roll hides. Do not cite the
spawn-time roll as a security property (P3 volley, auditor seat).

Shape (`htd-spacetime/src/world.rs`):

- A wave runs 1200 ticks — 60 s at the 50 ms tick (`harness-td/002
  R12`). Spawn interval, enemy HP, and enemy speed scale per wave;
  `WAVE_SCALE` is 1.30. R12 recorded a 1.15 baseline; the P5 fix round
  steepened it to 1.30 because 1.15 never re-breaks a competent
  defense in-window (panel 1, M4).
- A lost wave keeps its number, refills integrity, clears the field,
  restarts its timer at tick 0, and keeps resources, modules, programs,
  and `highest_wave` (`harness-td/002 R12`). `world.restarts` counts them.
- Kill pay rises with the wave: base value × (1 + ⌊(wave−1)/2⌋), so
  camping early waves visibly underpays climbing (panel 1, M5).
- Placement costs 10·2^count; `flow.move` charges 1+⌊(wave−1)/3⌋
  floored at held resource (`harness-td/002 R16`).
- Projectiles are retuned for the circular arena: beam 4 damage at
  300 range, shell 4 damage with 55 splash — every approach passes
  within engagement range, so the scorecard demands real coverage math
  (`harness-td/002 R13`).
- A shielded archetype debuts at wave 8. The scorecard's shield
  situation is its holdable analogue (spawn 60, hp 2 ×8, speed
  ×0.5), not the literal ×1.30⁷ curve (`harness-td/002 R28`).

Pause handling: a wall gap over 5 s (`PAUSE_GAP_SECS`) is a sprite
pause. The resumed tick writes the fresh wave window post-step, so no
tick burns the reset, and `world.pause_skips` counts the skipped
ticks (`harness-td/002 R18`). The proof measured a 55.7 s gap as 47
skipped ticks — skip, not burst. `reset_world` restores boot state and
keeps the hidden-chain key and the id counters. The chain advances, so
a reset world never replays spawn angles, and it never reuses ids
(`harness-td/002 R19`, `harness-td/006 D1`).

### The scorecard contract

The scorecard pins six programs × eight situations as cargo tests
(`htd-spacetime/src/scorecard.rs`): stream, rush, tanks, and the shield
analogue, plus the 006 modifier situations. `stream+surge` and
`armored+tanks` pin the events' nominal rolls. `surge+worst` and
`armored+worst` pin the composed adverse jitter edge — HP ×1.61, speed
×0.8625 for armored, spawn interval ×1.36 for surge
(`harness-td/006 D7`, P3 fix round). The pins are bounds, not exact
zeros — the lane-era exact zeros are unsatisfiable on a circular arena,
and the bounds preserve the teaching contrast: guard and sentry hold
everything, hunter folds under rush, spinner leaks worst
(`harness-td/002 R14`). The shield situation breaks guard (shell-primary
`mixed` holds it — `harness-td/002 R27`). The language is only whole
while these programs behave as pinned. A retune that shifts a pin must
re-pin it deliberately.

## The oracle

The oracle queue is the module's only egress (`htd-spacetime/src/
oracle.rs`, `harness-td/006 D3`, D4). The module writes private request
rows from inside the tick. It never opens a socket: the wasm host
forbids it, and the design keeps the module external-call-free.
`htd-server` is the sole executor.

### The queue and the system role

A `decide.*` frame captures its wired value pins into a state string,
digests the full question, and writes a `decide_requests` row. The frame
stays occupied and polls each tick, because the interpreter has no
wake-on-external-event path. One decide pends per module, because the
single execution frame holds it. A duplicate digest inside the TTL
re-uses the pending row, so a looping program does not spend twice on
the same question. A re-ask after the answer landed consumes the stored
answer in the same window, so no second gateway call happens
(`harness-td/006 R4`).

`htd-server` claims the system role at boot, drains `pending_jobs` over
loopback `/call` on its poll interval, calls the TypeSafe gateway, and
writes answers through `submit_answer`. The role is a capability, not an
identity (`harness-td/006 D6`, R1). The database starts unclaimed, and
the first `claim_system` caller deposits a 64-hex token. The row stores
only `sha256(token)`. Every privileged call hashes the presented token
and compares in constant time. A later claim with the same token
verifies. A different token refuses with `E_BAD_TOKEN`. The claim row is
not world state: `reset_world` preserves it, and a `--delete-data`
republish wipes it.

The supported recovery for a lost or rotated token is delete and
republish: delete the database, then re-run `setup-sprite.sh`. The
script detects the missing database and republishes even when the
module-hash stamp would skip publish (`harness-td/006 R11`). It then
claims the persisted token. The verify step calls `claim_system` with
the right token and `pending_jobs` with a wrong token. It never drains
with the right token, because a drain marks jobs dispatched
(at-most-once).

The deploy order closes the claim window as defense in depth: the URL
stays private while the script publishes and claims, and the host flips
it public last. The wall is the allowlist, not the order
(`harness-td/006 R13`).

### The wire facts

The `/call` surface is positional JSON arrays. `POST
/v1/database/<name>/call/<name>` dispatches reducers first, then
procedures. A procedure outcome returns HTTP 200 for both its success
and its refusal; a procedure return rides as a two-element sum from the
`Result`: `[0, payload]` is the value, `[1, "E_*"]` is the refusal.
`OracleJob` rides a positional tuple (digest, kind, instructions,
options, min, max, state, module id, node id). The `DecideAnswerTag`
argument rides serde snake_case variant keys: `{"bool": true}`,
`{"index": n}`, `{"num": f}`. A reducer commit ack is a bare empty 200.
A reducer refusal is HTTP 530 carrying the `E_*` text. Unrecognised
success bodies fail closed as errors, never as acks (`harness-td/006
R14`): a submit that did not record must not read as answered.

The public door admits exactly two routes under `/stdb`: the websocket
token mint and the subscribe upgrade. `/call` is loopback-only. The
public door 404s it (live probe, `harness-td/006 R13`). The oracle
procedures therefore have no public route, and the frontman's allowlist
gains nothing for them.

### The decide digest

`decision_digest` is sha256 over the per-world 32-byte private salt
prepended to the full question: module id, node id, question kind, state
string, options, instructions, and the score bounds (`harness-td/006
R3`). The salt is set once at `init` and never rotated. It lives in
`rng_secrets`, beside the chain key.

Without the salt, the digest is a public commitment to a
low-cardinality preimage: a noul state string is two formatted floats of
publicly derivable sensor values, so a subscriber could verify guesses
about another agent's question. With the salt, answer timing and values
stay public by design, but the question link is unverifiable.

The digest column is unique database-wide and omits world identity. That
is sound only because one database holds one world (`harness-td/006
R6`). A future siege with rows-per-player worlds in one database must
fold identity into the digest or move the constraint.

Tripwire: any future value node that reads non-public state and feeds a
`decide.*` input would turn the public digest into a commitment oracle
for that state. Fold secrecy into the digest or keep such state out of
decide inputs.

### The degradation contract

`worlds.oracle_degraded` is public and drives the HUD chip. The module's
own frame timeout sets it in the tick (`harness-td/006 R9`). Any answer
ingested with `source = fallback` also sets it, and only a `jev` answer
clears it during play. `reset_world` starts a fresh world undegraded,
because degradation is world state, not claim state. The ingestion-time
rule covers every runner fast-fallback path: dead gateway, over-budget
request, gateway error, and give-up deadline. A rule on the two
originally named triggers left the game playing on random draws with no
indicator.

Fallback answers draw from two agent-opaque sources
(`harness-td/006 R10`). The module-side timeout draws from the hidden
chain. The runner-side fallback draws from the host CSPRNG. The runner
has no wire path to the chain by design. Public answer rows carry
`source` and the answering `model`, so the degraded steady state stays
visible in the data.

### Queue timing: TTL, dispatch, and the register

`DECIDE_TTL_SECS` is 30. The single value carries three duties
(`harness-td/006 D3`, R8): the digest dedup window, the reap horizon for
orphan request rows (a removed module or an integrity restart), and the
lifetime of a late answer. The TTL is strictly longer than the 10 s
frame timeout, so a live frame's request always survives.

Dispatch is at-most-once (`harness-td/006 R7`). `pending_jobs` marks
rows dispatched when it drains them. A runner crash between drain and
submit loses that answer. The frame times out to a fallback draw, the
chip lights, and the frame's re-ask self-heals. At-least-once redelivery
is rejected as more machinery for a path the degradation contract
already owns. Each job's give-up clock starts at its own dispatch, so a
serial drain cannot strand tail jobs on a shared clock
(`harness-td/006 R12`).

`value.decision` is one last-writer-wins register per module
(`harness-td/006 R8`). Two `decide.score` nodes in one program share it,
matching the `target_mode` precedent. A program that needs two scores
must consume the first before the second asks.

## The client

`htd-web/` is the post-cutover SPA: a foldkit shell (`foldkit` 0.171.0)
over a TinyBase game database (`tinybase` 10.1.0), styled with UnoCSS
(`preset-wind3`), Effect fibers for every process, and the `spacetimedb`
SDK at 2.16.3. The product SPA lives directly under `htd-web/src/` —
`index.html` boots `src/entry.ts` and the product build emits
`index.html` only. A second, development-only Foldkit entry lives in
`htd-web/editor-playground/`; it mounts the incumbent editor core without
the shell, game database, or server, and builds to `dist-editor/`. It is a
test bench, not the read-only product target. The generated bindings in
`src/module_bindings/` follow the regenerate
steps in the root README; they keep the base TypeScript flags under
`tsconfig.bindings.json`, while the strict flags
(`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) gate the
hand-written code through `tsconfig.json`.

The design target is read-only: the browser shows the board, the inspector and the journal. The incumbent code still carries the editor and play mode described below; those are implementation history, not the target. The editor playground is the development exception: it exists to exercise that editor core in isolation, not to restore editing in the product SPA. Agent loads arrive through public reducers. The proposed journal needs module-written action rows and a `post_journal` reducer for prose; neither ships today.

### The process model

The shell is one foldkit program (`src/entry.ts`, `src/main.ts`). Its
model holds shell state and the HUD summary only — connection status,
mode, selection, push state, banner, toast, veil. The game world lives
in the game database outside the model (`harness-td/008 D2`). Three
kinds of process hang off the shell, each a scoped Effect fiber or
stream inside its mount, resource, or subscription — no bare timers,
nothing outlives its owner (`harness-td/008 D2`):

- **The connection** is a managed resource (`src/shell/connection.ts`)
  owning the SDK connection's lifetime only: connect at the start,
  disconnect at the stop, the SDK's automatic reconnect stays on, no
  hand-rolled backoff (`harness-td/008 D17`). Its event bindings land on
  the handlers; a failed first connection or a terminal ending (identity
  change, protocol close) is `CannotReach` — reload is the remedy —
  while retrying endings stay transport-stale under the veil
  (`harness-td/008 R6`, R11).
- **The arena** runs the frame loop. Spectate mounts the full stage
  (`src/views/stage.ts`); play swaps the whole wrapper for the workspace
  and mounts a live miniature with its compact profile
  (`src/views/workspace.ts`) — the keyed swap unmounts the stage arena
  (`harness-td/008 R15a`). The capture rig's `?both=1` stress boot keeps
  both mounted, DEV-only. The arena never writes the store.
- **The editor** is a mount stream that owns the program draft
  (`src/editor/mount.ts`). Validation never leaves it: invalid drafts
  flag the rail locally and never emit. Shell-to-process state rides
  element commands into a queue the mount's stream consumes — foldkit
  props are captured at mount and never refreshed
  (`harness-td/008 R7`).

One writer rule: the store and the handlers are created exactly once at
entry start, outside every scope; the connection binds SDK events onto
them; nothing else registers (`harness-td/008 R8`). A defect in a
process is caught by its own loop, emits one `ProcessDied { name }`, and
the shell names the dead process on the plate — no auto-restart, reload
is the remedy (`harness-td/008 R4`).

### The game database and its codec

The game database is a TinyBase store treated as a real in-memory
database (`src/game/db/store.ts`, `harness-td/008 D5`). The boundary
codec (`src/game/db/codec.ts`) encodes the module's scalars into cells:
u64 and bigint ids as decimal strings, binary identities as hex.
Decoding restores the binding's type, and byte equality is the test.
Each burst of SDK row callbacks applies as one TinyBase transaction:
it opens on the first callback of a burst and closes on the microtask
after the last — the burst boundary is synchronous, no `await` between
begin and close (`harness-td/008 R9`). The derived tables (motion
segments, the event ring) write in the same transaction as the rows,
and a derived row dies in the same transaction as its entity. A handler
that throws rolls the transaction back; the burst is dropped, counted,
and reported while the connection stays. The event log is a ring,
capped at write, kept for the wave. The handlers are the only writers
(`harness-td/008 D2`); the change feed (`src/shell/feed.ts`) is the
listener surface and filters empty and rolled-back transactions
(`harness-td/008 R9`). Frame positions are a transient — never stored.

### The motion view

Rows arrive at 20 Hz; the arena draws at 60 fps. Each moving entity
carries a synced target and a persistent motion segment: start, target,
and the server-measured span between the two samples
(`src/game/projections/frame.ts`, `harness-td/008 D6`). Segments play
back to back on the frame clock. A segment that starts after the
previous one ended is a hold; the next segment shortens by a slew token
to recover part of a hold. The render sits at least one sample behind
the newest row: no server/client clock mapping exists and there is no
extrapolation. The tick rate comes from the Rust mirror
(`rust_snapshot.json`), never a client constant. The resume beat is the
shell's: `markApplied()` runs inside the SDK's applied event
(`harness-td/008 R5`), the applied batch lands silently, and the
arrival banner states the wave, the roll, and the restarts on the first
summary after it.

### The arena and its FX

The arena stays on Canvas 2D with a hand-written FX module — light,
impact feedback, particles (`src/arena/fx/`, `harness-td/008 D4`); no
game engine. The thesis (`harness-td/008 R13`): the tarmac window, where
hostile against ours, healthy against dying, and about to hit read in
one glance — bearing and distance radiating from the tower, and every
kill pays where the eye already is, carried by the Board's income and
kill counters. The FX reads positions and timing only: the server
exposes no kill attribution, so impact feedback is a synthesis —
presence then absence, contact then loss — and nothing claims a damage
type the client cannot know (`harness-td/008 R10`). Reduced motion gates
the particles and marks. The glyph contract carries: archetype as vertex
count, the heading nose tick, health as arc length, the shield as a
double outline (`harness-td/008 D8`). The perf gate is the p95 of
advance+render at 200 seeded entities, budget 8 ms, Chrome-gated with
Firefox rows printed with their environment (`harness-td/008 R14`).

### The incumbent editor process

The incumbent editor is the workspace behind the Board's retired gate
(`harness-td/008 D13`): graph, palette, library, controls, status, a
compact Board strip, and the live miniature. The mount stream owns the
draft; the model holds none of it. Validation stays inside the editor
(`src/editor/validate.ts`): the local pre-checks mirror `compile.rs`'s
codes — the value-cycle DFS included — so the editor flags exactly what
the server would before the round trip. A valid edit emits
`ProgramChanged` once; the shell debounces, then pushes through its
`PushProgram` command. The rail's states are the honest set: idle,
pushing…, live ✓, refused, danger (`harness-td/008 W4`). A refusal
renders with its `E_*` code and holds until the next attempt. The
library persists in localStorage and re-checks the `version` field on
load, refusing stale shapes. The oracle consult cost renders on decide
palette entries.

### The tests

vitest runs two projects (`htd-web/vite.config.ts`,
`harness-td/008 D12`, R2): `app` — `src/**/*.test.ts` under happy-dom
with foldkit's setup, story tests driving `update` and scene tests
driving the rendered view, beside the code they test — and `node` —
`tests/`, the fs/json pins: the refusal surface
(`tests/refusals.test.ts`), the Rust snapshot pins
(`tests/rust-snapshot.test.ts`), and the bindings surface scan
(`tests/bindings.test.ts`). A build-time guard
(`src/uno-safelist.test.ts`) proves every class name composed at run
time joins the UnoCSS safelist. Clocks are injected; no test sleeps.
The gates: `pnpm test`, `pnpm run build`, `tsc -p tsconfig.json
--noEmit`, `tsc -p tsconfig.bindings.json --noEmit`, and
`biome check .` — all through `mise exec -- pnpm exec` where R1 applies.

### The mirror snapshot

The client needs the module's public vocabulary: node catalogue, caps,
tuning constants, refusal codes. That mirror is generated, not
hand-copied: `HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot`
re-emits `htd-web/src/rust_snapshot.json` from the Rust tree, and a
source-scan test proves the snapshot's refusal codes cover every `E_*`
literal in the tree (`harness-td/002 R30`). It is a cargo test, not
`build.rs`, because the wasm target and a write outside `OUT_DIR` rule
build.rs out. The discipline: touch the module's public surface,
re-emit the snapshot, commit both together (`htd-spacetime/README.md`).

### The pipe

The client hardcodes `<origin>/stdb/` and never branches on
environment. Dev gets the same-origin shape through the vite proxy to
`:8080` (`htd-web/vite.config.ts`, `harness-td/002 R24`), so dev and
prod run one code path.

## The debts

Open debts, as ruled and recorded:

1. **Keepout camping.** Camping the module keepout ring is a degenerate
   dominant strategy. Enemies damaging modules is the next-pass design
   change (panel 1, Zach seat). The keepout policy lives solely in
   `htd-spacetime/src/geom.rs` (`harness-td/002 R17`).
2. **Owner keys / master tenancy.** The world keys on the module's
   database identity (`harness-td/002 R11`). A real master needs a
   sender-keyed schema plus issuance reducers beyond that identity.
   This pass ships the open door on purpose: any identity may push,
   and no sender enforcement exists (P3 volley, assumption-auditor
   seat).
3. **Program attribution.** Nothing records which identity pushed the
   program a module runs. A master-model seam, deferred with debt
   (panel 1, Zach seat).
4. **Recompile cache.** Programs recompile per tick on the hot path.
   A per-tick recompile cache is deferred as master-scale perf debt
   (P3 volley, premortem seat).
5. **rt.error persistence.** Interpreter runtime errors are not
   persisted — no error column exists, so clients cannot see them.
   The eval cap is unreachable for valid programs, so the invisible
   error class is narrow (P3 round-2 re-check).
6. **Refusal-order documentation.** Deterministic refusal ordering
   landed at P3. The vocabulary doc was booked for P8 and is now this
   document plus `htd-web/src/rust_snapshot.json` (P3 volley,
   premortem seat).
