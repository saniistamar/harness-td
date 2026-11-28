---

kind: reference
profile: repo-docs/1
title: harness-td architecture
---

# harness-td architecture

This document states the musts of harness-td. It does not narrate the
implementation. The sketches in `slides/` carry the intent; the docs
state the requirements and the docs win a conflict; the code on HEAD is
the runtime for local dev; the workshop journal is history; a content
report is generated output; `data/schema/` owns the data shapes. A
reader needs none of those to read this document.

The label is **agentic incremental tower defense**. Incremental means
the run-scoped tree and the wave ladder, never idle accrual. The run is
endless; the competition is the stopwatch. The world freezes when
unwatched; there is no offline progress; returning resumes the same
lane.

## The appliance

- One fly.io sprite must run the whole game: SpacetimeDB standalone, a
  Phoenix frontman (SPA host and allowlisted `/stdb` proxy), and the
  game module. The browser must talk to the frontman only.
- The public door must admit exactly the audited SDK routes — the
  websocket token mint and the subscribe upgrade. Everything else
  under the proxy must answer 404: publish, SQL, metrics, admin,
  unknown routes, and the loopback procedure surface.
- `/health` must answer for the frontman only and must not probe the
  database. A dead module or daemon may leave the frontman
  healthy-looking; the accepted demo risk is a frozen board until an
  operator re-runs the setup script.
- The world must run while the sprite is awake and must freeze on
  pause. A resumed host must step the sim exactly one tick — never
  catch-up — and must count the skip in a public pause counter.
- Recovery is human-supervised. The setup script must be idempotent:
  it must publish only when the wasm hash differs from the published
  one, must never silently re-own a world, and must re-supply every
  secret on every publish. A lost owner directory must fail the
  publish by design: restore the directory or delete the database.
- Secrets must live on the sprite host, never in the repo and never in
  the client. The seed must be a declared required publish key, so a
  publish without it fails validation. The deploy order must flip the
  URL public last; the allowlist, not the order, is the wall.

## The module and the world

- One wasm module must own the language, the world and the economy.
  One database must hold one world, keyed by the module's database
  identity; every world-scoped row must carry that identity key, so
  per-player worlds under a future master stay additive.
- Entity ids must be core-assigned, never database sequences, so the
  sim's id space round-trips through the rows.
- `init` must issue the world, start the 20 Hz tick, and preload a
  deliberately naive boot program: the world must boot beatable and
  visibly leaking.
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

- A program must be JSON with `nodes` and `edges`. Flow nodes execute;
  value nodes are pure functions evaluated at the consuming flow
  node's entry, memoized within the capture and tick-free.
- Node tick costs and energy costs must live in the catalog, never in
  hand-tuned code, so retuning is a catalog edit and the schema keeps
  step.
- Movement lives inside programs. `flow.target` must set the module's
  target mode — `nearest`, `strongest` or `advanced` — as module
  configuration, not world state; a hot swap must reset it to
  `nearest`. `flow.init` must run exactly once per program start.
- Weapons must be value nodes over the weapon catalog; `flow.fire`
  must take a weapon input and shoot along the heading, with the
  aiming policy in `flow.target`. A program must switch weapons by
  wiring a selector into the fire node's weapon port.
- `value.if` must be a typed value-level select: both branches must
  share one value type, a mismatch must refuse at compile, and both
  wired branches must count toward the load-time allocation.
- The decide family must ask its questions through the oracle queue
  (below) and must occupy the frame for its catalog consult cost.
  `value.decision` must be one last-writer-wins register per module.
- The world vocabulary in value nodes must own the tag enum; the enemy
  catalog's tags must be a subset of it.

### Energy

- Energy must be one world pool and a complexity cap: it must limit
  the total node draw across all loaded programs, paid at load, never
  per execution.
- A module's draw must be the sum of its program's node costs plus
  each wired weapon record's energy. Live usage is the sum over live
  modules. Allocation must be live usage plus staged reservations, and
  peak energy must be that allocation's peak.
- A load must be measured with the candidate in place — allocation
  less the target module's reservation plus the candidate's draw —
  and must refuse over the cap, leaving the old program running. A
  staged load must reserve its draw until the swap, so a second load
  cannot spend the same headroom; removing a module or clearing its
  program must free the draw.
- The tree must raise the shared cap through one-off nodes and
  repeatable ladders. A purchase must move the cap, never the
  allocation, so it cannot free a reservation.
- The module count must be capped; a placement past the cap must
  refuse.
- A node def must name the tree node that unlocks it, and every
  unlock reference must resolve to a real tree node. The tree is
  data; the agent queries it and the browser reads it.

### Refusals and hot swap

- Refusals must carry structured `E_*` codes in deterministic order;
  the vocabulary is server authority. A refusal must debit nothing.
- A refused load must leave the old program running and must journal
  the refusal with its measured values.
- An unknown enemy id, an unknown reference, a malformed program, an
  oversized program, and a locked or maxed purchase must refuse with
  codes.
- A valid load must stage and apply at the next tick; the next
  boundary's plan must be the first AI read that sees it.
- Swap must work by node identity: the same id and type must keep the
  in-flight frame; a vanished or retyped node must restart the
  program at `start`.
- Value evaluation must run under a step budget. Exhaustion must clamp
  the capture, must proceed the tick, and must surface the refusal.
  The cap must be unreachable for valid programs.

## The wave model

- The enemy must be a record with fields — id, glyph, authored hitbox,
  hp, speed, leak damage, bounty, point cost and tags; the shield
  carries its front arc as an authored field. The code must carry no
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
  first spawn. It must read a typed `DefenseProfile` built from
  public state — module count, wired weapon families, peak energy,
  module cap, leaks, kills, integrity and node types — and must never
  read a journal, a program, a prompt or the aiming policy. It must be
  constructed unaware of the agent. The profiles are public; the
  per-tag weights are not.
- The plan must stay hidden in a private row; a fired spawn must
  become a public fired-spawn row in fire order — the plan's public
  trace. The plan's ticks must be wave-relative simulated ticks, so a
  host pause must cost a wave nothing. A mid-wave load must change the
  next boundary's plan, never the plan in flight.
- The wave must end only when every planned spawn has fired and every
  member of every fired squad has arrived. The clear tick is the
  split. There must be no fixed wave timer and no countdown.
- A tower death must re-plan the wave with a fresh nonce, and nothing
  must roll back: the wallet, placements, loaded programs and tree
  purchases must stay. Integrity must refill, every slot must be
  ready, and the clock must keep running. A death is a legal concede
  that costs time.
- A missing plan row over a live field must hold: no fresh plan may
  land on a live field. The AI must plan at the field's clear.

### The stopwatch

- Elapsed time must be `tick − run_start_tick`. The tick counter must
  advance only on simulated ticks, so pauses must be excluded by
  construction. The stopwatch must be the only time read; no countdown
  may ride it.
- Run start is world init or reset. A run row must carry the run
  ordinal and the live restart count; a split row per wave must carry
  the wave, its clear tick and the run ordinal as of the clear. Runs
  and splits must persist across resets. There must be no personal
  best and no leaderboard service.

## The economy

- A kill must pay the record's bounty, pinned at `points / 2`. The
  wave multiplier and any bounty curve must not exist.
- A per-wave paid counter must cap the payout at half the wave budget
  and must survive a death restart, so a re-attempt can chase only the
  unearned remainder and dying cannot farm a wave. Income must grow
  with the budget alone.
- One wallet must pay everything: placement, moves and the tree. The
  numbers live in the economy catalog. Removal must refund nothing.
- The tree's ladder costs must wall out against linear income by
  design: the tree is the mid-game ladder, not a shop.

## The journal

- The journal must keep two voices on one arrival-ordered feed: the
  player's acts — load accepted, load refused, place, remove, purchase,
  reset, and the posted prose — and the world's answers — leak, tower
  death (folded with its restart count), wave clear with the split.
  Movement writes no row: positions live on the module rows. The load
  outcome and the reset boundary never fold.
- Rows must aggregate per kind per tick: a leak row must carry the
  count and the damage. Load outcomes and resets are the exceptions
  (a caller reads its own row; each reset is its own run boundary). No spawn row, no AI voice and no reason row
  may exist. What spawned is the fired-spawn trace; why a squad is
  there reads at game speed through glyph and formation.
- The wave-clear row must carry the wave's squad composition and the
  split, never a per-spawn history.
- The journal must be append-only except the same-kind fold within one
  tick: the folded row updates in place and the client merges it by id.
  It must be capped, oldest dropped. Prose must refuse empty and
  oversized posts.

## The scorecard

- The scorecard must run reference programs against squad situations
  through the same pure sim core the live tick runs. It must measure
  the live planner against the whole roster: no cell may narrow the
  planner's candidates below the roster the live world fields.
- The pins are contrasts, not exact zeros, and every weapon family
  must have a worst read:
  - The wave family must clear packs and fold to the tank column.
  - The grenade family's worst read must be the fast squad.
  - The mixed program must pay for both families in energy: it must
    cover the beam's and the shell's gaps only by spending for both.
  - Boot must never fire; every program that fires back must leak no
    more than boot at the same seed.
- A retune that shifts a contrast must re-pin it deliberately. The
  scorecard is a test contract, not a spectator score. The matrix is
  not a multi-module measurement.

## The player API

- The agent is a player outside the system. It must call public
  queries and public actions; the world must hold no agent runtime and
  must read no transcript. Nothing may record which identity acted.
- Queries must cover: world, wave and run (integrity, credits, budget,
  slot readiness, stopwatch inputs); modules and programs (the roster,
  programs in force, pending loads, the energy cap, allocation, each
  module's draw and reservation, target mode, live execution state);
  the catalogs; the tech tree states; the journal feed; the scorecard
  harness.
- Actions must cover: load a program, place or remove a module, buy a
  tree node, post journal prose, reset the world. The door (`htdctl`)
  is the only player client: ten verbs, a stamp on every output, and a
  daemon that holds the one socket and tapes the journal past the
  module's ring. The seat (`pie`) is a composed pi distro over the same
  door; a harness without a shell plays through its own.
- Errors must be data: `E_*` codes and measured values.
- The public door is single-tenant today: any identity may act. That
  is a design risk (see PRODUCT.md § Design risks), not an
  authorization model.

## The oracle

- The oracle queue must be the module's only egress. The module must
  never open a socket; the frontman must be the sole executor, running
  under a claimed system role over loopback only.
- The role must be a capability: the claim row must store only a token
  digest, every privileged call must verify in constant time, and a
  wrong token must refuse. The supported recovery for a lost token is
  delete and republish.
- A decide frame must stay occupied and poll. One decide must pend per
  module. A duplicate question inside the dedup window must reuse the
  pending row; a re-ask after the answer landed must consume the
  stored answer without a second executor call.
- Dispatch must be at-most-once. The frame timeout must be strictly
  shorter than the request lifetime, so a live frame's request always
  survives.
- Degradation must be public world state. Any fallback answer must set
  the degraded bit, only a real answer must clear it during play, and
  a reset must start undegraded. Fallback draws must be agent-opaque.
- The question digest must salt with a per-world private value set
  once and never rotated, so the digest is not a public commitment to
  a guessable question. Any future value node that reads non-public
  state into a decide input must fold that state's secrecy into the
  digest or stay out.

## The client

- The browser must be a read-only spectator: no gate, no editor, no
  workspace, and no placement, removal, reset or push control. The
  steering surface lives outside this SPA.
- The screen model: one board screen — the arena stage, the board
  column and the records column carrying the latest journal rows over
  a tree branch summary — plus three full screens opened from the
  column: the inspector, the journal and the tech tree. Escape must
  always return to the board.
- The inspector must show the module roster, the shared energy meter
  with each module's draw, a read-only canvas with the executing node
  marked, the ledger, the target mode, the live node/weapon branch, a
  journal panel and an empty state.
- The board column must carry the stopwatch row, the wave headline,
  the budget readout, the slot refill marks (when a spawn can happen,
  never what), the roll, the roster and the seven counters. The
  stopwatch is the only clock; the tower is the clock face's centre.
- The tech tree screen must be read-only: owned filled, available
  hollow, locked dashed, the ladder tiers rendered as their tier rule.
  The agent buys; the browser watches.
- The journal screen must unroll the two voices on the run-relative
  clock with the split table beneath the rows.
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
  program gallery that must never mount an arena.
