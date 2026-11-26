# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **The spectator (primary).** Lands on the web UI to _watch_ the live world:
  waves rolling, modules holding, programs visibly at work. Judges and
  onlookers during the fly.io hacksgiving demo, and the player checking in on
  their world between edits. Watching is the default mode — no login, nothing
  to click first.
- **The player-author (secondary).** The same visitor in play mode: writing and
  tuning each defense module as a visual node program while waves run. Play is
  a separate mode, eventually locked behind auth; the mechanism is undecided.

## Product Purpose

Harness TD is an agentic incremental tower defense: the tower is a program.
Every defense module runs a player-written visual node program (flow nodes +
value nodes, JSON); the server validates it and hot-swaps it mid-wave — a
valid push changes behavior within one tick. Built as the fly.io hacksgiving
entry. Success: a visitor watches the world and understands within seconds
that the defense they see executing _is_ editable code.

## Positioning

The only tower defense where the defense is code running on a server the
player cannot touch: sprite freedom cannot corrupt the game. Agents write
programs headlessly through the same public API the SPA uses
(`scripts/push-program.mjs` is the headless proof); the naive boot program is
deliberately beatable so the world leaks until someone (human or agent)
rewrites it.

## Operating Context

- One fly.io sprite runs the whole game: SpacetimeDB standalone, a Phoenix
  frontman (SPA host + allowlisted `/stdb` proxy), the game module. The world
  runs while the sprite is awake, freezes on pause.
- Waves run 60 s (1200 ticks at 20 Hz); clients subscribe to all public
  tables and receive rows at 20 Hz. Mid-wave editing is expected.
- Local dev runs the same stack on loopback; the SPA never branches on
  environment (`/stdb/` same-origin shape via vite proxy).
- Demo situation: a screen visible from a distance, glanced at during
  conversation, expected to explain itself without narration.

## Capabilities and Constraints

- The SPA's runtime dependency is the SpacetimeDB SDK only; the editor is own
  DOM + SVG, zero deps; the field is one canvas renderer.
- The client mirrors the module's public vocabulary through a generated
  snapshot (`rust_snapshot.json`) and generated bindings; both regenerate from
  the Rust module.
- Refusal codes (`E_*`) are the validation authority of the server, mirrored
  client-side for pre-checks; a refused push leaves the old program running.
- Wave modifiers (Surge, Armored, Swarm, elites) exist server-side with
  generated bindings; the UI does not surface them yet.
- **Open product decision:** the gating mechanism for play mode ("password
  auth or something") is undecided; viewing stays open.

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
- The decision trail: workshop journals `harness-td/001…` (language, sprite
  appliance, RNG chain, wave presets).
- No marketing site, no press, no testimonials, no logos. Do not fabricate any.

## Product Principles

1. **The world is the show.** The first face of the product is the live
   arena; spectating needs no interaction to reward.
2. **The program is the protagonist.** Player-written code must be legible in
   what the defense does — the design dramatizes programs, not chrome.
3. **Server authority is the story.** The barrier — players can't touch the
   running game, only propose programs — is the differentiator; show it.
4. **Fun over console.** A gray developer console that buries the game's
   drama is the failure mode; the game is for fun.
5. **Live honesty.** Everything shown streams from the real 20 Hz world — no
   canned loops, no fake data.
