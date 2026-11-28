---
version: 2
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface brief — htd-web spectator surface (index.html)

## Scope and mode

- Target: the board screen — the SPA first surface and the default
  screen of the live world.
- Mode: **Experience** — the work (the live world) leads from the first
  viewport; the interface recedes into announcements.
- Audience: spectators (demo judges, onlookers, the player checking in
  between agent turns). Watching needs no login and no control.

## Job, action, constraints

- Job: watch the live world and understand within seconds that the
  defense executing is agent-written code the player steered.
- Action: none required to watch. The records column names the three
  full screens — inspector, journal, tech tree — and Escape returns to
  the board. Nothing on the surface offers editing, gating or world
  control.
- Constraints: real 20 Hz rows only; zero runtime CDN dependencies;
  `biome check .` gate; the repo checks stay green.

## Direction contract

THESIS: The Board — the arena is the live world, the board is its
announcer; every state change arrives as an announcement, never as
chrome. This refuses the category-default IDE arrangement (chips over a
canvas, panels of controls) and the tool-console feel the brief named
as the failure mode.

OWN-WORLD: matte cabinet charcoal ground; ivory stencil flap cells with
a horizontal seam; one amber signal color; near-black arena ground with
faint warm rings. Flap caps in Saira Condensed; codes and data in
Spline Sans Mono; small print in Saira. Amber under-face revealed
mid-fold — the material itself carries state. No cards, no gradients,
no glass, no icons-as-glyphs.

STORY: the visitor lands, the world is already playing, the board
narrates — wave, stopwatch, module LIVE/STAGED/IDLE, counters, the load
rows naming what the modules accepted and refused — and the records
column summarizes the run: the latest journal rows over the tree branch
summary, each naming its full screen. Escape folds everything back to
the board. Defense = programs is legible from the roster.

FIRST VIEWPORT: the stage takes most of the width (the live circular
arena — tower, rings, converging glyphs). The board column and the
records summary column split the rest at full height. Board: engraved
wordmark plate, giant wave flap row, stopwatch row, slot refill marks,
module roster, counter rows, amber status plate. Records column: the
latest journal rows over the tree branch summary, one action from their
full screens.

FORM: candidate 6 of the grounded hand; seed key 33257a21. Raises
carried: one measured scale (star atlas), amber under-face overlap
(risograph), one shared graticule joining stage and board
(oscilloscope).

FINISH: unreviewed and undocumented is unfinished; this build ends with
the finish review, the verdict, DESIGN.md, and every shipping raster
carrying its provenance.

## 024 D7 — the alignment (this build)

The watch takes the pie deck's warmth and faces; the concept roll is not
re-run (the world is pinned by harness-td/024 D7).

- THESIS (unchanged, re-tempered): the arena is the live world, the
  board is its announcer. The ground is the deck's warm charcoal
  (`palette.bg #1a1210`), the field its near-black ground
  (`C.ground #140e0c`); the one signal is the deck's amber
  (`palette.accent #e0a24a`).
- OWN-WORLD: all nineteen `PALETTE` keys take a deck value (pinned by
  `tests/tokens.test.ts`). The tower is drawn as the deck's pie: a
  scalloped crust, six slice lines, a centre pin, the integrity arc on
  the threshold bands. The enemy archetypes are the deck's four faces:
  chaser triangle, swarm fork, tank hexagon, shield double ring. State
  is a shape; the health arc is one accent arc and only when damaged.
  Motion keeps three tokens: stroke ≥ 1.5 px, alpha floor 0.35, no
  radial glow. ARENA's placement ring is gone.
- STORY: the journal spectates the player — PLAYER and WORLD voices,
  wave dividers, a run divider on `reset`, a consequence line on a
  refused load. The records (journal summary over the tree summary)
  sit inside the board column.
- FIRST VIEWPORT: the stage takes the width; the board column (344 px)
  carries the records inside it; a stamp row (`tick · clock · the
  world's time`) sits under the stage. No tone word — the shipped 3 s
  stale plate owns staleness.
- FORM: the pie deck's screens — inspector, journal, tech tree — are
  the three full screens' references.
- FINISH (unchanged): the finish review, the verdict, DESIGN.md, and
  the captures' provenance.

## The run ladder — board composition revision (seed key 2209aeb2)

Council convened 2026-11-28; Anthony's run-ladder framing led, then the
user narrowed the spectator contract. This block replaces FIRST VIEWPORT
and STORY; the pinned world above is unchanged.

- THESIS: the rail is a run ladder, not an audit. The stage is the show,
  the chat journal is authorship and outcome, the scoreline is the score.
  Per-tick leaks and repeated program state do not serve a spectator.
- OWN-WORLD: unchanged. One shared strip in the deck's cabinet material
  serves every screen; no second HUD, no nested plates.
- STORY: the visitor sees the live arena, numbered module chips, two
  aligned journal voices and rising numbers. Program detail belongs to
  hover/focus and the inspector, never to the resting panel.
- FIRST VIEWPORT: a full-width global strip above a stage and a
  `clamp(460px, 34vw, 560px)` rail. Rail bands: wave/slots/caps (auto),
  module chips (auto), spectator chat (1fr, the only scroller), scoreline
  with tree ladder line (auto). The stopwatch overlays the arena. Stack at
  1100px.
- FORM: surface-scope composition inside the pinned pie world. The web
  filters leaks and all but the latest tower death; the module keeps the
  authoritative record. Hover or focus a chip for a transient detail card,
  click for the full program.
- FINISH: no leak row or program state on the resting panel; journal gets
  the freed height; docs amended in the same cutover. No commit before the
  user's rcc.
