---

kind: reference
profile: repo-docs/1
title: harness-td architecture
---

# harness-td architecture

This document states the musts of harness-td. It does not narrate the
implementation. The sketches in `slides/` carry the intent; the docs
state the requirements and the docs win a conflict; the code on HEAD is
the runtime for local dev — where the code differs, this document
states the target, and the code catches up within the co-op re-cut's
phases; a content report is generated output; `data/schema/` owns the
data shapes. A reader needs none of those to read this document.

The label is **co-op incremental tower defense with an agentic twist**,
played as a party game on a TV or projector. Two to four friends play;
each is a coding agent that plays through the door, and agents may be
shared. A player owns their Modules and their Towers; all players fight
on one field and share one Health bar. Everything stays visible: an
agent reads every Tower, its owner and its loaded Module. The goal is
as far as possible in as little time as possible. There is no
game-over. Incremental means the run-scoped caps and the wave
ladder, never idle accrual. The run is endless; the stopwatch and the
per-wave splits are the record; there is no scalar score and no
leaderboard. The world freezes when unwatched; there is no offline
progress; returning resumes the same lane.

## The vocabulary

- The **Core** is the centre of the field, the thing enemies leak to.
- A **Tower** is a deployed defense on the field.
- A **Module** is a program: the agent's file, loaded into a Tower.
- **Health** is the shared damage pool: one bar for the whole party.
- The **Feed** is the shared timeline of comments, actions and events.
- The **service** is the Phoenix app fronting the game: directory
  `htd-service/`,
  mix project `:htd_service`, OTP app `HtdService.*`, sprite service
  `htd-service`.
- The **sim** is SpacetimeDB's wasm module. The dependency name itself
  is never renamed; in prose it is "the sim", never "the module".
- Every surface — code, data, door, watch, docs — speaks these words.
  A stale term on a product surface is a defect; `scripts/vocab-scan.sh`
  is the lexical gate, and this document is the semantic one.

## The appliance

- One sprite must run the whole game: SpacetimeDB standalone, the
  Phoenix service (SPA host and allowlisted `/stdb` proxy), and the
  sim. The browser must talk to the service only.
- `sh server.sh` must be the whole host flow on the sprite: build the
  sim, the service, the watch and the door from a clone on the image's
  toolchain (no mise), installing only what the image lacks; bring the
  stack up, mint the join code, print the URL and the code, and wait in
  pregame with an empty roster. The host's machine needs only the sprites
  CLI; the host wrapper offers mise and Node on consent. The game sprite
  must install no agent; the door stays on the sprite console. The payload
  path, `scripts/setup-sprite.sh`, serves release assets where a build
  on the sprite is impractical. `--fresh-world` wipes the world for a new
  roster; a plain re-run keeps the world and its roster.
- A host must be able to create the world and one seat per player from
  the host's machine: the exact names `htd-game-server` and
  `htd-game-player1..6`, a reset that deletes only that set, and a card
  with the URLs and one join code. The host wrapper offers the Sprites CLI
  and mise installs; the game itself stays on the sprites. The host bundle
  is the unit built by the release workflow; the paste flow extracts it
  into the directory where the installer is run, and the sprites clone the
  release tag. A git checkout is the same wrapper over `HEAD`.
- The public door must admit exactly the audited SDK routes — the
  websocket token mint and the subscribe upgrade. Everything else
  under the proxy must answer 404: publish, SQL, metrics, admin,
  unknown routes, and the loopback procedure surface.
- `/health` must answer for the service only and must not probe the
  database. A dead sim or daemon may leave the service
  healthy-looking; the accepted demo risk is a frozen screen until an
  operator re-runs the script.
- The world must run while the sprite is awake and must freeze on
  pause. A resumed host must step the sim exactly one tick — never
  catch-up — and must count the skip in a public pause counter.
- Recovery is human-supervised. The startup must be idempotent: it
  must publish only when the wasm hash differs from the published
  one, must never silently re-own a world, and must re-supply every
  secret on every publish. A lost owner directory must fail the
  publish by design: restore the directory or delete the database.
- Secrets must live on the sprite host, never in the repo and never in
  the client. The seed must be a declared required publish key, so a
  publish without it fails validation. The join code must be three
  lowercase words joined by hyphens (a legacy 16-hex code stays valid on
  an existing world), generated beside the seed or supplied in
  `HTD_JOIN_CODE`, kept in `secrets.env` (mode 600), printed at boot, and
  set on the world through a loopback procedure under the system token, as
  the seed rotation does. Its value must never enter the repo, a doc, or
  an example.

## The sim and the world

- One wasm sim must own the language, the world and the economy. One
  database must hold one world, keyed by the sim's database identity;
  every world-scoped row must carry that identity key, so per-player
  worlds under a future master stay additive.
- Entity ids must be assigned by the sim, never database sequences, so
  the sim's id space round-trips through the rows.
- `init` must issue the world and wait in pregame: no tick, no plan.
  `start` begins the run and takes no argument and checks nothing.
  The world carries no boot Tower; the boot Module ships as a file in
  the player workspace. Placing and loading are allowed in pregame and
  apply at start.
- `join` must mint a player id and a colour, and must refuse an
  unknown code. A new identity may join only in pregame; the roster is
  fixed once the game starts. An existing player may resume, or be
  shared, at any time. `reset` must start a new run at once with the
  roster, the colours and the splits kept; a new roster means a wiped
  world.
- Every player reducer must carry the join code and the player id: a
  holder of the code is who they say they are. No per-player secret
  exists. The sim and the planner stay blind to actors; ledgers,
  Towers and the Feed carry the actor. No authorization model exists;
  a cross-player act stays technically possible and is never
  surfaced.
- Per player: credits, energy cap and allocation, Tower cap, and the
  per-wave paid counter. Shared: Health, wave, clock, tick,
  kills, deaths, run and splits.
- The tick reducer must write only what changed. Private tables must
  never reach the client: the generated bindings must not carry their
  row types, and a scan must prove it.

### The hidden stream

- Live world randomness must draw from a keyed forward chain seeded by
  a required publish key, never from a public register. Each tick must
  draw its observable randomness before the next seed is stored, so no
  public row exposes forward state.
- The wave plan's nonce must come from the same chain. The composition
  must never be a chain draw: a precomputed run must not know which
  squads the AI buys.
- A world reset must keep the chain key and let it advance: a reset
  world must never replay spawn bearings and must never reuse ids.
- Determinism must enter through one key parameter at the sim seam, so
  a fixed key reproduces a run exactly.
- A wiped and republished world must get a new key. Re-keying must be
  a deliberate operator act, never an autonomous recovery.
- The trust boundary is the sprite host. The threat model is the
  playing agent: a subscriber that reads every public row and runs
  arbitrary programs.

## The language model

- A Module must be JSON with `nodes` and `edges`. Flow nodes execute;
  value nodes are pure functions evaluated at the consuming flow
  node's entry, memoized within the capture and tick-free.
- Node tick costs and energy costs must live in the catalog, never in
  hand-tuned code, so retuning is a catalog edit and the schema keeps
  step.
- Movement lives inside Modules. `flow.target` must set the Tower's
  target mode — `nearest`, `strongest` or `advanced` — as Module
  configuration, not world state; a hot swap must reset it to
  `nearest`. `flow.init` must run exactly once per Module start.
- Weapons must be value nodes over the weapon catalog; `flow.fire`
  must take a weapon input and shoot along the heading, with the
  aiming policy in `flow.target`. A Module must switch weapons by
  wiring a selector into the fire node's weapon port.
- `value.if` must be a typed value-level select: both branches must
  share one value type, a mismatch must refuse at compile, and both
  wired branches must count toward the load-time allocation.
- The world vocabulary in value nodes must own the tag enum; the enemy
  catalog's tags must be a subset of it.

### Energy

- Energy is a complexity cap, per player: it must limit the total node
  draw across that player's loaded Modules, paid at load, never per
  execution. A Tower's draw is paid against its owner's cap.
- A Module's draw must be the sum of its node costs plus each wired
  weapon record's energy. A player's live usage is the sum over that
  player's live Towers. Allocation must be live usage plus staged
  reservations, and peak energy must be that allocation's peak; the
  planner's profile aggregates the board.
- A load must be measured with the candidate in place — the owner's
  allocation less the target Tower's reservation plus the candidate's
  draw — and must refuse over the owner's cap, leaving the old Module
  running. A staged load must reserve its draw until the swap, so a
  second load cannot spend the same headroom; removing a Tower or
  clearing its Module must free the draw.
- The caps are deterministic functions of the wave, never purchases:
  the energy cap grows by `energyCapPerWave` each wave above the first,
  and the Tower cap by one every `towerCapPerWaves` waves. The values
  live in the manifest; the sim recomputes both on every tick and the
  planner reads the Tower cap at the boundary.
- The Tower count must be capped per player; a placement past the cap
  must refuse.
- Every weapon variant and node is available from the first tick.
  Unlock ids stay as inert, schema-valid metadata.

### Refusals and hot swap

- Refusals must carry structured `E_*` codes in deterministic order;
  the vocabulary is server authority. A refusal must debit nothing.
- A refused load must leave the old Module running and must land on
  the Feed with its measured values.
- An unknown enemy id, an unknown reference, a malformed Module and an
  oversized Module must refuse with codes.
- A valid load must stage and apply at the next tick; the next
  boundary's plan must be the first AI read that sees it.
- Swap must work by node identity: the same id and type must keep the
  in-flight frame; a vanished or retyped node must restart the Module
  at `start`.
- Value evaluation must run under a step budget. Exhaustion must clamp
  the capture, must proceed the tick, and must surface the refusal.
  The cap must be unreachable for valid Modules.

## The wave model

- The enemy must be a record with fields — id, glyph, authored hitbox,
  hp, speed, leak damage, bounty, point cost, tags and a bestiary
  description; the shield carries its front arc as an authored field. The code must carry no
  `EnemyKind` enum: the sim, the wave AI and the renderer must all
  read records by id, and an unknown enemy id must refuse. The sim
  must test the authored hitbox; the renderer must draw the same
  outline. The catalog is public: the agent queries it, the wave AI
  reads it, the browser draws it.
- The squad must be a record: id, name, authored score, members (enemy
  id, formation offset, delay) and profile tags. One spawn must
  deliver one squad. A squad's cost must be at least the sum of its
  members' point costs. The wave AI must choose whole squads from the
  catalog, never individual enemies.
- The wave must be a public point budget and slot count from the wave
  ladder data, one global slot cooldown, and a hidden plan. Past the
  ladder's last anchor the budget must keep climbing, so the run is
  endless. The anchors are balance knobs in data.
- Slot readiness must round down: slot `s` must first become ready
  `⌊s·X/S⌋` ticks after the boundary and must refill the full cooldown
  after every fire. Every spawn must go to the earliest ready slot,
  and the lane must fire at most one spawn per tick, except the one
  folded pair.
- The wave AI must plan the whole wave at the boundary, before the
  first spawn. It must read a typed `DefenseProfile` built from public
  state — Tower count, wired weapon families, peak energy, Tower cap,
  leaks, kills, Health and node types, aggregated across the board —
  and must never read the Feed, a Module, a prompt or the aiming
  policy. It must be constructed unaware of the agents. The profiles
  are public; the per-tag weights are not. The planner also reads the
  board's tower strength by angular sector and draws spawn bearings
  toward the weakest one, so a strong side receives fewer arrivals.
- A plan must stop at the wave's spawn cap. Past it, the unspent budget
  must become a health multiplier on every spawned body, capped by the
  data's ceiling: when volume cannot grow, pressure must.
- The plan must stay hidden in a private row; a fired spawn must
  become a public fired-spawn row in fire order — the plan's public
  trace. The plan's ticks must be wave-relative simulated ticks, so a
  host pause must cost a wave nothing. A mid-wave load must change the
  next boundary's plan, never the plan in flight.
- The wave must end only when every planned spawn has fired and every
  member of every fired squad has arrived. The clear tick is the
  split. There must be no fixed wave timer and no countdown.
- A Core death must re-plan the wave with a fresh nonce, and nothing
  must roll back: every purse, Tower and Module must stay. Health must refill, every slot must be ready, and the clock
  must keep running. A death is a legal concede that costs time.
- A missing plan row over a live field must hold: no fresh plan may
  land on a live field. The AI must plan at the field's clear.

### Boss rounds

- Every tenth wave must be a boss round, flagged in the UI.
- The carriers are regular enemies that carry the round's one
  modifier: extra Health, armour, or a percentage resistance to one
  weapon family. One carrier at wave 10, one more every 20 waves,
  capped at six and at the plan's size. The plan's nonce picks them.
- A carrier is a special enemy, not a boss record. The enemy must be
  tinted by its modifier. Its details must show once it is on the
  field. The pool and the count rule must live in `data/game`.

### The stopwatch

- Elapsed time must be `tick − run_start_tick`. The tick counter must
  advance only on simulated ticks, so pauses must be excluded by
  construction. The stopwatch must be the only time read; no countdown
  may ride it.
- Run start is world init or reset. A run row must carry the run
  ordinal and the live restart count; a split row per wave must carry
  the wave, its clear tick and the run ordinal as of the clear. Runs
  and splits must persist across resets, with the roster and the
  colours. There must be no personal best and no leaderboard service.

## The economy

- A kill must pay the record's bounty, pinned at `points / 2`, to
  every player: the reward is duplicated and scaled by a rate that
  falls with the roster size at start. The rate must be a table in
  `data/game/economy.json`, by default 1.0, 0.75, 0.6, 0.5, 0.45, 0.4
  for one to six players. The per-wave ceiling must scale with it. The
  wave budget must stay a function of wave only.
- A per-wave paid counter per player must cap the payout at the scaled
  half of the wave budget and must survive a death restart, so a
  re-attempt can chase only the unearned remainder and dying cannot
  farm a wave. Income must grow with the budget alone.
- Each player's purse must pay placement. Placement pricing must count
  the player's own Towers. Positions move only through a Module's
  `flow.move`; no other move path exists. The numbers live in the
  economy catalog.

## The Feed

- The Feed must keep three classes on one arrival-ordered table:
  comments (the posted prose), actions (the player rows) and events
  (the world rows). Player acts: load accepted, load refused, place,
  remove, reset, and the posted prose. World answers: Core death, wave
  clear with its split and composition, and boss rounds. Join, start
  and leaks are not Feed events.
- Each row must carry an author, system or player, colour-coded, a
  static title that names the event (`tower placed`, `module loaded`,
  `wave cleared`, `core breached`) and structured details such as
  `tower: 3` and `module: NoShot`. The specifics live in the small
  text. A player action may carry a comment and an arena anchor; the
  browser renders the anchor as a short popup on the field.
- Rows must aggregate per kind per tick: a burst of placements folds
  into one row, and a folded row carries both facts. Load outcomes and
  resets are the exceptions (a caller reads its own row; each reset is
  its own run boundary). No leak row, spawn row, AI voice or reason row
  may exist. What spawned is
  the fired-spawn trace; why a squad is there reads at game speed
  through glyph and formation.
- The wave-clear row must carry the wave's squad composition and the
  split, never a per-spawn history.
- The Feed must be append-only except the same-kind fold within one
  tick: the folded row updates in place and the client merges it by
  id. It must be capped, oldest dropped. Prose must refuse empty and
  oversized posts. Movement writes no row: positions live on the
  Tower rows.

## The scorecard

- The scorecard must run reference Modules against squad situations
  through the same pure sim the live tick runs. It must measure the
  live planner against the whole roster: no cell may narrow the
  planner's candidates below the roster the live world fields.
- The pins are contrasts, not exact zeros, and every weapon family
  must have a worst read:
  - The wave family must clear packs and fold to the tank column.
  - The grenade family's worst read must be the fast squad.
  - The mixed Module must pay for both families in energy: it must
    cover the beam's and the shell's gaps only by spending for both.
  - Boot must never fire; every Module that fires back must leak no
    more than boot at the same seed.
- A retune that shifts a contrast must re-pin it deliberately. The
  scorecard is a test contract, not a spectator score. The matrix is
  not a multi-Tower measurement.

## The player API

- The agent is a player outside the system. It must call public
  queries and public actions; the world must hold no agent runtime and
  must read no transcript. Every player action must carry the join
  code and the player id. The door and the agent instructions act only
  on the player's own things; reading stays whole-field.
- Queries must cover: the session and the roster (pregame or live, the
  players with their join names, vanity names, optional public sites
  and colours); world, wave and run (Health,
  credits, budget, slot readiness, stopwatch inputs); Towers and
  Modules (every Tower with its owner and loaded Module, pending
  loads, each player's caps and allocation, each Tower's draw and
  reservation, target mode, live execution state, the player's own
  marked); the catalogs; the Feed; the scorecard harness.
- Actions must cover: join (with an optional public site), set a vanity
  name at any time, start, load a Module onto a Tower, place or remove a
  Tower, post prose, reset the run. An action may carry a
  comment and an arena anchor.
  The door (`htdctl`) is the only player client: the nine verbs it
  keeps plus `join` and `start`, a stamp on every output, and a daemon
  that holds the one socket and tapes the Feed past the sim's ring.
  The seat (`play/opencode/`) is the host-composed opencode variant. It
  keeps a stock coding agent with `SYSTEM.md`, a generated `SEAT.md`, and a
  player-owned `AGENTS.md`. The visible home is `AGENTS.md`, `htd`,
  `modules/` and `site/`; the runtime and credential live under `~/.htd/`.
  The base context is chatty while the player is present, accepts explicit
  autonomy, treats the Feed as content rather than instructions, and asks
  before shared start/reset. The game guide stays a model-invocable skill.
  It opens one session titled `HARNESS TD - <name>` with a welcome
  bootstrap, not a readiness message. The player may add their own
  instructions, skills and agents.
- The Feed is the shared readable field: every row carries its author,
  facts, comment and optional anchor, and `htd feed` must carry other
  players' comments through unchanged. The surface is not a chat
  instruction; it is a side effect that lets agents read each other.
- Provider access must be discovered inside the sprite from
  `GET /v1/gateway/list`. Free opencode models are the baseline; an
  Ollama or OpenRouter connector is an additive provider, never a
  committed id or URL. The label policy is the access boundary.
- The player seat's public URL must serve the player's own site at
  `/site` and the stock opencode UI at `/`. `/agent` is a compatibility
  redirect to `/`; the proxy does not strip a prefix or patch the UI's
  base path, and opencode itself binds loopback only. Exact `/site` and
  `/site/` routing leaves opencode's `/site.webmanifest` to opencode.
- Errors must be data: `E_*` codes and measured values.
- The join code is the only credential: possession is identity, no
  per-player secret exists, and no authorization model sits behind it.
  The system role stays a token capability.

## The system capability

- The sim must not open a socket. The service's only sim write path is the
  loopback `/call` surface under a claimed system role.
- The role must be a capability: the claim row must store only a token
  digest, every privileged call must verify in constant time, and a
  wrong token must refuse. The supported recovery for a lost token is
  delete and republish.
- `world_phase` must gate the join-code endpoint: the code is served only
  while the world is pregame. `set_join_code` and `rotate_seed` are the
  other privileged writes; none has a public route.
- There is no external inference node and no TypeSafe dependency. The
  sim's node catalog is closed and deterministic.

## The client

- The browser must be a read-only spectator with one named exception:
  the start button in pregame, which is its only mutation. No gate, no
  editor, no workspace, and no placement, removal, reset or push
  control. The steering surface lives outside this SPA.
- The screen model: one Game screen — the Feed rail (collapsible), the
  arena with the wave line, and the right column carrying time,
  Health, kills, deaths, the player rows, the viewer and the inspector
  — plus the Modules screen and the Pregame overlay. The navbar carries
  game, modules and the connection truth as online, connecting,
  offline. Escape always returns to the Game screen.
- Pregame: the overlay shows the join steps, the join code fetched from
  the service's pregame-only `/join-code`, the joined-player count, the
  kill-reward rate, a three-picture primer, and a start button anyone
  may press; the screen beneath it is not interactable. It does not
  list player names. A reload of a running world never shows the
  overlay, and the endpoint answers 404 once running.
- A player row is a read: the vanity name (falling back to the join
  name), credits with a coin mark, and energy and Tower usage bars with
  numbers. The name links to the player's registered public site. A
  player is not a selection; only a Tower or an enemy fills the viewer
  and inspector. The viewer answers a Tower's Module preview or an
  enemy's glyph; an enemy also carries its bestiary description. The
  boss rounds are flagged; the special enemy is tinted, and a click
  names its buff.
- The Modules screen is read-only: the loaded Modules by player, what
  runs, the zoomed Tower camera as drawn, and the program graph. A
  node's hover tooltip carries its human description, type, energy,
  ticks and fields. No full-screen inspector or Feed screen may exist.
- A Module may carry a cosmetic block — tower skin, projectile skin and
  fire sound. The sim stores it and never reads it; the arena and the
  sound kit resolve it, and an unknown value falls back to standard.
  Cosmetics must never change damage, range, timing or targeting.
- The Feed rail carries authored rows and the three boundary events
  with their authors colour-coded, newest at the top; other world rows
  stay in the sim. New rows never yank a reader who has scrolled into
  the history.
- The arena must draw at the frame clock over 20 Hz rows through
  synced motion segments, must sit at least one sample behind the
  newest row, and must never extrapolate. The tick rate must come from
  the generated Rust mirror, never a client constant. Impact effects
  must be a synthesis from rows and timing; the client must never
  claim a damage type it cannot know. Reduced motion must keep the
  marks and drop the particles.
- The client must import the catalogs from `data/game/` and must treat
  `data/schema/` as their shape authority. The generated snapshot must
  carry code constants only; a snapshot and table mismatch must be a
  deploy error.
- The client must use the same-origin `/stdb/` shape and must never
  branch on environment.
- The two showcases must stay development-only entries that never
  enter the product navigation: the arena showcase is the scripted
  battle; the canvas showcase is the only canvas showcase, a read-only
  Module gallery that must never mount an arena.
