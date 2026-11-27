# harness-td architecture

The design record for the sprite appliance. Ground truth is the code
at the cited paths and the decisions stated here. Decision IDs kept in
the text are historical labels from the design round; this document is
the local authority. Sketches in `slides/` illustrate it and never
override it. Another repo's record is not required to read this one.

## Design status

The appliance, the hidden stream, the oracle, hot swap and the
read-only client are built. The 014 ruleset is built in its 019 form
(`harness-td/014 D1`–D10, the energy pool corrected in `harness-td/015
D1`, the revisions ruled in `harness-td/019 D1`–D8): the data home
(`data/game/` with the hand-written schema under `data/schema/` as the
shape authority), data enemies with authored hitboxes, premade squads,
the boundary plan over slot cooldowns, the flat economy with the
repriced tree and the cap ladders, the energy pool with reservations,
`flow.target` and the weapon value nodes, the endless run with the
stopwatch and the per-wave splits, the two-voice journal, the
code-constants snapshot, and the two development showcases.

Where the code below differs from this document, the code is
implementation history and the target is the decision. The appliance
and security sections remain settled; the model sections state the
running code. The sketches in `slides/` illustrate this record and
never override it.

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

Clients subscribe to the public tables: the world, the wave row,
modules, enemies, projectiles, beams, the run row and its splits, the
journal, and the catalog tables (`harness-td/019 P5.4`). The catalog
tables are the public read surface over `data/game/` — one table per
collection, one `(id, json)` row per record (`harness-td/019 R49`).
The wave row carries the budget, the slot count and each slot's next
ready tick (`slot_ready`) for the board's marks; the marks say when a
spawn can happen, never what. The plan itself is hidden in a private
`wave_plans` row per wave — the ordered spawns, the nonce, the boundary
tick and the fired count — and a fired spawn becomes a public
`wave_spawns` row in fire order. A death re-plan retires the dead
attempt's spawn rows, and each clear prunes the plan and spawn rows to
the last 20 waves (`harness-td/019 R17`, R27, R34). The journal is
per-world, append-only and capped at 256 rows, oldest dropped
(`harness-td/019 D6`, R51). The execution-state row per module carries
the live node id and the weapon family in force; the tick reducer
writes it only on change. It is the live branch's source. Projectile
and beam rows carry the weapon family id of the firing node. Four
tables are private (`htd-spacetime/src/tables.rs`): `rng_secrets`
holds the hidden chain key and the digest salt, `decide_requests` holds
the oracle queue, `system_auth` holds the claim row, and `wave_plans`
holds the wave AI's arrangement. The TS codegen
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

The chain also supplies the wave plan's nonce (`harness-td/019 D1`).
The composition is defense-aware and deterministic; the nonce varies
the top-band tie-breaks, the one pair and the bearings, and lives in
the private plan row, so an unchanged defense does not replay an
identical attempt. The nonce's privacy against trace-fitting the
public fired-spawn rows is a recorded debt (§ The debts). The
composition is not a chain draw: a precomputed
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
a wire. Tick costs and energy costs live in `data/game/nodes.json`,
parsed once into the content singleton and read through the registry
(`htd-spacetime/src/language/registry.rs`), so retuning is a catalog
edit and the schema keeps step (`harness-td/019 D7`).

The 002 extensions: `flow.move` moves the module (movement lives
inside programs), `flow.target` sets the module's target mode — the
policy node the 016 contract defines below — and `flow.init` is the
restart-safe latch
that runs exactly once per program start. The catalogue is
`data/game/nodes.json`: the editor builds its registry from it and the
web validates it against `data/schema/` (`harness-td/019 D7`).

The 006 extension is the decide family plus its read
(`harness-td/006 D3`): `decide.noul` (yes/no, with true and false exec
outs), `decide.choice` (2–4 options, one exec out per option),
`decide.score` (scale bounds, one `next` exec out), and `value.decision`
(the last consumed score answer, as a number). Each decide node occupies
the frame for a 40-tick consult. The registry is the authority
(`htd-spacetime/src/language/registry.rs`). The oracle section below
describes the queue behind it.

The catalog extensions (`harness-td/014` D5; `harness-td/015` D1),
built in `harness-td/019` P1 and P4:

- **`value.if` is a value-level select.** It takes a bool and two values
  and returns one. It does not branch the flow; it lets a program choose
  a value without a second flow path. Its branches share one value type
  and refuse a mismatch at compile (the 016 contract below).
- **Weapons are value nodes.** `weapon.beam`, `weapon.bullet`,
  `weapon.wave` and `weapon.grenade` each output a weapon descriptor;
  the keys ride the family names, so `weapon.bullet` resolves the
  `bolt` record and `weapon.grenade` the `shell` record
  (`harness-td/019 R38`). `flow.fire` has a `weapon` input port;
  the projectile enum field retires. A program switches weapons with one
  fire node by wiring `value.if` into that port. The runtime weapon
  vocabulary is code (`PROJECTILES`: bolt, shell, beam — the cone is
  the recorded gap), and the constructor pins every descriptor's id to
  a `weapons.json` record (`harness-td/019 R8`).
- **`value.target_tag` ships with `value.if`.** The switch story needs a
  bool from the world (for example, the target carries a shield tag).
  The node's tag field's options are the language's `Tag` variants, and
  the enemy catalog's tags are a subset (`harness-td/019 P4.4`).
- **Energy is one world pool.** Energy is a complexity cap: it limits
  the total node draw across all loaded programs, paid at load, not per
  execution. Every node carries an energy cost, and a wired weapon
  descriptor costs its own one draw plus the weapon record's energy
  (`harness-td/019 R42`). A
  module's draw is the sum of its program's node costs; live usage is the
  sum over live modules and allocation is live usage plus staged
  reservations. The tree raises the shared cap through one-off nodes and
  two repeatable ladders — the energy-cap ladder (40 credits × 2 per
  tier, unbounded) and the module-cap ladder (60 × 2, bound 4)
  (`harness-td/019 R20`, R62). A purchase moves the cap, never the
  allocation, so it cannot free a reservation. A load is measured
  with the candidate in place — allocation, less the target module's
  reservation, plus the candidate's draw — and refuses with `E_ENERGY`
  over the cap; the old program keeps running. A staged load reserves its
  candidate draw until the swap. Removing a module or clearing its
  program frees the draw. `E_MODULE_CAP` refuses a placement past the
  cap, base 4 plus every owned raise (`harness-td/019 R19`, R45). The
  256-node ceiling stays as a per-program
  safety rail; energy is the design budget.
- **The tree gates through the data.** A node def names the tree node
  that unlocks it, and the constructor pins every unlock reference to a
  real tech id and every descriptor to its weapon's tech node
  (`harness-td/019 D7`). The tree is data; the agent queries it and the
  browser reads it. The load-time gate that refuses a locked node type
  is not built yet (§ The debts).
- **The catalogs are data.** The nine collections live in `data/game/`;
  the hand-written JSON Schema under `data/schema/` is the shape
  authority, the module parses the files directly (`include_str!`, serde
  with `deny_unknown_fields`, one `LazyLock`, the semantic invariants in
  the constructor), and `htd-kernel/` is gone (`harness-td/019 D7`).
  They are the public vocabulary: the catalog tables mirror them, the
  client and the decks import `data/game/` directly, and the snapshot
  keeps code constants only (see § The mirror snapshot).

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
  refusal carries the measured allocation and the shared cap. The load
  refusal order is `E_NO_MODULE`, `E_MALFORMED`, `E_TOO_LARGE`, the
  compile codes, `E_ENERGY`, then the stage; `E_MODULE_CAP` gates
  placement, and the purchase path refuses `E_NO_TECH`, `E_OWNED`,
  `E_LOCKED`, `E_MAXED`, `E_POOR`
  (`htd-spacetime/src/reducers.rs`, `harness-td/019 R45`).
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
next tick; the next boundary's plan is the first AI read that sees the
new program.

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

The 019 model builds the wave from `data/game/waves.json`
(`harness-td/019 D1`): one global slot cooldown `X` (40 ticks) and a
public point budget `P(w)` with a slot count `S(w)` interpolated
piecewise-linearly between the anchors — 12/2 at w1, 24/3 at w3, 60/5
at w5, 84/5 at w8, 120/6 at w10. Past the last anchor the budget grows
+12 per wave and the slots track it through the last anchor's points
per slot, so the run is endless (`harness-td/019 D4`). The base
cadence is `g = max(1, ⌊X/S⌋)`: while `S < X` the wave length stays
roughly constant; past `S = X` the g-floor stops double-firing and the
wave lengthens instead. Crowding and length are the accepted
pressures; vertical scaling — stronger enemies, the same strength in
fewer bodies — is the recorded future lever. The anchors are balance
knobs. A player may idle a wave — the leaks damage the tower and a
death restarts the wave, so staying is unprofitable, not blocked.

The enemy is a record (`harness-td/014 D2`, `data/game/enemies.json`):
id, glyph, authored
hitbox, hp, speed, leak damage, bounty, point cost and tags; the shield
carries its front arc as an authored `shieldArcDeg`. The sim tests the
hitbox; the renderer draws the same outline. A shield's front arc is
the first tactical hitbox. The catalog is public: the agent
queries it, the wave AI reads it, the browser draws it.

The squad is a record (`data/game/squads.json`): id, name, authored
`score` (the 1–4 ladder, final per `harness-td/019 R63`), members
(enemy id, formation offset, delay) and profile tags. One spawn
delivers one squad. The AI chooses from the catalog, never individual
enemies.

The wave is arranged at the boundary (`harness-td/019 D1`). When the
previous field clears, the wave AI reads a typed `DefenseProfile` built
from public state — module count, wired weapon families, peak energy,
module cap, leaks this run, kills this wave, integrity and node types;
no field is dead, and `target_mode` is not a profile feature: the AI
reads the defense's shape, never the aiming policy
(`harness-td/019 R29`; `harness-td/016 D9`). It plans the whole wave
before the first spawn:

- It scores each affordable squad by its profile tags: the authored
  `score` lifted by hidden per-tag weights (0.5–0.9, code) whose
  feature reads consume the whole profile; the lift saturates at one so
  a single tag stack cannot run the 25 % band down to one squad
  (`harness-td/019 R32`). The profiles are public; the weights are not.
- It selects a multiset of squads within `P` by that score — a squad
  may repeat — breaks the top-band tie (the best 25 %) with the
  nonce-seeded chain, then orders the chosen squads cheapest-first.
  Leftover budget is lost.
- It schedules the spawns onto the slots: slot `s` first becomes ready
  at `⌊s·X/S⌋` after the boundary and refills `X` ticks after every
  fire (`harness-td/019 R13` — the stagger is the plan's scheduling,
  not a readiness limit); every spawn goes to the earliest ready slot,
  and the lane fires at most one spawn per tick, except the one pair.
- The pair is emergent, never a squad declaration: the planner folds
  one spawn onto the next spawn's tick by score, and the delay shifts
  that slot's clock by the fold.
- Each spawn carries a rim bearing drawn from the nonce-seeded chain;
  there is no fixed lane count.
- The plan is hidden in the private `wave_plans` row (spawns, nonce,
  boundary tick, fired count); a fired spawn becomes a public
  `wave_spawns` row — the plan's public trace. The plan's ticks are
  simulated, wave-relative ticks: a host pause advances the sim one
  tick, never the plan, and the gap guard no longer resets a wave
  window.
- The AI never receives a journal, program or prompt handle. It is
  constructed unaware of the agent. A mid-wave load changes the next
  boundary's plan, never the plan in flight (`harness-td/019 D2`).

Termination, retry and the clock:

- The wave ends when every planned spawn has fired, every member of
  every fired squad has arrived, and the field clears — a fired spawn
  is not a delivered squad (`harness-td/019 R25`). The clear tick is
  the split. There is no fixed wave timer; `wave_ticks_left` and the
  countdown retired with the 1200-tick window.
- A tower death re-plans the wave with a fresh nonce and nothing rolls
  back (`harness-td/019 D2`): the wallet, placements, loaded programs
  and tree purchases stay; the field clears, integrity refills, every
  slot is ready, and the clock keeps running. `highest_wave`, kills and
  the restart count persist. A death is a legal concede that costs
  time.
- A missing plan row with a live field holds — no fresh plan onto a
  live field; it plans at the field's clear (`harness-td/019 R26`).
- The stopwatch (`harness-td/019 D5`): elapsed time is
  `tick − run_start_tick`. The tick counter advances only on simulated
  ticks, so pauses are excluded by construction; `pause_skips` counts
  pause events and is never subtracted. Run start is world `init` or
  `reset_world`. A run row carries the run ordinal, `run_start_tick`
  and the live restart count; a split row per wave carries the wave,
  its clear tick and the run's restart count as of the clear — a
  wave's own deaths are the difference against the previous split
  (`harness-td/019 R48`). `reset_world` increments the run ordinal and
  starts a new run; runs and splits persist across resets, and split
  rows key on the ordinal. No personal best and no leaderboard
  service.
- A wall gap over 5 s (`PAUSE_GAP_SECS`) is a sprite pause. The resumed
  tick steps the sim once — never catch-up — and `world.pause_skips`
  counts it (`harness-td/002 R18`). `reset_world` restores boot state
  and keeps the hidden-chain key and the id counters. The
  chain advances, so a reset world never replays bearings, and it never
  reuses ids (`harness-td/002 R19`, `harness-td/006 D1`).

The economy is flat and normalized (`harness-td/019 D3`):

- A kill pays the record's bounty — `points / 2` per enemy (swarm 0.5,
  chaser 1, tank 3, shield 4); a constructor invariant pins it. The
  wave multiplier and `bountyCurve` retired.
- A per-wave paid counter caps the payout at `P/2` and survives a
  death restart, so a re-attempt pays only the unearned remainder;
  dying cannot farm a wave. The counter resets at the clear. Income
  grows with the budget alone (+6 per wave past w10); the
  delivery-gated clear and the clock replace any anti-camping lever.
- The tree is repriced for the flat pool (`harness-td/019 R62`):
  `value.if` 30, energy II 35, energy III 105, modules II 55, the
  second weapon tiers 55–90, plus the two ladders. Geometric costs
  against linear income wall the ladder; the wall is intended — the
  tree is the mid-game ladder.
- One wallet pays everything: boot 30 (`walletStart`), placement
  10·2^count, `flow.move` 1+⌊(wave−1)/3⌋, and the tree. The numbers
  read from `data/game/economy.json` (`harness-td/019 R28`); removal
  refunds nothing.
- The intended first session: boot 30 credits, two placements, the
  first tree tier around wave 3–5; the pacing test pins w3 and w5
  (`harness-td/019 P7.2`).

The journal keeps two voices (`harness-td/019 D6`): system rows — load
accepted, load refused, place, move, remove, purchase, leak, tower
death, wave restart, wave clear with the split — and agent prose
through `post_journal` (empty text refuses `E_MALFORMED`; prose over
1 KiB refuses `E_TOO_LARGE`). The wave-clear row carries the wave's
composition (the squad multiset), never a per-spawn history; rows
aggregate per kind per tick, so a leak row carries the count and the
damage (`harness-td/019 R51`). No spawn row, no AI voice, no reason
row: what spawned is the fired-spawn trace, and why is the counter read
— the squad reads at game speed through glyph and formation. The board's
energy counter is allocation against the shared cap — live draws plus
staged reservations — and peak energy is that allocation's peak. The
inspector carries each module's draw and the shared meter.

### The scorecard contract

The scorecard pins six reference programs × eight squad situations as
cargo tests (`htd-spacetime/src/scorecard.rs`, `harness-td/019 P4.7`).
The programs are the six of `data/game/scorecard.json`, written in the
016 language: beam, bullet, wave (the cone fixture), grenade (the
shell), mixed and boot. The situations are the eight squads of
`data/game/squads.json`: swarm line, shield wall, pincer, tank column,
elite escort, fast, saturation and mixed. Each situation fields only
its squad's pool through the rig seam — `SimConfig::rig` narrows the
planner's candidates to that squad — so every cell is a real boundary
plan against the program's defense profile (the seam is a debt, § The
debts). The matrix runs 3000 ticks at seed 2026 through the same pure
sim core the scheduled tick runs. The pins are who holds, who folds and
who is worst — never fixed-interval spawn columns:

- boot and the cone never fire: they kill nothing, and in every
  situation they leak strictly more than any program that fires back
  while seeing the smallest war;
- grenade — splash ignores the shield arc and catches packs — is the
  only program that holds every situation at zero leaks, and its
  swarm-line clear is what lets the wave advance past the flood;
- mixed (a beam gate inside 300, a shell gate outside) kills at least
  the stock beam everywhere, holds every situation at ≤ 2 leaks, and
  resolves more of the shield wall than the beam-only read;
- beam holds the swarm line better than the chipping bullet and
  resolves less of the shield wall than either shell path — the front
  arc costs the beam-only program the wall;
- bullet connects (30+ hits) but the swarm line leaks past its chips,
  and the tank column falls to splash faster than to chips;
- the aimed programs engage inside 600 ticks where they hold.

The pins are bounds, not exact zeros, and the bounds were re-taken for
the live planner (`harness-td/019 R16`). The harness is a test contract,
not a spectator score. The live client does not subscribe to shots or
hits; impact effects remain a synthesis from rows and timing
(`harness-td/008 R10`). A retune that shifts a pin must re-pin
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

- **World, wave and run** — integrity, credits, highest wave,
  restarts; the wave row's budget, slot count and each slot's ready
  tick (`slot_ready`); the run row (`run_start_tick`, the restart
  count) and the per-wave splits — the stopwatch's inputs, elapsed
  being `tick − run_start_tick`.
- **Modules and programs** — the roster, each program in force, each
  pending load, the shared energy cap and allocation, each module's draw
  and reservation, each module's
  `target_mode`, and each module's
  execution state (live node id,
  weapon family in force).
- **Catalogs** — one public table per `data/game` collection: enemies
  with hitboxes, squads with scores and profiles, weapons, the tech
  tree, the wave ladder, the economy, the node catalog and the
  scorecard fixtures.
- **Tech tree** — owned, available and locked nodes with costs.
- **Journal** — the two voices: the ten system kinds and the agent
  prose, one slot-ordered feed.
- **Scorecard** — the harness, not a live score.

Actions:

- **Load a program** — the payload, the target module, the measured
  allocation; a refusal leaves the old program and journals itself
  (`load_refused` carries the codes). A refused load can be reported by
  its caller through `report_load_refusal`, which journals only a
  refusal it reproduces (`harness-td/019 R47`).
- **Place or remove a module** — the position and the credit
  cost; a refusal debits nothing. A module moves through its program's
  `flow.move`, which charges the wallet the move rule's price inside
  the tick.
- **Buy a tech-tree node** — the node id; a refusal debits nothing.
- **Post journal prose** — short, capped, through `post_journal`.

Errors are data: `E_*` codes and measured values. A valid load stages
and applies at the next tick; the next boundary's plan sees it. The
public door is single-tenant: any identity may act, and owner keys are
debt 2. The API is a player surface, not an authorization model. The
wave AI receives a typed `DefenseProfile`, not a journal or program
handle. No row records which identity pushed a program — attribution
is a debt (§ The debts).

## The client

`htd-web/` is the post-cutover SPA: a foldkit shell (`foldkit` 0.171.0)
over a TinyBase game database (`tinybase` 10.1.0), styled with UnoCSS
(`preset-wind3`), Effect fibers for every process, and the `spacetimedb`
SDK at 2.16.3. The product SPA lives directly under `htd-web/src/` —
`index.html` boots `src/entry.ts` and the product build emits
`index.html only`. The development bench —
`htd-web/editor-playground/` — mounts the incumbent editor core without
the shell, game database, or server, and builds to `dist-editor/`. The
two development showcases are built: `htd-web/showcases/arena` (a
scripted battle over the shared arena lib) and
`htd-web/showcases/canvas` (a read-only program gallery over the shared
canvas lib). Both are dev-only entries; the canvas showcase never
mounts an arena (`harness-td/014 D6`, `harness-td/019 P8`). The generated bindings in
`src/module_bindings/` follow the regenerate
steps in the root README; they keep the base TypeScript flags under
`tsconfig.bindings.json`, while the strict flags
(`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) gate the
hand-written code through `tsconfig.json`.

The design target is read-only: the browser shows the board, the
records column (journal and tech tree beside the board,
`harness-td/019 R58`) and the inspector (the read-only canvas). The
incumbent code still carries the editor and play mode described below;
those are implementation history, not the target. Agent loads arrive
through public reducers. The journal reads the module-written rows;
agent prose rides `post_journal`; the tree reads
`data/game/tech-tree.json`. The board's clock is the stopwatch — the
tower is the clock face's centre, arrivals and leaks sit on the marks,
and the stopwatch is the only time read (`harness-td/019 R30`). The
slot refill marks say when a spawn can happen, never what; the arena
carries the same bearings, and the journal unrolls the run against the
run-relative clock.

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
  reads `data/game/tech-tree.json` for the shape and the world's owned
  set for the states — owned filled, available hollow, locked dashed,
  the ladder tiers rendered as their tier rule (`harness-td/014 D4`,
  `harness-td/019 P6.4`). No purchase control exists in the browser.
- **The journal** is a view over the journal rows and the splits. Two
  voices — the system rows in mono and the agent prose in body type —
  one slot-ordered feed against the run-relative clock; no transcript
  is read and no AI voice exists (`harness-td/019 D6`, P6.3).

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

The 019 cutover reads `data/game/` at build time: the enemy glyphs and
hitboxes, the tree, the node catalog and the schema ride the import
paths, and the catalog tables (one per collection, `(id, json)` rows)
land in the same codec. Catalogs are authored data with stable ids; the
tree is per-world; journal rows are append-only and capped. The board
derives the stopwatch, the budget, the slot refill marks and the
rolling income from the rows; the run row and the splits feed the
journal's split table. The
codec's byte equality test covers the new scalar shapes before any
screen trusts them (`harness-td/014 D1`, D2, D4, D8; `harness-td/019
P6.1`).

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
Firefox rows printed with their environment (`harness-td/008 R14`).
The fixture's field holds its ring and re-issues in place; only the
eight closers walk in (`harness-td/019 R59`). The endless run's late
waves grow past the pinned fixture; that render budget is a debt
(§ The debts).

The weapon marks ride the data (`harness-td/014 D5`, D6): a beam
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

The 019 model carries its pins: the data constructor's invariants
(`src/content/tests.rs` — unique ids, references, the wave ladder and
its `P(w) ≥ S(w) × cheapest squad` feasibility, the `points/2` bounty
yield, the cap ladders, the glyph shape grammar, the program draws); the
plan tests (`src/sim_tests.rs` — the plan exists for every wave
including the empty profile, the trickle shape, exactly one pair, the
per-slot gap); the run row, the splits and the journal's ten kinds; the
energy pool with reservations and the refusal order (`E_ENERGY` at the
load, `E_MODULE_CAP` at placement); and the `ajv` validation of every
`data/game` file against `data/schema/` (`tests/data-schema.test.ts`).
The editor registry test reads `data/game/nodes.json` and
`weapons.json` for its vocabularies. The tree pacing, the act-one pool
and the ladder-dominance pins live beside the invariants
(`harness-td/019 P7.2`).

### The mirror snapshot

The client needs the module's code constants and refusal vocabulary.
That mirror is generated, not
hand-copied: `HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot`
re-emits `htd-web/src/rust_snapshot.json` from the Rust tree, and a
source-scan test proves the snapshot's refusal codes cover every `E_*`
literal in the tree (`harness-td/002 R30`). It is a cargo test, not
`build.rs`, because the wasm target and a write outside `OUT_DIR` rule
build.rs out. The discipline: touch the module's public surface,
re-emit the snapshot, commit both together (`htd-spacetime/README.md`).

The snapshot carries code constants only (`harness-td/019 D7`):
`generatedFrom`, `maxNodes`, `maxProgramBytes`, `integrityMax`,
`tickMs`, `selectVectors` and `refusalCodes`. The catalogs do not ride
it: the nine collections live in `data/game/` — the web, the decks and
the editor import them directly, validate them against `data/schema/`,
and read the runtime copies through the catalog tables. The decks'
numbers are sketches. A constant change re-emits the snapshot and
commits both together.

At runtime the module's published tables win; the snapshot is the
client's compile-time vocabulary, and a table/snapshot mismatch is a
deploy error, not a merge. Only the refusal codes are test-frozen;
the data constructor and the `ajv` test own the catalogs' shape. The
commit
discipline covers the source tree, not a half-deployed appliance.

### The pipe

The client hardcodes `<origin>/stdb/` and never branches on
environment. Dev gets the same-origin shape through the vite proxy to
`:8080` (`htd-web/vite.config.ts`, `harness-td/002 R24`), so dev and
prod run one code path.

## The debts

Open debts, as ruled and recorded:

1. **Keepout camping.** Camping the module keepout ring is a degenerate
   dominant strategy. The wave AI can pressure it with pincer and
   saturation squads, but enemies still never target modules. The
   keepout policy lives solely in `htd-spacetime/src/geom.rs`
   (`harness-td/002 R17`).
2. **Owner keys / master tenancy.** The world keys on the module's
   database identity (`harness-td/002 R11`). The one wallet makes
   the open door sharper: any identity on the public door may load,
   place, move, buy and post. A real master needs a sender-keyed schema
   plus issuance reducers. The player API is a player surface, not an
   authorization model (`harness-td/014 D8`).
3. **Program attribution.** Nothing records which identity loaded the
   program a module runs — the journal's load rows name the module, not
   the sender. A master-model seam, deferred with debt
   (panel 1, Zach seat).
4. **Recompile cache.** Programs recompile per tick on the hot path.
   A per-tick recompile cache is deferred as master-scale perf debt
   (P3 volley, premortem seat).
5. **rt.error persistence.** Interpreter runtime errors are not
   persisted — no error column exists, so clients cannot see them.
   The eval cap is unreachable for valid programs, so the invisible
   error class is narrow (P3 round-2 re-check).
6. **Refusal-order documentation.** Deterministic refusal ordering
   landed at P3. The vocabulary doc is this document plus
   `htd-web/src/rust_snapshot.json` (P3 volley,
   premortem seat).
7. **The tree's unlock graph has no load-time gate.** Node defs carry
   the tech node that unlocks them and the constructor pins the
   references, but `compile.rs` does not refuse a locked node type —
   the second weapon tiers and `value.if` are purchasable sinks whose
   vocabulary gate is not built (`harness-td/019 P4`).
8. **The repriced tree's wall.** Ladder costs double per tier against
   linear income (+6 per wave past w10), so the cap ladders wall
   out — the wall is the intended shape (`harness-td/019 D3`), and
   what a maxed tree converges to is the run-horizon question below.
9. **The plan's nonce privacy.** The nonce seeds the tie-breaks, the
   pair and the bearings and lives in the private plan row; the public
   fired-spawn trace carries ticks, slots, squads and bearings. An
   auditor has not yet shown the trace cannot fit the nonce and
   predict a future plan; the chain's key stays the real boundary
   (`harness-td/019 D1`).
10. **The render budget for the endless tail.** The perf fixture pins
    200 seeded entities with the eight-closer walk-in
    (`harness-td/019 R59`); past `S = X` the endless waves grow bodies
    without a body cap (`harness-td/019 R64`), and the render budget
    for that tail is unmeasured. A cap or a re-pinned fixture is a
    later decision.
11. **The uno target-family anomaly.** The generator's `target-*`
    UnoCSS rules never matched; the inspector composes the passing
    `roster-id`/`journal-kind` families instead
    (`harness-td/019 R60`). The matcher's behaviour is unexplained;
    the wording lands once it is understood.
12. **The scorecard's rig seam.** `SimConfig::rig` narrows the
    planner's candidates per situation, so no cell measures a plan
    against the whole roster; live worlds pass the whole roster
    (`harness-td/019 R43`). The seam's removal is a re-aim.
13. **The checkout wipes the world.** The table-shape change (the plan
    row, the run row, the splits, the journal, the catalogs) forces a
    data-wiping republish at the next deploy; the demo world is
    disposable and nothing carries over (`harness-td/019` Risk).
14. **The same-model review.** The council checkpoints for this entry
    were reviewed by the same model family that wrote the work; no
    independent reviewer has read the diff. Human review of the
    counter-beat read and the plan shape remains open
    (`harness-td/019 P8.3`, C3).
15. **The run has no horizon or recovery rung.** The tree and the caps
    are finite, the budget climbs, and a dead-end build has no refund
    except `reset_world`. What the run converges to, and what a reset
    carries, is an open question, not a decision.
16. **Measurement is narrow.** The scorecard measures one program ×
    squads; the module-cap axis (several cheap programs vs one mixed
    program) has no score. Post-wave score rows are proposed and
    unbuilt. The agent's decision cadence between slots is unmeasured,
    and no per-family/per-pair weapon dominance test or `value.if`
    switch scenario exists yet (the tree's ladder-dominance pin
    landed, `harness-td/019 P7.2`).
17. **Host supervision is human.** The frontman restarts by re-running
    `setup-sprite.sh`; SpacetimeDB has no restart rung; `/health` probes
    only the frontman. The accepted demo risk is a frozen board until
    the operator acts (`harness-td/014 D10`). A database probe or a
    daemon service is a later decision.
18. **The authoring desk is gone.** The browser write path is retired,
    the canvas showcase is read-only, and the agent's steering surface
    is outside this repo and undecided. Hand-written JSON against
    `push-program.mjs` is the only authoring path in the repository.
19. **The wave AI's input seam is a design, not an enforcement.** The
    typed `DefenseProfile` is the intended boundary; nothing yet prevents
    a future edit from reading the journal or a program row
    (`harness-td/014 D8`).
