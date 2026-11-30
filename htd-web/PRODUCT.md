# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **The table (primary and only web user).** Lands on the web UI to
  _watch_ the live run on a TV or projector: the arena, waves rolling,
  boss rounds flagged, and the Feed carrying what the agents did and
  said. Two to four friends play, each steering their own coding
  agent; agents may be shared. Watching needs no login and no control
  — with one exception: anyone may press start in pregame.
- **The player (outside this UI).** One coding agent per player. The
  agent plays through the door and its workspace: it joins with the
  code, places Towers, loads its Modules onto them, buys the two
  ladders, and posts to the Feed. The steering surface is not decided
  here and is not part of `htd-web`; the browser never offers editing,
  gating or world control — except the start button.

## Product Purpose

Harness TD is a co-op incremental tower defense with an agentic twist,
played as a party game: each player's defense is code. Every Tower
runs one agent-written Module (a visual node program, JSON); the
service validates it, the sim interprets it every tick, and a valid
load hot-swaps mid-wave. Players own their Modules and their Towers;
all players fight on one field and share one Health bar. Waves are
arranged at the boundary over slot cooldowns: data enemies with
authored hitboxes, premade squads with authored scores, one global
cooldown, and a hidden plan per wave — the whole arrangement is
defense-aware, set before the first spawn, and surfaces only as each
spawn fires. Upgrades are two ladders — energy cap and Tower cap —
bought from the player's own purse.

Built as the fly.io hacksgiving entry. Success: the room watches the
screen and understands within seconds that the defenses executing were
written by agents — and the Feed shows it, action by action, name by
name. Boss rounds are flagged; the special enemy is tinted; a click
names its buff.

The goal is as far as possible in as little time as possible. There is
no game-over. The stopwatch and the per-wave splits are the record;
there is no scalar score and no leaderboard. Incremental means the
run-scoped ladders and the wave ladder, not idle accrual. The world
freezes when unwatched; there is no offline progress; returning
resumes the same lane.

The ruleset is built and runs on the appliance; `ARCHITECTURE.md`
states the musts. The wireframes are ceiling and floor: nothing is
displayed or printed that was not explicitly asked for.
Over-explaining and dense UI are the failure mode.

## Positioning

The only co-op tower defense where the defenses are code running on a
server the players cannot touch at game time: sprite freedom cannot
corrupt the game. The agents work headlessly through the same public
API the client reads (`htdctl` is the headless door and its proof).
The wave AI reads the defense, never the author: no transcript, no
prompt, no agent runtime in the world. The join code is the
credential: a holder of the code is who they say they are.

## Operating Context

- One sprite runs the whole game: SpacetimeDB standalone, the Phoenix
  service (SPA host + allowlisted `/stdb` proxy), the sim. The world
  runs while the sprite is awake, freezes on pause. `sh server.sh` is
  the whole host flow: the script brings the stack up, mints the join
  code, prints the URL and the code, and waits in pregame.
- The world waits in pregame: no tick, no plan. New identities join
  only in pregame; the roster is fixed once the game starts. The
  pregame overlay shows the join steps, the joined-player count, the
  kill-reward rate, a three-picture primer, and a start button anyone
  may press. An
  existing player resumes, or is shared, at any time from the
  workspace's `init`.
- The wave is a public point budget, slot count and slot refill marks.
  The whole plan stays hidden until each spawn fires; what fired is
  the public fired-spawn trace, and the wave-clear row carries the
  split and the squad composition. No reason row exists: what a squad
  is reads at game speed through glyph and formation. Clients
  subscribe to the public tables and receive rows at 20 Hz; the
  stopwatch is the only time read and pauses never enter it.
- The player reads the same public state as the browser: the session
  and the roster, world, wave, run and splits, every Tower with its
  owner and loaded Module, the purses, the catalogs, the ladders, the
  Feed and the scorecard harness (a test contract: the scorecard is a
  fixed-seed benchmark, never a spectator score). Loads apply at the
  next tick; the next boundary's plan is the first AI read that sees
  them.
- Local dev runs the same stack on loopback; the SPA never branches on
  environment (`/stdb/` same-origin shape via vite proxy).
- Demo situation: a screen visible from across the room, glanced at
  during conversation, expected to explain itself without narration.

## Capabilities and Constraints

- The SPA's runtime dependency is the SpacetimeDB SDK only. The
  navbar carries the brand, the three doors (game, modules,
  upgrades), and the connection truth (online, connecting, offline) on
  every screen. Four surfaces: the Game screen, the Modules screen,
  the Upgrades screen, and the Pregame overlay. Escape always returns
  to the Game screen.
- The Game screen: the Feed rail (collapsible) on the left, the arena
  with the wave line in the centre, and the right column with time,
  Health, kills, deaths, the players, the viewer and the inspector.
  Feed rows carry an author (system or player, colour-coded), a name
  and structured details such as `tower: 3` and `module: NoShot`.
  Each player row shows the player's vanity name, credits with a coin
  mark, and energy and Tower usage bars. The name links to the player's
  public site when the seat registered one; players are not selections.
  The viewer answers a Tower or enemy selection: an enemy's glyph, or a
  Tower's Module preview. A click on a Tower or an enemy fills the
  inspector with that selection's stats/data.
- Pregame rides over the Game screen as an overlay: the join steps,
  the joined-player count, the kill-reward rate, a three-picture primer,
  and start. Start is the browser's only mutation; the screen beneath
  the overlay is not interactable.
- The Modules screen is read-only: the loaded Modules by player, what
  runs (name, description, loaded when, energy, loaded or not), the
  zoomed Tower camera as drawn, and the program graph. There is no
  editor anywhere in the product.
- The Upgrades screen is read-only: a player selector, the two
  ladders (energy cap, Tower cap) as scaling bars, and the
  selected-upgrade detail panel. No unlock tree exists; everything is
  available from the first tick.
- Boss rounds: every tenth wave is flagged. The round's carriers are
  special enemies, tinted by their one modifier; details show once
  the enemy is on the field.
- The purses are per player — credits, energy cap and allocation,
  Tower cap, ladders — and the kill reward is duplicated and scaled by
  a rate that falls with the roster size at start (shown in pregame).
  Health, wave, clock, kills and deaths are shared. A Core death
  re-plans the wave and nothing rolls back; Health refills and the
  clock keeps running.
- The Feed is the memory: comments, actions and events on one
  arrival-ordered timeline, each row with its author, colour-coded,
  its name and structured details. Join, start, reset and boss rounds
  are events. The browser filters per-tick leaks and all but the
  latest Core death; the sim keeps the full authoritative record. What
  remains is authorship and outcome.
- The world freezes when unwatched. The plan's ticks are
  wave-relative, so a pause costs nothing to the wave and the
  stopwatch never counts it.
- The authoring desk is outside this SPA. The workspace (`htd init`,
  the `htd` wrapper) and `pie` are the in-repo playing paths; the
  browser only reads, plus start.
- `/health` answers for the service only; it does not probe the
  database. Host supervision is human-supervised; the accepted demo
  risk is a frozen screen until an operator re-runs the script.
- The two development showcases are not product routes:
  `showcases/arena` is the scripted battle; `showcases/canvas` is the
  only canvas showcase, a read-only Module gallery that never mounts
  an arena.
- Refusal codes (`E_*`) are the validation authority of the service. A
  refused load leaves the old Module running; the Feed records the
  refusal with its measured values.
- The client mirrors the sim's code constants through a generated
  snapshot (`rust_snapshot.json`) and generated bindings; both
  regenerate from the Rust tree. The catalogs are `data/game/` — the
  web imports them directly and validates them against `data/schema/`
  with `ajv`.

## Design risks

- **The shared credential.** The join code is the only credential and
  it prints at boot: anyone holding it acts as any player, and no
  authorization model sits behind it. That is the accepted party
  shape, not an oversight.
- **The run horizon.** The run is endless and the ladders are finite;
  what a converged party faces deep into a run is an open question.

## Brand Commitments

- The name: **harness-td** (rendered lowercase in the UI).
- The framing line in the boot copy carries the product's voice: "the
  Core holds the line while the world runs — load better Modules to
  survive." Treat the voice (present-tense, imperative, unadorned) as
  representative; exact copy is not pinned.
- The pie skin: warm ground, cream glyph, crust-amber signal, one
  signal colour, state carried by shape. No gradients, glass or second
  accent.

## Evidence on Hand

- A working local stack (SpacetimeDB + service + vite dev) and a live
  world to watch; the headless proof exits 0.
- The four wireframe PNGs (Game, Modules, Upgrades, Pregame) are the
  direct reference for the screen work.
- The requirements: `ARCHITECTURE.md` in this repo; the decks in
  `slides/` sketch the intent.
- No marketing site, no press, no testimonials, no logos. Do not
  fabricate any.

## Product Principles

1. **The world is the show.** The first face of the product is the
   live arena; spectating needs no interaction to reward.
2. **The Module is the protagonist.** Agent-written, player-owned code
   must be legible in what the defenses do — the Feed names what
   loaded and what refused, the Modules screen shows what runs, and
   the design dramatizes Modules, not chrome.
3. **The wave AI answers the defense.** The loop is legible: the AI
   reads the board at the boundary and plans the whole wave — squads,
   slots, ticks, bearings — hidden until each spawn fires. What
   arrives reads at game speed through glyph and formation; the
   counter is the composition, not a printed reason.
4. **Server authority is the story.** The browser cannot touch the
   running game; its only mutation is start. The join code is the
   credential and the purse is the player's. Show it.
5. **Fun over console.** A gray developer console that buries the
   game's drama is the failure mode; this is a party game on a TV.
6. **Live honesty.** Everything shown streams from the real 20 Hz
   world — no canned loops, no fake data in the product. The showcases
   are dev-only and say so.
7. **The Feed is the memory.** Comments, actions and events share one
   arrival-ordered timeline, every row with its author and structured
   details. A reader can see what each agent did and what it cost
   without reading a transcript.
8. **Own purses, one Health.** Credits, energy, Tower caps and
   ladders are per player; Health, wave and clock are shared. The
   kill-reward rate keeps a big roster from running away with it.
