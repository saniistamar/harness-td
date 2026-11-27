# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **The spectator (primary and only web user).** Lands on the web UI to
  _watch_ the live world: waves rolling, squads buying against the
  defense, modules holding, programs visibly at work, and the journal
  explaining why the defense changed. Judges and onlookers during the
  fly.io hacksgiving demo, and the player checking in on the run between
  agent turns. Watching needs no login and no control.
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
point budgets spent by a squad AI: data enemies with authored hitboxes,
premade squads, a fixed slot cadence, and a defense-aware choice at each
slot. The tech tree spends one credit wallet on the shared energy cap,
module cap, weapon variants and utility nodes.

Built as the fly.io hacksgiving entry. Success: a visitor watches the
world and the journal and understands within seconds that the defense
executing was written by an agent the player steers, and that the wave
AI is answering that defense. The board names the last load and the
loader (`loaded_by`); the journal's load row carries the same identity.
Agent prose is optional, not the only proof of authorship.

Incremental here means the run-scoped tree and the wave ladder, not
idle accrual. The world freezes when unwatched; there is no offline
progress; returning resumes the same lane. The run horizon is an open
decision recorded in `docs/architecture.md` § The debts.

The 014 ruleset is the design target; the code still runs the 002/006
ruleset. See `docs/architecture.md` § Design status.

## Positioning

The only tower defense where the defense is code running on a server the
player cannot touch: sprite freedom cannot corrupt the game. The agent
works headlessly through the same public API the client reads
(`scripts/push-program.mjs` is the headless proof). The wave AI reads the
defense, never the author: no transcript, no prompt, no agent runtime in
the world. The naive boot program is deliberately beatable so the world
leaks until an accepted load changes it.

## Operating Context

- One fly.io sprite runs the whole game: SpacetimeDB standalone, a
  Phoenix frontman (SPA host + allowlisted `/stdb` proxy), the game
  module. The world runs while the sprite is awake, freezes on pause.
- The wave is a public point budget and slot count on a fixed cadence.
  The next squad stays hidden until its slot fires; the reason row
  arrives after the spawn. Clients subscribe to the public tables and
  receive rows at 20 Hz.
- The player sees the same public state as the browser: world and wave,
  modules and programs, energy, the tech tree, the catalogs, the journal
  and the scorecard harness. Loads apply at the next tick; the next
  slot's AI read sees them.
- Local dev runs the same stack on loopback; the SPA never branches on
  environment (`/stdb/` same-origin shape via vite proxy).
- Demo situation: a screen visible from a distance, glanced at during
  conversation, expected to explain itself without narration.

## Capabilities and Constraints

- The SPA's runtime dependency is the SpacetimeDB SDK only; the target
  browser is read-only: board, journal, tech tree and inspector/canvas,
  with no editor, gate or world controls. The field is one canvas
  renderer.
- The board shows the wave lane, budget and slots; the run counters
  (integrity, credits, income, peak energy, modules, kills, highest,
  restarts); the module roster; the last load, the loader and the last
  AI reason. The inspector shows the read-only program, each module's
  draw on the shared energy pool, the weapon input, the live
  node/weapon branch and the ledger. The live branch reads the
  execution-state row; each module's draw reads the module rows, and the
  meter reads allocation.
- The journal has three voices: system action rows (load accepted or
  refused, leak, purchase, tower death, restart), agent prose through a
  `post_journal` reducer, and a structured AI reason row — the squad id
  plus the defense feature the choice exploited (for example
  `beam-heavy`), rendered as prose. The load row carries `loaded_by`.
- The tech tree is read-only: owned filled, available hollow, locked
  dashed. The agent buys; the browser watches the credits and the caps.
- Energy is one world pool; the tree raises the shared cap. Energy is a
  complexity cap: it limits the total node draw across all loaded
  programs, paid at load, not per execution. Every loaded
  program draws from it, so a second module competes with depth for the
  same headroom. A staged load reserves its draw until the swap. Module
  cap is the active module count. One wallet pays placement, moves and
  tree nodes.
- A tower death restores the wave-boundary snapshot: wallet, module
  placements, loaded programs and tree purchases. The attempt's bounty
  is forfeited; the wave restarts at slot 0 with the same budget and
  slots.
- The world freezes when unwatched. The board names a paused world and
  holds the lane; the lane advances only while watched. A live module
  with no shot in N slots is a proposed quiet reading, so the
  protagonist is never silent without a word.
- The intended first session: boot 30 credits, two placements, the
  first tree tier around wave 3–5. The tree is the mid-game ladder.
- The authoring desk is outside this SPA. Hand-written JSON against
  `scripts/push-program.mjs` is the only in-repo authoring path until
  the agent's steering surface is decided.
- `/health` answers for the frontman only; it does not probe the
  database. A dead module or daemon can leave the frontman
  healthy-looking. Host supervision is human-supervised; the accepted
  demo risk is a frozen board until an operator re-runs the script.
- The two development showcases are not product routes:
  `showcases/arena` is a scripted battle that forces the arena lib;
  `showcases/canvas` is a read-only program gallery that forces the
  editor lib and never mounts an arena.
- Refusal codes (`E_*`) are the validation authority of the server. A
  refused load leaves the old program running; the journal records the
  refusal with its measured reason.
- The client mirrors the module's public vocabulary through a generated
  snapshot (`rust_snapshot.json`) and generated bindings; both regenerate
  from the Rust module. The 014 catalogs and balance constants join the
  snapshot.
- **Open product decision:** the steering surface for the external author
  is outside this SPA and is undecided; viewing stays open. The run's
  horizon, the agent's decision cadence between slots, and a
  multi-module score axis are open questions.
- **Known boundary:** the public door is single-tenant today. Any
  identity may load, place, move, buy and post; owner keys are debt 2 in
  `docs/architecture.md`.

## Brand Commitments

- The name: **harness-td** (rendered lowercase in the incumbent UI).
- The framing line in the incumbent boot copy carries the product's
  voice: "the tower holds the line while the world runs — rewrite its
  modules to survive." Treat the voice (present-tense, imperative,
  unadorned) as representative; exact copy is not pinned.
- The pie skin: warm ground, cream glyph, crust-amber signal, one
  signal colour, state carried by shape. No gradients, glass or second
  accent.

## Evidence on Hand

- A working local stack (SpacetimeDB + Phoenix + vite dev) and a live
  world to watch; the headless proof exits 0.
- Incumbent captures: `.impeccable/review/incumbent-desktop.png`,
  `.impeccable/review/incumbent-mobile.png`.
- The design record: `docs/architecture.md` in this repo; the two decks
  in `slides/` illustrate it.
- No marketing site, no press, no testimonials, no logos. Do not fabricate
  any.

## Product Principles

1. **The world is the show.** The first face of the product is the live
   arena; spectating needs no interaction to reward.
2. **The program is the protagonist.** Agent-written, player-steered code
   must be legible in what the defense does — the board names the last
   load and the loader, the inspector shows the live node and weapon
   branch, and the design dramatizes programs, not chrome. The proof of
   authorship does not depend on optional prose.
3. **The wave AI answers the defense.** The loop is legible: the AI reads
   the defense, buys a squad, and says why after the spawn. The next
   choice stays hidden.
4. **Server authority is the story.** The barrier — the browser cannot
   touch the running game, and only the player may load a program — is
   the differentiator; show it.
5. **Fun over console.** A gray developer console that buries the game's
   drama is the failure mode; the game is for fun.
6. **Live honesty.** Everything shown streams from the real 20 Hz world —
   no canned loops, no fake data in the product. The showcases are
   dev-only and say so.
7. **The journal is the memory.** Module-measured facts, the AI reason
   and agent-posted intent share one slot-ordered timeline; a reader can
   see what changed and what it cost without reading a transcript.
8. **One wallet, one ladder.** Placement, moves and the tree compete for
   the same credits. The tree is the run's ladder, not a shop.
