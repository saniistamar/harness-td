# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **The spectator (primary and only web user).** Lands on the web UI to
  _watch_ the live world: waves rolling, squads arriving on the plan's
  schedule, modules holding, programs visibly at work, and the journal
  carrying the run's system context and the agent's prose. Judges and
  onlookers during the fly.io hacksgiving demo, and the player checking
  in on the run between agent turns. Watching needs no login and no
  control.
- **The player (outside this UI).** Plays by steering a modified
  pi-coding-agent. The agent is a player: it calls public queries and
  public actions to read the world, load programs, place modules, buy
  tech-tree nodes and post to the journal. That steering surface is not
  decided here and is not part of `htd-web`; the browser never offers
  editing, gating or world controls.

## Product Purpose

Harness TD is an agentic incremental tower defense: the tower is a
program. Every defense module runs an agent-written visual node program
(flow nodes + value nodes, JSON); the server validates it, the module
interprets it every tick, and a valid load hot-swaps mid-wave. Waves are
arranged at the boundary over slot cooldowns: data enemies with authored
hitboxes, premade squads with authored scores, one global cooldown, and
a hidden plan per wave — the whole arrangement is defense-aware, set
before the first spawn, and surfaces only as each spawn fires. The tech
tree spends one credit wallet on the shared energy cap, module cap,
weapon variants and utility nodes.

Built as the fly.io hacksgiving entry. Success: a visitor watches the
world and the journal and understands within seconds that the defense
executing was written by an agent the player steers, and that the wave
AI is answering that defense. The journal's load rows name what the
modules accepted and refused; the inspector shows the live program.
Agent prose is optional, not the only proof of authorship.

Incremental here means the run-scoped tree and the wave ladder, not
idle accrual. The world freezes when unwatched; there is no offline
progress; returning resumes the same lane. The run is endless — the
competition is the stopwatch — and what an endless run converges to is
an open design risk (see Design risks).

The ruleset is built and runs on the appliance; `docs/architecture.md`
states the musts.

## Positioning

The only tower defense where the defense is code running on a server the
player cannot touch: sprite freedom cannot corrupt the game. The agent
works headlessly through the same public API the client reads
(`htdctl` is the headless door and its proof). The wave AI reads
the defense, never the author: no transcript, no prompt, no agent
runtime in the world. The naive boot program is deliberately beatable so
the world leaks until an accepted load changes it.

## Operating Context

- One fly.io sprite runs the whole game: SpacetimeDB standalone, a
  Phoenix frontman (SPA host + allowlisted `/stdb` proxy), the game
  module. The world runs while the sprite is awake, freezes on pause.
- The wave is a public point budget, slot count and slot refill marks.
  The whole plan stays hidden until each spawn fires; what fired is the
  public fired-spawn trace, and the wave-clear row carries the split
  and the squad composition. No reason row exists: what a squad is
  reads at game speed through glyph and formation. Clients subscribe to
  the public tables and receive rows at 20 Hz; the stopwatch is the
  only time read and pauses never enter it.
- The player sees the same public state as the browser: world, wave,
  run and splits, modules and programs, energy, the tech tree, the
  catalogs, the journal and the scorecard harness (a test contract: the
  scorecard is a fixed-seed benchmark, never a spectator score). Loads apply at the
  next tick; the next boundary's plan is the first AI read that sees
  them.
- Local dev runs the same stack on loopback; the SPA never branches on
  environment (`/stdb/` same-origin shape via vite proxy).
- Demo situation: a screen visible from a distance, glanced at during
  conversation, expected to explain itself without narration.

## Capabilities and Constraints

- The SPA's runtime dependency is the SpacetimeDB SDK only; the target
  browser is read-only. A global strip carries the brand, the four
  reading doors and the connection truth on every screen. The board
  screen pairs the arena stage with a run-ladder rail: vitals, compact
  module chips, the chat journal and a fixed scoreline with the tree door.
  The inspector, the journal and the tech tree open as full screens from the
  strip; Escape always returns to the board. There is no editor, gate or
  world control anywhere. The field is one canvas renderer.
- The rail's vitals carry the wave, budget, slot refill marks and the roll;
  the stopwatch rides over the arena as one clock. The module lane shows
  numbered chips only: hover or focus opens a transient program detail,
  click opens the inspector. No program state sits on the panel at rest.
  The scoreline carries four large numbers — integrity, credits, income/min,
  kills — with run memory and the tree ladder line beneath.
- The inspector is a full screen: the module roster, the shared energy
  meter with each module's draw, a read-only canvas with the executing
  node marked, the ledger, the target mode, the live node/weapon
  branch, a journal panel and an empty state. The live branch reads
  the execution-state row; each module's draw reads the module rows,
  and the meter reads allocation.
- The journal spectates the player: PLAYER rows (load accepted or
  refused with the program's label, place, remove, purchase, reset,
  the posted prose) and WORLD rows (leak, tower death with its restart
  count, wave clear with the split). No move row, no AI voice, no spawn
  row, no reason row; the wave-clear row carries the squad composition,
  the reset row divides the runs, and the split table beneath the rows
  is the stopwatch's per-wave memory. A refused load is a row state,
  and the old program stays live. The browser filters per-tick leaks and
  all but the latest tower death from the journal it shows — the module
  keeps the full authoritative record. What remains is authorship and
  outcome, two aligned voices in the rail's chat.
- The tech tree is read-only: owned filled, available hollow, locked
  dashed; the ladder tiers render as their tier rule. The full DAG is the
  tech tree screen; the scoreline's ladder line carries the owned count
  and the next rung. The agent buys; the browser watches the credits and
  the caps.
- Energy is one world pool; the tree raises the shared cap through
  one-off nodes and the repeatable ladders. Energy is a complexity
  cap: it limits the total node draw across all loaded programs, paid
  at load, not per execution. Every loaded program draws from it, so a
  second module competes with depth for the same headroom. A staged
  load reserves its draw until the swap, and the meter reads
  allocation — live draws plus staged reservations. `E_ENERGY` refuses
  at the load; `E_MODULE_CAP` refuses at placement. One wallet pays
  placement, moves and tree nodes — bounty is flat (`points / 2`) and
  each wave's payout caps at half its budget.
- A tower death re-plans the wave with a fresh nonce and nothing rolls
  back: the wallet, placements, loaded programs and tree purchases
  stay; integrity refills, every slot is ready, and the clock keeps
  running. The unearned pool is the only bounty a re-attempt can chase.
- The world freezes when unwatched. The board names a paused world;
  the plan's ticks are wave-relative, so a pause costs nothing to the
  wave and the stopwatch never counts it. A live module with no shot
  in N slots is a proposed quiet reading, so the protagonist is never
  silent without a word.
- The intended first session: boot 30 credits, two placements, the
  first tree tier around wave 3–5. The tree is the mid-game ladder;
  its cap ladders wall out by design against flat income.
- The authoring desk is outside this SPA. `htdctl` and the `pie` seat
  are the only in-repo authoring path; the browser only reads.
- `/health` answers for the frontman only; it does not probe the
  database. A dead module or daemon can leave the frontman
  healthy-looking. Host supervision is human-supervised; the accepted
  demo risk is a frozen board until an operator re-runs the script.
- The two development showcases are not product routes:
  `showcases/arena` is the scripted battle; `showcases/canvas` is the
  only canvas showcase, a read-only program gallery that never mounts
  an arena.
- Refusal codes (`E_*`) are the validation authority of the server. A
  refused load leaves the old program running; the journal records the
  refusal with its measured values.
- The client mirrors the module's code constants through a generated
  snapshot (`rust_snapshot.json`) and generated bindings; both
  regenerate from the Rust module. The catalogs are `data/game/` — the
  web imports them directly and validates them against `data/schema/`
  with `ajv`.

## Design risks

- **The run horizon.** The run is endless and the tree is finite; what
  a converged build faces — a wall, a plateau, or a reset that carries
  something — is an open decision.
- **The single-tenant public door.** Any identity may load, place,
  move, buy and post. There are no owner keys and no authorization
  model; the open door is the accepted shape of the demo.
- **The missing multi-module score axis.** The scorecard measures one
  program against the whole roster; several cheap modules against one
  mixed program has no score yet.

## Brand Commitments

- The name: **harness-td** (rendered lowercase in the UI).
- The framing line in the boot copy carries the product's voice: "the
  tower holds the line while the world runs — rewrite its modules to
  survive." Treat the voice (present-tense, imperative, unadorned) as
  representative; exact copy is not pinned.
- The pie skin: warm ground, cream glyph, crust-amber signal, one
  signal colour, state carried by shape. No gradients, glass or second
  accent.

## Evidence on Hand

- A working local stack (SpacetimeDB + Phoenix + vite dev) and a live
  world to watch; the headless proof exits 0.
- Board captures: `.impeccable/review/incumbent-desktop.png`,
  `.impeccable/review/incumbent-mobile.png`.
- The requirements: `docs/architecture.md` in this repo; the decks in
  `slides/` sketch the intent.
- No marketing site, no press, no testimonials, no logos. Do not
  fabricate any.

## Product Principles

1. **The world is the show.** The first face of the product is the
   live arena; spectating needs no interaction to reward.
2. **The program is the protagonist.** Agent-written, player-steered
   code must be legible in what the defense does — the journal's load
   rows name what the modules accepted and refused, the inspector
   shows the live node and weapon branch, and the design dramatizes
   programs, not chrome. The proof of authorship does not depend on
   optional prose.
3. **The wave AI answers the defense.** The loop is legible: the AI
   reads the defense at the boundary and plans the whole wave —
   squads, slots, ticks, bearings — hidden until each spawn fires.
   What arrives reads at game speed through glyph and formation; the
   counter is the composition, not a printed reason.
4. **Server authority is the story.** The barrier — the browser cannot
   touch the running game, and only the player may load a program — is
   the differentiator; show it.
5. **Fun over console.** A gray developer console that buries the
   game's drama is the failure mode; the game is for fun.
6. **Live honesty.** Everything shown streams from the real 20 Hz
   world — no canned loops, no fake data in the product. The showcases
   are dev-only and say so.
7. **The journal is the memory.** Module-measured facts and
   agent-posted intent share one slot-ordered timeline in two voices —
   the ten system rows and the prose; the wave-clear row carries the
   split and the squad composition. A reader can see what changed and
   what it cost without reading a transcript.
8. **One wallet, one ladder.** Placement, moves and the tree compete
   for the same credits. The tree is the run's ladder, not a shop.
