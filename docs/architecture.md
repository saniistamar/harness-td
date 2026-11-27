# harness-td architecture

The design record for the sprite appliance. Ground truth is the code
at the cited paths and the decisions stated here. Decision IDs kept in
the text are historical labels from the design round; this document is
the local authority. Sketches in `slides/` illustrate it and never
override it. Another repo's record is not required to read this one.

## Design status

The appliance, the hidden stream, the oracle, hot swap and the
read-only client are built. The 014 ruleset is the design target and is
not built: data enemies with authored hitboxes, premade squads,
point-budget waves, the wave AI, one global energy pool, the tech tree,
weapon nodes, the one wallet, the journal rows, the tech-tree screen,
and the two development showcases (`harness-td/014 D1`–D10, with the
energy pool corrected in `harness-td/015 D1`).

Where the code below differs from this document, the code is
implementation history and the target is the decision. The appliance
and security sections remain settled. The 014 sections are proposed
until code lands; the sketches in `slides/` are the illustrations that
led them.

The label is **agentic incremental tower defense**. Incremental here
means the run-scoped tree and the wave ladder, not idle accrual. The
world freezes when unwatched; there is no offline progress; returning
resumes the same lane. The run horizon — a wall, a plateau, or a reset
that carries something — is an open decision, recorded in § The debts.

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

### Supervision and recovery

The sprite has no systemd and no docker. The frontman is a sprite-env
service; its restart is a re-run of `setup-sprite.sh`. After a `kill -9`,
`ssh` may keep reporting the service `running` with a dead pid; that
stale record suppresses the proxy's auto-start-on-request until the next
run. SpacetimeDB runs as a raw daemon and has no restart rung between
script runs. Recovery is human-supervised. The accepted demo risk is a
frozen board until the operator re-runs the script (`harness-td/014
D10`).

`/health` answers for the frontman only. It does not probe the database;
a dead module or daemon leaves the frontman healthy-looking while
`/stdb` requests fail. A database probe or a separate rung is a debt,
not a decision.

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
enemies, projectiles, beams, and oracle answers. The 014 target adds
the enemy catalog, the squad catalog, the tech tree, the journal rows
and one execution-state row per module as public tables
(`harness-td/014 D1`, D2, D4, D8). The execution-state row carries the
live node id and the weapon family in force; the tick reducer writes it
only on change. It is the live branch's source. The journal's load row
carries the sender identity as `loaded_by`; it is attribution, not
authorization. The catalogs are authored data, not per-world state; the
tree is per-world; the journal is per-world and append-only.
Projectile and beam rows carry the weapon family id of the firing node.
Three tables are private (`htd-spacetime/src/tables.rs`): `rng_secrets`
holds the hidden chain key and the digest salt, `decide_requests` holds
the oracle queue, and `system_auth` holds the claim row. The TS codegen
filters private tables. The generator still emits their row types, so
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

In the 014 ruleset the chain also supplies the wave AI's tie-break and a
per-attempt nonce (`harness-td/014 D1`). The AI's composition is
defense-aware and deterministic; the chain varies the bearings and the
choice among the top band, so an unchanged defense does not replay an
identical attempt. The composition is not a chain draw: a precomputed
run cannot know which squads the AI will buy.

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
a wire. Tick costs and energy costs live in the registry as data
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

The 014 extensions (`harness-td/014` D5; `harness-td/015` D1):

- **`value.if` is a value-level select.** It takes a bool and two values
  and returns one. It does not branch the flow; it lets a program choose
  a value without a second flow path.
- **Weapons are value nodes.** `weapon.beam`, `weapon.bullet`,
  `weapon.wave` and `weapon.grenade` each output a weapon descriptor and
  carry their own energy cost. `flow.fire` has a `weapon` input port;
  the projectile enum field retires. A program switches weapons with one
  fire node by wiring `value.if` into that port.
- **`value.target_tag` is the companion node.** `value.if` needs a bool
  from the world (for example, the target carries a shield tag). The
  current registry's bool outputs are comparisons; `value.target_tag`
  ships with `value.if` so the switch story has a source. It is a
  proposed registry entry with a cost, not a deck-only drawing.
- **Energy is one world pool.** Energy is a complexity cap: it limits
  the total node draw across all loaded programs, paid at load, not per
  execution. Every node carries an energy cost. A
  module's draw is the sum of its program's node costs; live usage is the
  sum over live modules and allocation is live usage plus staged
  reservations. The tech tree raises the shared cap. A load is measured
  with the candidate in place — allocation, less the target module's
  reservation, plus the candidate's draw — and refuses with `E_ENERGY`
  over the cap; the old program keeps running. A staged load reserves its
  candidate draw until the swap. Removing a module or clearing its
  program frees the draw. The 256-node ceiling stays as a per-program
  safety rail; energy is the design budget.
- **The tech tree gates node types.** A registry entry names the tree
  node that unlocks it. Improved variants are separate entries with a
  higher energy cost and a better tick/damage profile. A program may use
  only unlocked types. The tree is data; the agent queries it and the
  browser reads it.
- **The catalogs are data.** Enemy records, squad records, weapon
  entries and the tech tree all live in the registry's data home, not in
  `match` arms. They are the public vocabulary; the client mirrors them
  through the snapshot (see § The mirror snapshot).

The value pipeline and the target policy are the 016 contract
(`harness-td/016` D1–D12):

- **Values are lazy and tick-free.** A value node is a pure function
  evaluated at the consuming flow node's entry, memoized within the
  capture. Value evaluation pays no ticks.
- **`flow.target` is a 1-tick policy node.** It is module
  configuration, not world state: it sets how the module's world-pulling
  value nodes select the enemy. Modes are `nearest`, `strongest` and
  `advanced`, and ties break to the lower enemy id. The mode persists
  with the module, and a hot swap resets it to `nearest`.
- **`flow.fire` shoots along the heading.** It carries a weapon input
  and no target input. The aiming policy lives in `flow.target`.
- **`flow.rotate` is relative and constant.** It spends 6 ticks at any
  angle, a zero delta included.
- **`value.lead` takes a weapon.** The weapon descriptor carries
  `lead: direct | speed | none`; the `projectile` field retires from the
  fire node and the lead node.
- **`value.target_tag` returns a bool.** The language owns the tag
  enum. The enemy catalog's tags are a subset, and the node's tag field
  options are the language's `Tag` variants.
- **`value.if` is typed and eager.** The two branches share one value
  type — number, bool or weapon — and a mismatch refuses at compile.
  Both branches evaluate at the capture, and both wired branches count
  toward the load-time allocation.
- **A no-target read is defined.** When the policy selects no enemy,
  bearing and lead return the current heading; distance returns
  infinity, so range gates read false; `target_tag` returns false.
  `flow.fire` still shoots along the heading.
- **The policy is player-visible, AI-blind.** `target_mode` rides the
  module query and the inspector; `DefenseProfile` does not carry it. A
  dynamic mode change is a flow decision: `flow.if` routes between
  separate `flow.target` nodes, one per mode.
- **The snapshot seam is accepted.** The editor derives the captured
  cone from the program graph and the execution-state row. No per-tick
  value trace ships.

Caps and discipline:

- 256 nodes max (`MAX_NODES`, `htd-spacetime/src/language/types.rs`);
  over the cap refuses with `E_TOO_LARGE`
  (`htd-spacetime/src/language/compile.rs`).
- 64 KiB payload max at `push_program`
  (`MAX_PROGRAM_BYTES`, `htd-spacetime/src/reducers.rs`), checked
  before parse.
- A load that would put live usage plus staged reservations over the
  energy cap refuses with `E_ENERGY`; the old program keeps running. The
  refusal carries the measured allocation and the shared cap.
- `compile.rs` is the validation authority. Refusals carry structured
  `E_*` codes in deterministic order. A refused load leaves the old
  program running.
- Clearing is an armed idiom: an empty or start-only program is valid,
  so the editor arms a two-push danger state before a clear commits
  (`harness-td/002 R26`, refined in the P5 fix round).

Hot swap works by node identity. `push_program` validates, stages the
program in the module row's `pending_json`, and the next tick swaps it
in. A staged load holds its candidate draw as the module's reservation
until the swap, so a second load cannot spend the same headroom; a
replacement releases the old reservation and takes the new one. The
interpreter frame carries by node id: same id and type keeps
the in-flight frame. A vanished or retyped node restarts the program
at `start` (`prototype/README.md`, the spec). A hot swap also resets the
module's `target_mode` to `nearest` (`harness-td/016 D2`). Behavior
changes at the
next tick; the next spawn slot's AI read sees the new program.

### The sandbox boundary

Value nodes evaluate per capture, with memoization and a hard budget.
The capture is tick-free by contract: values evaluate lazily at the
consuming flow node's entry, and energy is a load cost paid once against
the shared cap, not a per-execution spend (`harness-td/016 D1`,
`harness-td/015 D1`).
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

The 014 ruleset replaces the fixed curve (`harness-td/014 D1`). A wave
is a public point budget `P(w)`, a slot count `S(w)`, and a cadence `X`.
The lane fires one slot every `X` seconds; one slot buys one premade
squad from the catalog. Difficulty is the budget and the slot count;
variety is the squad catalog. Enemy HP and speed are catalog values;
the wave does not scale them.

The enemy is a record (`harness-td/014 D2`): id, glyph, authored
hitbox polygons, hp, speed, leak, bounty, point cost and tags. The sim
tests the hitbox; the renderer draws the same outline. A shield's front
arc is the first tactical hitbox. The catalog is public: the agent
queries it, the wave AI reads it, the browser draws it.

The squad is a record (`harness-td/014 D1`): id, name, point cost,
members (enemy id, formation offset, delay) and profile tags. Cost is
member points plus a formation premium. One slot spawns one squad. The
AI chooses from the catalog, never individual enemies.

The wave AI (`harness-td/014 D1`, D8):

- It reads a typed `DefenseProfile` built from public state: module
  count, weapon families, peak energy, module cap, recent leaks and
  kills, integrity and node types. `target_mode` is not a profile
  feature: the AI reads the defense's shape, never the aiming policy
  (`harness-td/016 D9`).
- It scores the affordable squads by profile tags.
- It picks among the top band; the hidden chain breaks the tie and sets
  the bearing.
- It reveals the squad and a structured reason row after the spawn: the
  squad id plus the `DefenseProfile` feature the choice exploited (for
  example `beam-heavy`). The tag is the defense read, not the squad's
  own profile. The profiles are public; the scoring weights are not.
- It never receives a journal, program or prompt handle. It is
  constructed unaware of the agent. A mid-wave load changes the next
  slot's read.

Termination and retry:

- A slot with no affordable squad is spent empty; leftover budget is
  lost. The wave ends when every slot is spent and the field clears. A
  catalog is valid only if every authored wave's `P(w)` is at least
  `S(w) × cheapest squad`; a validation test pins that invariant.
- A tower death restores the wave-boundary snapshot: wallet, module
  placements, loaded programs and tech-tree purchases. The snapshot is
  captured at the wave boundary, after the previous field clears and
  before the first slot; it includes each module's `program_json` and
  `pending_json`. `highest_wave`, kills and `restarts` persist. The
  attempt's bounty is forfeited. The wave restarts at slot 0 with the
  same `P` and `S`.
- A per-attempt hidden nonce varies tie-breaks and bearings, so an
  unchanged defense does not replay an identical attempt.
- The fixed 1200-tick timer, boundary jitters, named events and the
  elite flag retire. Their variety moves into squad profiles.
- Boot credits are 30. Placement costs 10·2^count; `flow.move` charges
  1+⌊(wave−1)/3⌋ floored at held credits. A misplaced module can be
  moved for that price; removal refunds nothing.
- The sketch uses a 5 s slot cadence. The final `X` is a balance
  constant; a wave's spawn span is `S(w) × X` plus the time to clear.
- Kill pay rises with the wave: base bounty × (1 + ⌊(wave−1)/2⌋).
  Bounty roughly tracks point cost (1 credit per 2 points, rounded up),
  so the AI's squad choice does not set the income rate.
- The intended first session: boot 30 credits, two placements, the
  first tree tier around wave 3–5. The tree is the mid-game ladder, not
  a per-wave purchase.

Pause and reset: a wall gap over 5 s (`PAUSE_GAP_SECS`) is a sprite
pause. The resumed wave keeps its budget, slot count and spent slots;
no slot is replayed and no catch-up burst runs. `world.pause_skips`
counts the skipped ticks (`harness-td/002 R18`). `reset_world` restores
boot state and keeps the hidden-chain key and the id counters. The
chain advances, so a reset world never replays bearings, and it never
reuses ids (`harness-td/002 R19`, `harness-td/006 D1`).

The journal records the loop: load accepted or refused, a leak, a
purchase, a tower death, a wave restart, and the AI reason row. Agent
prose arrives through `post_journal`. The board's energy counter is
allocation against the shared cap — live draws plus staged reservations
— and peak energy is that allocation's peak. The inspector carries each
module's draw and the shared meter.

### The scorecard contract

The scorecard pins six programs × eight situations as cargo tests
(`htd-spacetime/src/scorecard.rs`, `harness-td/014 D1`). The 014
situations are squads: swarm, shield wall, pincer, tank column, elite
escort, fast, saturation and mixed. The programs are beam, bullet,
wave, grenade, mixed and boot. The folds are the proof:

- beam folds to shield wall;
- bullet folds to swarm;
- wave folds to tank column;
- grenade folds to fast;
- mixed holds most, but both wired weapon nodes draw energy even when
  one branch is idle, so breadth competes with depth and every other
  module for headroom;
- boot leaks by design.

The pins are bounds, not exact zeros. The harness is a test contract,
not a spectator score. The live client does not subscribe to shots or
hits; impact effects remain a synthesis from rows and timing
(`harness-td/008 R10`). A post-wave score panel is proposed and its
producing rows do not exist yet. A retune that shifts a pin must re-pin
it deliberately. The matrix is not a multi-module measurement; the
module-cap branch has no score axis yet (see § The debts).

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

## The player API

The agent is a player outside the system (`harness-td/014 D8`). It calls
public queries and public actions; the world holds no agent runtime and
reads no transcript. The same public rows the browser reads answer the
queries.

Queries:

- **World and wave** — budget, slot count, spent slots, integrity,
  credits, highest wave, restarts, next slot.
- **Modules and programs** — the roster, each program in force, each
  pending load, the shared energy cap and allocation, each module's draw
  and reservation, each module's `target_mode`, and each module's
  execution state (live node id,
  weapon family in force).
- **Catalogs** — enemies with hitboxes and point costs, squads with
  profiles and costs, weapon families and variants.
- **Tech tree** — owned, available and locked nodes with costs.
- **Journal** — system rows, agent prose, AI reason rows, and the
  `loaded_by` identity on a load row.
- **Scorecard** — the harness, not a live score.

Actions:

- **Load a program** — the payload, the target module, the measured
  allocation; a refusal leaves the old program. An accepted load records
  the sender as `loaded_by`; it is attribution, not authorization.
- **Place, remove or move a module** — the position and the credit
  cost; a refusal debits nothing.
- **Buy a tech-tree node** — the node id; a refusal debits nothing.
- **Post journal prose** — short, attributable, capped.

Errors are data: `E_*` codes and measured values. A valid load stages
and applies at the next tick; the next slot's AI read sees it. The
public door is single-tenant: any identity may act, and owner keys are
debt 2. The API is a player surface, not an authorization model. The
wave AI receives a typed `DefenseProfile`, not a journal or program
handle.

## The client

`htd-web/` is the post-cutover SPA: a foldkit shell (`foldkit` 0.171.0)
over a TinyBase game database (`tinybase` 10.1.0), styled with UnoCSS
(`preset-wind3`), Effect fibers for every process, and the `spacetimedb`
SDK at 2.16.3. The product SPA lives directly under `htd-web/src/` —
`index.html` boots `src/entry.ts` and the product build emits
`index.html` only. A second, development-only Foldkit entry lives in
`htd-web/editor-playground/`; it mounts the incumbent editor core without
the shell, game database, or server, and builds to `dist-editor/`. It is
the incumbent bench. The 014 target replaces it with two development
showcases: `htd-web/showcases/arena` (a scripted battle) and
`htd-web/showcases/canvas` (a read-only program gallery). Both import the
shared arena and editor libs; the canvas showcase never mounts an arena
(`harness-td/014 D6`). The generated bindings in
`src/module_bindings/` follow the regenerate
steps in the root README; they keep the base TypeScript flags under
`tsconfig.bindings.json`, while the strict flags
(`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) gate the
hand-written code through `tsconfig.json`.

The design target is read-only: the browser shows the board, the
journal, the tech tree and the inspector (the read-only canvas). The
incumbent code still carries the editor and play mode described below;
those are implementation history, not the target. Agent loads arrive
through public reducers. The journal and the tech tree need
module-written rows and a `post_journal` reducer for prose; neither
ships today. The board's wave lane replaces the fixed 1200-tick dial;
the lane is the same dial cropped as arena bearing, board track and
journal ruler (`harness-td/014 D9`).

### The process model

The shell is one foldkit program (`src/entry.ts`, `src/main.ts`). Its
model holds shell state and the HUD summary only — connection status,
mode, selection, push state, banner, toast, veil. The game world lives
in the game database outside the model (`harness-td/008 D2`). Three
processes and two views hang off the shell, each process a scoped Effect
fiber or stream inside its mount, resource, or subscription — no bare
timers, nothing outlives its owner (`harness-td/008 D2`):

- **The connection** is a managed resource (`src/shell/connection.ts`)
  owning the SDK connection's lifetime only: connect at the start,
  disconnect at the stop, the SDK's automatic reconnect stays on, no
  hand-rolled backoff (`harness-td/008 D17`). Its event bindings land on
  the handlers; a failed first connection or a terminal ending (identity
  change, protocol close) is `CannotReach` — reload is the remedy —
  while retrying endings stay transport-stale under the veil
  (`harness-td/008 R6`, R11).
- **The arena** runs the frame loop. The product mounts the full stage
  (`src/views/stage.ts`). The arena showcase mounts the same stage with
  a scripted world and no connection (`harness-td/014 D6`). The play
  mode and its live miniature are implementation history, not the
  target. The arena never writes the store.
- **The canvas** is the editor core mounted read-only. The product
  inspector mounts it with no draft ownership and no write path. The
  canvas showcase mounts it at three crops (`harness-td/014 D6`). The
  incumbent editor's draft and validation stream
  (`src/editor/mount.ts`) is implementation history; the read-only
  mount does not emit a load.
- **The tech tree** is a view over the game database, not a process. It
  reads owned, available and locked rows and renders the shape states
  (`harness-td/014 D4`). No purchase control exists in the browser.
- **The journal** is a view over the journal rows and the agent prose.
  It interleaves system, AI and agent rows by slot; no transcript is
  read (`harness-td/012 D2`, `harness-td/014 D1`).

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

The 014 target adds the catalog tables (enemies, squads, weapons), the
tech tree and the journal to the same codec. Catalogs are authored data
with stable ids; the tree is per-world; journal rows are append-only.
The board derives peak energy and the last AI reason from the rows. The
codec's byte equality test covers the new scalar shapes before any
screen trusts them (`harness-td/014 D1`, D2, D4, D8).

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
kill counters. The FX reads positions, timing and the weapon family only:
the server exposes no kill attribution, so impact feedback is a synthesis
— presence then absence, contact then loss — and nothing claims a damage
type the client cannot know. `008 R10` is amended to "positions, timing
and weapon family; still no kill attribution." Reduced motion drops the
particles and keeps the marks. The glyph contract carries: archetype as
vertex count, the heading nose tick, health as arc length, the shield as
a double outline (`harness-td/008 D8`). The perf gate is the p95 of
advance+render at 200 seeded entities, budget 8 ms, Chrome-gated with
Firefox rows printed with their environment (`harness-td/008 R14`). The
014 catalog re-pins the gate at the saturation squad's worst slot before
any screen ships.

The 014 target adds four weapon marks (`harness-td/014 D5`, D6): a beam
line with an impact mark, a bullet tracer, an expanding wave cone and a
grenade arc with a cluster burst. Projectile and beam rows carry the
weapon family id of the firing node; that field is what lets the
renderer choose the mark. The shield's authored front arc reads on the
enemy glyph. The live renderer draws solid strokes with a minimum 1.5 px
at the inspector and canvas crops, and is DPR-aware; the board strip is
a showcase crop. The dashed guides in the sketches are construction
marks, not live strokes. The sim reads the authored hitbox; the live
renderer draws the glyph, not the dashed hitbox. A debug overlay may
show the hitbox; the product does not. Motion tokens sit beside the
palette tokens: hold 120 ms, slew 80 ms, flash 90 ms; reduced motion
keeps the marks and drops the particles. The board's integrity ring
takes the danger band; the shield glyph shares the ivory stroke.

### The canvas lib and the incumbent editor

The editor core is the canvas lib (`harness-td/014 D6`). The product
inspector mounts it read-only; the canvas showcase mounts it at the
board-strip, inspector and full-canvas crops; it never mounts an arena.
The current editor playground is the incumbent bench. The write path
below is implementation history.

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

The execution highlight is the one live-reading affordance
(`harness-td/016 D12`): when a flow node executes, the editor
highlights the value cone it pulled at entry. The direct inputs render
brightest, and the upstream cone dims with distance. Captured values
render for the duration of the highlight. `value.if` highlights both
branches and marks the selected one.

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

The 014 target adds tests before the screens ship: catalog shape pins
for enemies, squads and weapons; the feasibility check that every
wave's `P(w)` covers `S(w) × cheapest squad`; `E_ENERGY` and
`E_MODULE_CAP` refusal rows; the tech-tree prerequisite graph; journal
row ordering and `loaded_by`; the execution-state row and the weapon
family on projectile/beam rows; the wave-AI `DefenseProfile` input; a
per-family/per-pair dominance test; and a `value.if` switch scenario
(`harness-td/014 D1`–D8).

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

The 014 catalogs (enemies, squads, weapons), the tech tree and the
balance constants join the snapshot (`harness-td/014 D1`–D5). They are
the single data home; the decks' numbers are sketches. A catalog or
constant change re-emits the snapshot and commits both together. The
agent queries the same snapshot the browser reads.

At runtime the module's published tables win; the snapshot is the
client's compile-time vocabulary, and a table/snapshot mismatch is a
deploy error, not a merge. Only the refusal codes are test-frozen today;
the catalogs need the same source-scan guard, plus the feasibility test
that every wave's `P(w)` covers `S(w) × cheapest squad`. The commit
discipline covers the source tree, not a half-deployed appliance.

### The pipe

The client hardcodes `<origin>/stdb/` and never branches on
environment. Dev gets the same-origin shape through the vite proxy to
`:8080` (`htd-web/vite.config.ts`, `harness-td/002 R24`), so dev and
prod run one code path.

## The debts

Open debts, as ruled and recorded:

1. **Keepout camping.** Camping the module keepout ring is a degenerate
   dominant strategy. The 014 wave AI can pressure it with pincer and
   saturation squads, but enemies still never target modules. The
   keepout policy lives solely in `htd-spacetime/src/geom.rs`
   (`harness-td/002 R17`).
2. **Owner keys / master tenancy.** The world keys on the module's
   database identity (`harness-td/002 R11`). The 014 one wallet makes
   the open door sharper: any identity on the public door may load,
   place, move, buy and post. A real master needs a sender-keyed schema
   plus issuance reducers. The player API is a player surface, not an
   authorization model (`harness-td/014 D8`).
3. **Program attribution.** Nothing records which identity loaded the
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
7. **The 014 ruleset is unbuilt.** Data enemies, squads, point-budget
   waves, the wave AI, energy, the tech tree, weapon nodes, the one
   wallet, the journal rows, the tech-tree screen and the showcases are
   the target. The code still runs the 002/006 ruleset
   (`harness-td/014 D1`–D10).
8. **The design data home exists; the runtime cutover is open.** The
   authored enemy, squad, weapon, tech-tree and balance records live in
   `htd-kernel/`; the generator emits `content.json` and its schema, and
   the decks and client read the artifact. The stdb still owns the enemy
   stats in `world.rs` and the runtime node catalog in `registry.rs`;
   the first implementation derives them from the kernel and re-emits
   the snapshot (`harness-td/017 D1`, D10, D14).
9. **The wave AI's input seam is a design, not an enforcement.** The
   typed `DefenseProfile` is the intended boundary; nothing yet prevents
   a future edit from reading the journal or a program row
   (`harness-td/014 D8`).
10. **The showcases and the lib extraction are unbuilt.** The arena and
    canvas libs exist as product modules; the two dev showcases and the
    shared imports are the target (`harness-td/014 D6`).
11. **The run has no horizon or recovery rung.** The tree and the caps
    are finite, the budget climbs, and a dead-end build has no refund
    except `reset_world`. What the run converges to, and what a reset
    carries, is an open question, not a decision.
12. **Measurement is narrow.** The scorecard measures one program ×
    squads; the module-cap axis (several cheap programs vs one mixed
    program) has no score. Post-wave score rows are proposed and
    unbuilt. The agent's decision cadence between slots is unmeasured.
13. **Host supervision is human.** The frontman restarts by re-running
    `setup-sprite.sh`; SpacetimeDB has no restart rung; `/health` probes
    only the frontman. The accepted demo risk is a frozen board until
    the operator acts (`harness-td/014 D10`). A database probe or a
    daemon service is a later decision.
14. **Attribution is not authorization.** An accepted load records
    `loaded_by`, and the board names it. The public door is still
    single-tenant: any identity may act. The row makes authorship
    legible; it does not make it secure.
15. **Catalog feasibility and precedence need guards.** Every wave's
    `P(w)` must cover `S(w) × cheapest squad`, and the runtime tables
    must match the snapshot. Both are tests, not conventions, before the
    catalogs ship.
16. **The live branch and weapon marks need wire rows.** Execution
    state (live node id, weapon family) and the weapon family on
    projectile/beam rows are the source for the inspector's live branch
    and the four marks. They are proposed tables/fields, not built.
17. **The authoring desk is gone.** The browser write path is retired,
    the canvas showcase is read-only, and the agent's steering surface
    is outside this repo and undecided. Hand-written JSON against
    `push-program.mjs` is the only authoring path in the repository.
18. **Dominance is not measured.** The scorecard pins folds, not a
    per-family or per-pair dominance test, and it has no cell for the
    `value.if` switch under an adapting AI. A wave+grenade pair could
    still solve the game if the scoring weights are weak. A dominance
    test and a switch scenario are the next harness work.
