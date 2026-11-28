---
version: 2
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface brief — htd-web watch (index.html)

## Scope and mode

- Target: the whole watch — the SPA first surface, its three screens
  and one overlay: **Game**, **Modules**, **Upgrades**, and the
  **Pregame overlay**. No inspector, Feed or tree full screens exist.
- Mode: **Experience** — the work (the live world) leads from the first
  viewport; the interface recedes into announcements.
- Audience: spectators (the table watching a TV or projector) and the
  players checking their own runs. Watching needs no login and no
  control — one exception: anyone may press start in pregame.

## Job, action, constraints

- Job: watch the live run and understand within seconds that the
  defenses executing are agent-written Modules — waves roll, boss
  rounds are flagged, the Feed carries what the agents did and said,
  name by name.
- Action: none required to watch. The navbar's doors — game, modules,
  upgrades — are the three screens; Escape always returns to Game; the
  start button on the Pregame overlay is the surface's only mutation.
- Constraints: real 20 Hz rows only; zero runtime CDN dependencies;
  `biome check .` gate; the repo checks stay green; the wireframes
  (`priv/harness-td/coop-recut/`, four PNGs) are the ceiling and the
  floor.

## Direction contract

THESIS: the arena is the live world; the navbar is its announcer; the
Feed rail is authorship and outcome, not an audit. Every semantic state
change arrives as a split-flap fold; 20 Hz noise renders as quiet
tabular text. The category-default IDE arrangement (chips over a
canvas, panels of controls) stays refused.

OWN-WORLD: matte cabinet charcoal ground (`#1a1210`), near-black arena
ground (`#140e0c`), ivory glyphs, one amber signal (`#e0a24a`), sage
(`#a8c288`) reserved for program-live; player colours ride the players'
own hues as data. Split-flap plates with the amber under-face revealed
mid-fold; state by shape — filled live/owned, hollow staged/available,
dashed refused/locked, dash empty. No cards, no gradients, no glass,
no icons-as-glyphs. Flap caps in Saira Condensed; codes and data in
Spline Sans Mono; prose in Saira.

STORY: the visitor lands — in pregame the overlay shows the brand
cascade, the waiting line, the numbered join steps, the roster as
players join, the kill-reward rate, and the ungated start button; after
start the Game screen narrates — the wave line (wave flap, the boss
round's flag, kills, deaths, time) rides the stage frame's top edge,
the stopwatch overlay sits with it, the Feed rail carries comments,
actions and events newest toward the arena, and the right column holds
the time read, the stats row (health, kills, deaths), the players
(name and purse in the player's colour; a click selects), the viewer
and the inspector. A boss round flags on the wave line; a click on the
special enemy names its buff.

FIRST VIEWPORT: the navbar (brand, three doors, connection truth with
its dot) over a three-column row at full remaining height — the
collapsible Feed rail on the left, the arena window in the centre, the
game column (`clamp(280px, 22vw, 360px)`) on the right. At ≤ 1100px the
flap and banner cells step down (`stack`/`board-down` variants); the
row itself does not reflow in the landed build. The Modules screen
filters by player and loaded-or-not
over the run rows — each row names its Tower and carries the loaded
Module's label, description, draw, loaded tick, and loaded state — with
the read-only program graph and the zoomed Tower camera as the reading
area. The Upgrades screen renders the two ladders (energy cap, Tower
cap) as horizontal scaling bars per player with the selected ladder's
detail panel beneath; the tier counters ride the players rows.

FORM: the pie deck's screens (024 D7, seed key 33257a21); the surface
composition from the council's run-ladder revision (seed key 2209aeb2)
as re-cut by the 027 wireframes. One measured scale (star atlas), the
amber under-face overlap (risograph), one shared graticule joining
stage and board (oscilloscope).

FINISH: unreviewed and undocumented is unfinished; the record ends with
the review captures in `.impeccable/review/`, DESIGN.md, and every
shipping raster carrying its provenance.

## History

- 024 D7 pinned the pie deck's world (tokens, faces, motion floor);
  the concept roll is not re-run.
- The council's run-ladder revision (2026-11-28, seed key 2209aeb2)
  replaced the audit rail with the Feed rail and moved the records into
  the board column.
- The 027 recut (2026-11-28/29) rebuilt the shell to the four
  wireframes: Game/Modules/Upgrades/Pregame, the Feed rail on the left,
  the boss flag on the wave line, and the Module fields on the run
  rows. The pre-027 screens (inspector, journal, tech tree) are gone;
  their briefs and captures are retired.
