---
name: harness-td web
description: The pie watch — a read-only spectator (start excepted) for a live co-op tower-defense world (the pie deck's warm world)
colors:
  arena-ground: "#140e0c"
  cabinet: "#1a1210"
  panel: "#241a16"
  surface: "#30231d"
  editor-node: "#1d1512"
  ring: "#45342b"
  ring-faint: "#2c211c"
  ivory: "#f2e4cf"
  plate-grey: "#b49b84"
  amber: "#e0a24a"
  amber-deep: "#c37f32"
  amber-dim: "#7d5228"
  danger: "#e06a62"
  sage-live: "#a8c288"
  tower-steel: "#f2e4cf"
  shield-steel: "#f2e4cf"
  flow-header: "#4a3120"
  value-header: "#33302f"
typography:
  display:
    fontFamily: "Saira Condensed, Arial Narrow, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.05em"
  title:
    fontFamily: "Saira Condensed, Arial Narrow, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.05em"
  label:
    fontFamily: "Spline Sans Mono, ui-monospace, monospace"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "0.18em"
  body:
    fontFamily: "Saira, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
  data:
    fontFamily: "Spline Sans Mono, ui-monospace, monospace"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
rounded:
  sm: "3px"
  md: "4px"
  lg: "6px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "14px"
components:
  flap-cell:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ivory}"
    rounded: "{rounded.md}"
  counter-row:
    backgroundColor: "transparent"
    textColor: "{colors.ivory}"
    padding: "0 0 3px 0"
---

# Design System: harness-td web — The Pie Watch

## Overview

**Creative North Star: "The Warm Departures Board"**

harness-td's web face is a station board at the Thanksgiving table: a
warm charcoal cabinet announcing a living world. The arena is the
tarmac window; the board is its announcer. Every semantic state change
arrives as a split-flap fold; twenty-hertz simulation noise renders as
quiet tabular text and never moves. There is exactly one signal colour,
amber; everything else is ivory glyph on charcoal. The anti-reference is
the gray developer console: no chip rows, no pinned tool panels, no
default-styled browser chrome. The browser watches and never offers
editing, gating or world control — the start button in pregame is the
one named exception, and it is not gated.

The stopwatch is the one clock. The run is endless, so the only time
read is the run's elapsed time; the Core is the clock face's centre,
the arena's arrivals and leaks sit on the marks, and the arena's slot
refill marks say when a spawn can happen, never what. The four
wireframes are the ceiling and the floor: barebones on purpose,
nothing displayed that was not explicitly asked for.

**Key characteristics:**
- Three surfaces and one overlay: Game, Modules, Upgrades, and the
  Pregame overlay. No full-screen inspector, Feed or tree screens.
- Split-flap cells carry announcements; the fold is the only expressive
  motion.
- One amber signal on an ivory-on-charcoal world; sage reserved for
  program-live; player colours ride the players' own hues.
- Self-hosted condensed stencil grotesque for announcements; mono for
  data; workhorse sans for prose.
- State by shape: filled live/owned, hollow staged/available, dashed
  refused/locked, dash empty.
- The two showcases are development-only. They never enter the product
  navigation; the canvas showcase is the only canvas showcase and never
  mounts an arena.

## Colors

A warm charcoal world with cream glyphs and a single amber signal — the
pie deck's world; all values are the canonical hexes in
`src/tokens.ts` (`PALETTE`), pinned value-by-value against
`slides/slides/harness-td-pie/tokens.ts` by `tests/tokens.test.ts`, and
injected as CSS custom properties by `applyTokens()`.

### Primary
- **Amber** (#e0a24a): the one signal — announcements, load results,
  the under-face a flap reveals mid-fold. Drives `--accent`.
- **Amber Deep** (#c37f32): the signal's shadow — shells, bool wires,
  move charges, the Health read's mid band. Drives `--warn`.

### Secondary
- **Sage Live** (#a8c288): program-live only. Roster states use shape,
  not hue; there is no selection state. Deliberately quiet next to
  amber. Drives `--ok`.
- **Player colours**: each player's minted colour, worn by the player's
  name chips, the player's Towers and the player's Feed rows. They are
  data, not palette: the tint list lives with the sim's roster, and
  this system never spends a second accent hue on chrome.

### Neutrals
- **Cabinet** (#1a1210): page ground (`--bg`).
- **Panel** (#241a16): the Feed rail, the right column and screen
  chrome (`--panel`).
- **Surface** (#30231d): raised plates — flap cells, buttons, status
  (`--surface`).
- **Editor Node** (#1d1512): node-graph ground (`--node-bg`).
- **Ring** (#45342b) / **Ring Faint** (#2c211c): structural hairlines
  and faint arena guides (`--border`).
- **Ivory** (#f2e4cf): glyphs, exec wires, roster text, the Core and
  shield faces (`--fg`).
- **Plate Grey** (#b49b84): labels, mono microcopy; stays ≥ 4.5:1 on
  panel (`--muted`).
- **Arena Ground** (#140e0c): the stage's near-black warm ground.
- **Tower Steel** (#f2e4cf) / **Shield Steel** (#f2e4cf): the Core's
  ivory-steel body; the shield enemy stays ivory like every glyph — its
  double outline, not a dimmed hue, carries the distinction (the state
  language's outline mechanism).
- **Flow Header** (#453a20) / **Value Header** (#2b323a): amber-olive
  for flow nodes, slate for pure functions.
- **Danger** (#e06a62): the Health danger band, refusals, the refused
  mark. The error family is the one permitted hue on a Feed row.
- **Amber Dim** (#7d5228): the accent's furthest shade — the arena's
  motion budget: projectiles, their trails and every motion stroke; bright
  amber stays signal.

## Typography

Self-hosted via @fontsource (zero runtime CDN). Three families, one job
each.

- **Flap / display — Saira Condensed** (500–700): announcement glyphs.
  Ramp: 44px/700 wave banner (30px ≤1100px); 28px/600 wave and time
  cells (21px ≤1100px); 14px roster states; the pregame wordmark
  cascade; 13px/700 letter-spacing .22em lowercase wordmark. Always
  uppercase
  except the brand name, which stays lowercase (`harness-td`).
- **Data — Spline Sans Mono** (400/600): labels, counters, status,
  codes. Labels 10px/600, letter-spacing .14–.18em, uppercase; counters
  15px with `font-variant-numeric: tabular-nums`; status 11px; refusal
  codes 12px.
- **Body — Saira** (400/600): prose, Feed prose, node rows. Base
  14px/1.45.

**Distance rule.** The 44px wave line, the time read and the Health
stat must parse at 3 m — the room watches from a couch; the 10px mono
label plane is for a glance and a return, not across the room. The
Feed is the second read, not the first; the arena earns it with the
wave line and the clock — what a squad is shows through glyph and
formation, never a printed reason.

## Layout

A full-width **navbar** carries the brand, the three doors (game,
modules, upgrades), and the connection truth (online, connecting,
offline) with a visual indicator; it is the only HUD. During pregame
the band renders bare — no wordmark, no doors, no truth (R44, the
wireframe's "navbar only"); the plate is the screen.

Beside the truth, on its left, the **sound switch**: a speaker glyph,
struck through while the page is muted, waving when it is open. The
page starts open; the browser still waits for the first gesture to
start audio. A muted page holds no audio context at all. The sounds
themselves are synthesized in the browser (the click, a body destroyed
by archetype, a core hit); nothing is shipped as an asset.

The **Game screen** is a three-column row at full remaining height;
at ≤ 1100px the rig stacks — the stage first, then the stat strip and
the column, then the Feed, all full-width. The stage keeps a 52vh
minimum; the Feed is a 45vh scroll box at the very bottom. At the phone
step the column drops to the stat strip; the stage stays first and the
Feed stays last:

- The **Feed rail** on the left, a fixed column on the desktop row,
  collapsible by the handle on its inner edge; at the stacked and phone
  steps it is a full-width scroll box at the very bottom. The rail holds
  the three message classes — actions, comments, events — newest at the
  top; it is the only scrolling region on the screen. The `newest first`
  label sits in the rail head, and new rows never yank a reader who has
  scrolled into the history.
- The **arena** in the centre (`flex: 1`, 14px padding, the arena
  window): the stage frame keeps its 1px ring and 6px radius on the
  near-black ground. The wave line rides over the frame's top edge:
  Wave, Kills, Deaths, Time — the flap cell for the wave number, the
  boss round's flag when the wave carries a boss, guarded plain text
  for the counters. The stopwatch overlay sits with it.
- The **right column**, a fixed panel, top to bottom: the time read
  (`Time elapsed`), the stats row (Health, Kills, Deaths), the players,
  the viewer, and the inspector. Each player row carries the vanity name
  in the player's colour, the purse with a drawn coin mark, and two
  usage bars with numbers — energy used/cap and Towers used/cap. The
  name is the row's only control when the seat registered a public
  site; there is no player selection. No program state sits on the
  column at rest: the viewer and the inspector answer the current
  Tower or enemy selection, and with nothing selected they show their
  empty states.

The **Pregame overlay** covers the Game screen, not interactable
beneath it: the brand cascade, the waiting line, the join steps, the
joined-player count, the kill-reward rate, a three-picture primer
(agent, module, Core), and the start button — not gated, the screen's
only mutation. The primer is drawn, not a tour: three vignettes with
one caption each.

The **Modules screen**: the filter row (by player, and loaded or not),
the Module list — one run row per Tower, grouped under each player's
chip, the row naming its Tower and carrying the loaded Module's
fields: label, description, draw, loaded tick, loaded or not — and the
reading area: the program graph, with the zoomed Tower
camera as an overlay, realtime, centred on the selected Tower as
drawn.

The **Upgrades screen**: the player selector, the two ladders rendered
as horizontal scaling bars — energy cap, Tower cap; no unlock tree
exists — and the detail panel for the selected upgrade beneath.

Escape always returns to the Game screen.

The two showcases live under `htd-web/showcases/`, not in the product
navigation. The arena showcase is a scripted battle at 60 fps — the
beats run the boundary, the trickle, the pair, the counter wall (the
legibility gate: glyph and formation read before engagement), the
leaks, the death with the re-plan, and the wave clear with its split —
and loops on the next wave, endless like the run. The canvas showcase
is the only canvas showcase: a read-only Module gallery at the
navbar, screen and full-canvas crops. Both build over the shared libs.

## Elevation & Depth

Depth is physical, not layered-UI. Flap cells carry two inset shadows (a
dark lower lip and a faint upper sheen) plus a 1px dark seam across the
fold line — they read as plates, not cards. A screen is the cabinet
opened up, not a lifted panel: it keeps the flap plates' inset shadows
and the 1px ring borders — no offset shadow anywhere in the system. The
Pregame overlay dims the Game screen under it and floats its own plate
with the same inset shadows. No ambient drop shadows anywhere else.

## Shapes

Radius 4px on everything plate-like (flap cells, buttons, inputs,
status, summary plates); 6px only on the two big windows (stage frame,
Pregame plate); 3px inside node inputs. Borders are 1px structural
hairlines (`--border`); state borders tint the base ring with the state
color via `color-mix` (never a colored left/right bar). Flap glyphs
render through `::before { content: attr(data-v) }` clipped to halves —
cells own their shape, text never overflows the plate.

State language: filled live/owned, hollow staged/available, dashed
refused/locked, dash empty. Refused is the error family and may carry
danger; every other state carries shape alone. The shield enemy is
ivory like every other glyph; its double outline, not a dim stroke,
carries the distinction. The Health read takes the danger band low and
the amber-deep band mid; the numbers live in the sim's snapshot, not
here. The special enemy's tint is its modifier's, applied as a colour
wash over the authored glyph, never a shape change.

### The arena grammar (R46)

The arena carries exactly these amber glyph classes, each named and
semantic — nothing else paints amber:

- **Health arcs** — bright amber, one arc per damaged enemy, its length
  the remaining hp. The damage read; the one bright amber the field
  keeps.
- **Spawn pulses** — amber-dim rings expanding from a spawn point: the
  wave's arrivals, the refill beat made visible.
- **Projectiles and motion strokes** — the amber-dim budget: bolt and
  shell glyph dots, their tapering ribbons, the beams' tracer lines, and
  the hostiles' approach trails inside the final-approach ring. Motion
  never spends the signal.
- **Staged beats** — the amber outline a staged or swap-hot tower wears
  and its breathing pulse ring: a swap is staged on this tower. Along
  with the occupancy pip (the tower's firing heat) and the wave-family
  cone (a live wave weapon's fan), these are the towers' own signal
  beats.
- **Kill marks** — bright amber ring and cross where a hostile fell:
  the kill event.

The strokes are solid; the rim's dashed ring is not a state stroke — it
is the spawn-slot refill guide (the marks say when a spawn can happen).
Dashes otherwise mean refused/locked, and no arena stroke is either.

Towers fill when live and wear their owner's minted hue as the plate's
fill wash; staged and idle stay hollow at the ring fill. The hue is the
ownership read at TV distance; the shape is the state.

## Components

- **Flap cell** (`.flap` with sizes `xl/md/sm/xs`): static top/bottom
  halves plus a folding leaf; the amber under-face glints at the seam
  mid-fold; `role="img"` with one `aria-label`; honors reduced motion
  by rendering directly. Folds only on semantic change (wave number,
  stopwatch digit, slot refill, roster state, banner letter).
- **Feed rail cells**: one plate per row, three classes — action,
  comment, event. Every cell carries the author (system or player,
  colour-coded by the player's colour), the name, the headline prose,
  and — only where they add — the structured details as mono key–value
  pairs (`cost: 10`, `module: NoShot`). No hex, no sim coordinates, no
  fractions, no per-row timestamps on the rail: headlines speak party
  wording and the stopwatch is the one clock (R47). Comments set in
  body type; actions and events in mono. The web renders the leak bursts
  the sim already folds (one row per tick burst) and all but the latest
  Core death: what remains is authorship and outcome, not an audit. The
  sim keeps the full authoritative Feed, and the door's JSON keeps the
  full facts for agents.
- **Wave line**: over the arena's top edge — the wave number as a flap
  cell, the boss round's amber flag when the wave carries a boss, then
  Kills, Deaths and Time: labels in the 10px mono uppercase label
  plane, values beside them as guarded plain text (R44). The marks
  say when a spawn can happen, never what; the plan stays hidden until
  each spawn fires.
- **Stats row**: mono microlabels over tabular counters — Health,
  Kills, Deaths — updated as guarded plain text; the fold never
  carries 20 Hz noise.
- **Time read**: the run's elapsed time as flap digits, with an hours
  field past the first hour — the only clock on the screen. One
  timestamp source (the hud's run-relative ticks) drives both this read
  and the wave line's Time counter; the seconds digits fold short so
  each fold completes inside the 1 s cadence it rides, and the dramatic
  fold stays on minute and banner changes. The run is endless; no
  countdown rides it, and a pause never moves it.
- **Players row**: one chip per player, the name in the player's
  colour and the purse beside it; click selects. The selected player's
  name and colour fill
  the viewer; there is no second selection affordance.
- **Viewer**: answers the selection kind. An enemy draws its glyph; a
  player shows name and colour; a Tower shows its loaded Module's
  preview. No live camera and no 3D view on the Game screen.
- **Inspector**: the selection's stats/data panel — a Tower's, a
  player's or an enemy's, different by kind. A click on a Tower, a
  player or an enemy fills it; Escape clears the selection. For a
  special enemy, a click names its buff.
- **Pregame overlay**: the brand cascade per-letter, the waiting line,
  the join steps as numbered mono lines, the URL and the join code as
  mono lines beside them when the boot injects them (R45 — the capture
  harness's channel; the sim needs nothing), the roster as colour
  chips, the kill-reward rate as one line, and the start button —
  surface styled, not gated. The navbar band above it renders bare —
  no wordmark, no doors, no truth (R44, the wireframe's "navbar
  only"); the plate is the screen.
- **Module list**: one run row per Tower, grouped under each player's
  chip — the row names its Tower, its program-state mark, and the
  Module's label, description, draw, loaded tick, and loaded state;
  the filter row pairs a player picker with the
  loaded/not toggle. The program graph renders read-only in the
  reading area; the zoomed Tower camera overlays it, realtime,
  centred on the Tower as drawn.
- **Upgrades**: one horizontal scaling bar per ladder with its tier
  mark, the player selector above, the selected-upgrade detail panel
  below. The agent buys; the browser reads.
- **Connection status**: the navbar names the truth — online,
  connecting, offline — with the visual indicator and amber when it is
  not calm. The authorship read lives in the Feed; no AI-reason rail
  prints anywhere.
- **Banner**: per-letter flap cascade over the stage (36ms stagger);
  past 24 characters it reads as one plain mono plate. Sub-line mono
  amber; a tower event's sub-line pins its owner — name and colour
  chip. The banners queue sequentially (R46): a burst plays every
  announcement in order, and no fold drops.
- **Showcases**: dev-only. The arena showcase scripts the model's
  beats — the boundary, the trickle, the pair, the counter wall (glyph
  and formation read before engagement), the leaks, the death with the
  re-plan, the clear with its split — and names Canvas 2D, 60 fps,
  interpolated 20 Hz, solid live strokes and motion tokens. The canvas
  showcase draws the same program at three crops and never mounts an
  arena.

## Do's and Don'ts

- **Do** let the fold announce state; **don't** animate 20 Hz row noise
  (counters update as guarded plain text).
- **Do** keep amber the single signal; **don't** introduce a second
  accent hue (danger red stays the error family; player colours ride
  data, not chrome).
- **Do** render the brand lowercase (`harness-td`); **don't** uppercase
  the wordmark.
- **Do** keep state on shape; **don't** make a loaded Module row rely
  on hue.
- **Don't** use gradients, glass, icon-glyphs-as-unicode, or card
  grids; depth is the flap plate's own material.
- **Don't** ship platform-default chrome: selection, caret, focus
  rings, and scrollbars are themed (amber selection, amber focus ring,
  thin scrollbars).
- **Don't** self-host substitutes: the three faces are Saira Condensed,
  Saira, Spline Sans Mono — no system display stand-ins.
- **Don't** imply editing, gating or world control from the browser;
  the start button in pregame is the one named exception. Nothing is
  displayed or printed that was not explicitly asked for; the
  wireframes are the ceiling and the floor.
- **Don't** put the arena in the canvas showcase; the canvas is
  for reading programs.
