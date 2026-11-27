# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **The spectator (primary and only web user).** Lands on the web UI to
  _watch_ the live world: waves rolling, modules holding, programs visibly
  at work, and the journal explaining why the defense changed. Judges and
  onlookers during the fly.io hacksgiving demo, and the player checking in
  on the run between agent turns. Watching needs no login and no control.
- **The player (outside this UI).** Plays by steering a modified
  pi-coding-agent. That steering surface is not decided here and is not part
  of `htd-web`; the browser never offers editing, gating or world controls.

## Product Purpose

Harness TD is an agentic incremental tower defense: the tower is a program.
Every defense module runs an agent-written visual node program (flow nodes +
value nodes, JSON); the server validates it and hot-swaps it mid-wave — a
valid load changes behavior within one tick. Built as the fly.io hacksgiving
entry. Success: a visitor watches the world and the journal and understands
within seconds that the defense executing was written by an agent the player
steers.

## Positioning

The only tower defense where the defense is code running on a server the
player cannot touch: sprite freedom cannot corrupt the game. A modified
pi-coding-agent writes programs headlessly through the same public API the
client reads (`scripts/push-program.mjs` is the headless proof); the naive
boot program is deliberately beatable so the world leaks until an accepted
load changes it.

## Operating Context

- One fly.io sprite runs the whole game: SpacetimeDB standalone, a Phoenix
  frontman (SPA host + allowlisted `/stdb` proxy), the game module. The world
  runs while the sprite is awake, freezes on pause.
- Waves run 60 s (1200 ticks at 20 Hz); clients subscribe to all public
  tables and receive rows at 20 Hz. Mid-wave loads by the external author
  are expected.
- Local dev runs the same stack on loopback; the SPA never branches on
  environment (`/stdb/` same-origin shape via vite proxy).
- Demo situation: a screen visible from a distance, glanced at during
  conversation, expected to explain itself without narration.

## Capabilities and Constraints

- The SPA's runtime dependency is the SpacetimeDB SDK only; the target
  browser is read-only: board, inspector and journal, with no editor, gate
  or world controls. The field is one canvas renderer.
- The client mirrors the module's public vocabulary through a generated
  snapshot (`rust_snapshot.json`) and generated bindings; both regenerate from
  the Rust module.
- Refusal codes (`E_*`) are the validation authority of the server. A refused
  load leaves the old program running; the journal records the refusal with
  its measured reason.
- Wave modifiers (Surge, Armored, Swarm, elites) exist server-side with
  generated bindings; the UI does not surface them yet.
- **Open product decision:** the steering surface for the external author
  is outside this SPA and is undecided; viewing stays open.

## Brand Commitments

- The name: **harness-td** (rendered lowercase in the incumbent UI).
- The framing line in the incumbent boot copy carries the product's voice:
  "the tower holds the line while the world runs — rewrite its modules to
  survive." Treat the voice (present-tense, imperative, unadorned) as
  representative; exact copy is not pinned.

## Evidence on Hand

- A working local stack (SpacetimeDB + Phoenix + vite dev) and a live world to
  watch; headless proof passes 11/11 assertions.
- Incumbent captures: `.impeccable/review/incumbent-desktop.png`,
  `.impeccable/review/incumbent-mobile.png`.
- The design record: `docs/architecture.md` in this repo; sketches in
  `slides/` illustrate it.
- No marketing site, no press, no testimonials, no logos. Do not fabricate any.

## Product Principles

1. **The world is the show.** The first face of the product is the live
   arena; spectating needs no interaction to reward.
2. **The program is the protagonist.** Agent-written, player-steered code
   must be legible in what the defense does — the design dramatizes programs,
   not chrome.
3. **Server authority is the story.** The barrier — the browser cannot touch
   the running game, and only the author may load a program — is the
   differentiator; show it.
4. **Fun over console.** A gray developer console that buries the game's
   drama is the failure mode; the game is for fun.
5. **Live honesty.** Everything shown streams from the real 20 Hz world — no
   canned loops, no fake data.
6. **The journal is the memory.** Module-measured facts and agent-posted
   intent share one timeline by tick; a reader can see what changed and what
   it cost without reading a transcript.
