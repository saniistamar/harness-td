---
name: harness-td web
description: The pie Board — a read-only spectator for a live tower-defense world (the pie deck's warm world, 024 D7)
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
  board-status:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.plate-grey}"
    rounded: "{rounded.md}"
    padding: "8px 10px"
  counter-row:
    backgroundColor: "transparent"
    textColor: "{colors.ivory}"
    padding: "0 0 3px 0"
  records-summary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.plate-grey}"
    rounded: "{rounded.md}"
  full-screen:
    backgroundColor: "{colors.cabinet}"
    textColor: "{colors.ivory}"
---

# Design System: harness-td web — The Pie Board

## Overview

**Creative North Star: "The Warm Departures Board"**

harness-td's web face is a station board at the Thanksgiving table: a
warm charcoal cabinet announcing a living world. The arena is the
tarmac window; the board is its announcer. Every semantic state change
arrives as a split-flap fold; twenty-hertz simulation noise renders as
quiet tabular text and never moves. There is exactly one signal colour,
amber; everything else is ivory glyph on charcoal. The anti-reference is
the gray developer console: no chip rows, no pinned tool panels, no
default-styled browser chrome. The browser is read-only: it watches and
never offers editing, gating or world control.

The stopwatch is the one clock. The run is endless, so the only time
read is the run's elapsed time; the tower is the clock face's centre,
the arena's arrivals and leaks sit on the marks, and the board's slot
refill marks say when a spawn can happen, never what. The board screen
pairs the stage with a run-ladder rail — vitals, compact module chips, the
chat journal and the scoreline — under one global strip that carries the four
reading doors; the inspector, journal and tech tree open
as full screens from it. Escape always returns to the board.

**Key characteristics:**
- Split-flap cells carry announcements; the fold is the only expressive
  motion.
- One amber signal on an ivory-on-charcoal world; sage reserved for
  program-live.
- Self-hosted condensed stencil grotesque for announcements; mono for
  data; workhorse sans for prose.
- State by shape: filled live/owned, hollow staged/available, dashed
  refused/locked, dash empty.
- The two showcases are development-only. They never enter the product
  navigation; the canvas showcase is the only canvas showcase and never
  mounts an arena.

## Colors

A warm charcoal world with cream glyphs and a single amber signal — the
pie deck's world (024 D7); all values are the canonical hexes in
`src/tokens.ts` (`PALETTE`), pinned value-by-value against
`slides/slides/harness-td-pie/tokens.ts` by `tests/tokens.test.ts`, and
injected as CSS custom properties by `applyTokens()`.

### Primary
- **Amber** (#e0a24a): the one signal — announcements, load results,
  warn-band integrity, the under-face a flap reveals mid-fold. Drives
  `--accent`.
- **Amber Deep** (#c37f32): the signal's shadow — shells, bool wires,
  move charges, the warn band. Drives `--warn`.

### Secondary
- **Sage Live** (#a8c288): program-live only. Roster states use shape,
  not hue; there is no selection state. Deliberately quiet next to
  amber. Drives `--ok`.

### Neutrals
- **Cabinet** (#1a1210): page ground and the full screens' ground
  (`--bg`).
- **Panel** (#241a16): board, records column and full-screen chrome
  (`--panel`).
- **Surface** (#30231d): raised plates — flap cells, buttons, status
  (`--surface`).
- **Editor Node** (#1d1512): node-graph ground (`--node-bg`).
- **Ring** (#45342b) / **Ring Faint** (#2c211c): structural hairlines
  and faint arena guides (`--border`).
- **Ivory** (#f2e4cf): glyphs, exec wires, roster text, the tower and
  shield faces (`--fg`).
- **Plate Grey** (#b49b84): labels, mono microcopy; stays ≥ 4.5:1 on
  panel (`--muted`).
- **Arena Ground** (#140e0c): the stage's near-black warm ground.
- **Tower Steel** (#f2e4cf) / **Shield Steel** (#f2e4cf): the tower's
  ivory-steel body; shield stays unmistakably darker.
- **Flow Header** (#453a20) / **Value Header** (#2b323a): amber-olive
  for flow nodes, slate for pure functions.
- **Danger** (#e06a62): integrity danger band, refusals, loss flash,
  the refused mark. The error family is the one permitted hue on a
  roster or journal row.
- **Amber Dim** (#8a5f26): the accent's furthest shade — the arena's
  rim particles and dim strokes.

## Typography

Self-hosted via @fontsource (zero runtime CDN). Three families, one job
each.

- **Flap / display — Saira Condensed** (500–700): announcement glyphs.
  Ramp: 44px/700 wave row (30px ≤900px); 28px/600 clock or slot line
  (21px ≤900px); 17px roll; 14px roster states; 30px banner cascade
  (20px compact, 17px ≤900px); 13px/700 letter-spacing .22em lowercase
  wordmark. Always uppercase except the brand name, which stays
  lowercase (`harness-td`).
- **Data — Spline Sans Mono** (400/600): labels, counters, status,
  codes. Labels 10px/600, letter-spacing .14–.18em, uppercase; counters
  15px with `font-variant-numeric: tabular-nums`; status 11px; refusal
  codes 12px.
- **Body — Saira** (400/600): prose, node rows. Base 14px/1.45.

**Distance rule.** The 44px wave row, the 30px banner and the integrity
ring must parse at 3 m; the 10px mono label plane is for a glance and a
return, not across the room. The load rows are the second read, not the
first; the board earns it with the stopwatch, the program and the
counter read — what a squad is shows through glyph and formation, never
a printed reason.

## Layout

A full-width **strip** carries the brand, the four reading doors, the
connection truth and the read-only mark on every screen; it is the only
HUD. Below it the board screen is a flex row at full remaining height:
the stage (`flex: 1`, 14px padding, the arena window) beside a run-ladder
rail of `clamp(460px, 34vw, 560px)`. The rail holds four bands: vitals
(wave, slot marks, caps), compact module chips, the chat journal (the only
scrolling region), and the fixed scoreline with the tree ladder door. No
program state sits on the panel at rest: hover or focus a module chip for a
transient detail card, click for the full inspector. The stopwatch is no
longer a rail row: it rides as an overlay on the arena frame.
The stage frame keeps its 1px ring and
6px radius on the near-black ground.

Three full screens open from the strip; Escape always returns to the board.
The **inspector** is a full screen: module roster, shared energy meter with
each module's draw, read-only canvas with the executing node marked,
ledger, target mode, live node/weapon branch, journal panel, empty state.
No palette, library, placement or reset control exists anywhere in the
system. The **journal** screen is the run unrolled: the two voices — system
facts in mono and agent prose in body type — on the run-relative clock, in
a measure capped at 82ch with the wave-clear splits pinned in a sticky
right column. A tower death breaks the feed with the wave-restart row and
the fresh plan takes over; no countdown returns. The **tech tree** screen
is a read-only DAG over `data/game/tech-tree.json` with a selected-node
panel; the ladder tiers render as their tier rule.

The two showcases live under `htd-web/showcases/`, not in the product
navigation. The arena showcase is a scripted battle at 60 fps — the
beats run the boundary, the trickle, the pair, the counter wall (the
legibility gate: glyph and formation read before engagement), the
leaks, the death with the re-plan, and the wave clear with its split —
and loops on the next wave, endless like the run. The canvas showcase
is the only canvas showcase: a read-only program gallery at the
board-strip, inspector and full-canvas crops. Both build over the
shared libs.

## Elevation & Depth

Depth is physical, not layered-UI. Flap cells carry two inset shadows (a
dark lower lip and a faint upper sheen) plus a 1px dark seam across the
fold line — they read as plates, not cards. A full screen is the cabinet
opened up, not a lifted panel: it keeps the flap plates' inset shadows
and the 1px ring borders — no offset shadow anywhere in the system. The
loss flash is an inset red bloom on the stage frame. No ambient drop
shadows anywhere else.

## Shapes

Radius 4px on everything plate-like (flap cells, buttons, inputs,
status, summary plates); 6px only on the two big windows (stage frame,
loss flash bounds); 3px inside node inputs. Borders are 1px structural
hairlines (`--border`); state borders tint the base ring with the state
color via `color-mix` (never a colored left/right bar). Flap glyphs
render through `::before { content: attr(data-v) }` clipped to halves —
cells own their shape, text never overflows the plate.

State language: filled live/owned, hollow staged/available, dashed
refused/locked, dash empty. Refused is the error family and may carry
danger; every other roster state carries shape alone. The shield enemy
is ivory like every other glyph; its double outline, not a dim stroke,
carries the distinction. The integrity ring takes the danger band at 25
and the amber-deep band at 50.

## Components

- **Flap cell** (`.flap` with sizes `xl/md/sm/xs`): static top/bottom
  halves plus a folding leaf; the amber under-face glints at the seam
  mid-fold; `role="img"` with one `aria-label`; honors reduced motion
  by rendering directly. Folds only on semantic change (wave, stopwatch
  digit, slot refill, roll, roster state, banner letter).
- **Board rows**: mono microlabels left, announcement cells right; the
  wave row carries the wave number and the budget readout.
- **Stopwatch row**: mm:ss flap cells over the run's elapsed ticks,
  with an hours field past the first hour —
  the only clock on the board and the clock face's centre. The run is
  endless; no countdown rides it, and a pause never moves it.
- **Slot refill marks**: one mark per slot, from the wave row's
  `slot_ready`. A ready slot shows nothing (it can fire now); a spent
  slot shows the second it refills (`+Ns`), amber-deep on the
  refilling state. The marks say when a spawn can happen, never what;
  the plan stays hidden until each spawn fires.
- **Roster row**: mono module id left, a shape mark right — filled
  square for LIVE, hollow for STAGED, dashed danger for REFUSED, dash
  for IDLE. State never rides on hue alone.
- **Program strip**: a persistent read of the focused module — program
  label, the live node → weapon → target sentence, and draw. Hover or
  focus another module swaps the strip; click opens the full graph in
  the inspector. The program is present with no cursor in the frame.
- **Scoreline**: four large tabular numbers — integrity (with its band),
  credits, income/min and kills — over one memory line (run, wave,
  restarts, highest) and the tree ladder door (`tree n/m · next …`).
  The board's old nine-counter grid is gone.
- **Connection status**: the global strip names the connection truth
  (connecting, connected, transport stale, cannot reach) with full copy
  and amber when it is not calm. The authorship read lives in the journal's
  load rows; no AI-reason rail prints anywhere.
- **Chat journal**: two aligned voices, not a log. WORLD messages sit left
  in mono under a hairline; PLAYER messages indent as a raised plate in body
  type. The web filters per-tick leaks and all but the latest tower death:
  what remains is authorship and outcome, not an audit. The module keeps the
  full authoritative journal.
- **Journal screen**: two voices — PLAYER (ivory) and WORLD (muted).
  Rows interleave in arrival order on the run-relative clock; the
  wave-clear row carries the split and the squad composition, the reset
  row divides the runs, and the split table beneath the rows is the
  run's per-wave memory. No move row, no AI voice, no spawn row, no
  reason row: what arrived reads at board scale through glyph and
  formation, and what the modules accepted or refused is the load rows'
  mono text. Refused is a row state (a danger mark plus the consequence
  line), not a voice.
- **Tech tree screen**: read-only DAG with filled owned, hollow
  available, dashed locked nodes. A selected-node panel names cost,
  effect and prerequisites; the agent buys, the browser reads.
- **Inspector / canvas**: a full screen. Module roster, shared energy
  meter with each module's draw, then the read-only graph: input/output
  handles, energy badges, a weapon input port and a live branch line
  sourced from the execution-state row (live node id, weapon family);
  the executing node carries the mark. The ledger carries peak world
  energy, frame ticks, bytes and the diff; the target mode reads beside
  the roster; a journal panel seats the module's rows; an empty state
  covers a module with no program. No palette, library or write
  affordance exists.
- **Banner**: per-letter flap cascade over the stage (36ms stagger);
  past 24 characters it reads as one plain mono plate. Sub-line mono
  amber.
- **Showcases**: dev-only. The arena showcase scripts the model's
  beats — the boundary, the trickle, the pair, the counter wall (glyph
  and formation read before engagement), the leaks, the death with the
  re-plan, the clear with its split — and names Canvas 2D, 60 fps,
  interpolated 20 Hz, solid live strokes and motion tokens. The canvas
  showcase draws the same program at three crops and never mounts an
  arena. The board strip is a showcase crop; the live product uses the
  inspector and full-canvas crops for the 1.5 px stroke floor.

## Do's and Don'ts

- **Do** let the fold announce state; **don't** animate 20 Hz row noise
  (counters update as guarded plain text).
- **Do** keep amber the single signal; **don't** introduce a second
  accent hue (danger red stays the error family).
- **Do** render the brand lowercase (`harness-td`); **don't** uppercase
  the wordmark.
- **Do** keep state on shape; **don't** make a live or staged roster
  row rely on hue.
- **Don't** use gradients, glass, icon-glyphs-as-unicode, or card
  grids; depth is the flap plate's own material.
- **Don't** ship platform-default chrome: selection, caret, focus
  rings, and scrollbars are themed (amber selection, amber focus ring,
  thin scrollbars).
- **Don't** self-host substitutes: the three faces are Saira Condensed,
  Saira, Spline Sans Mono — no system display stand-ins.
- **Don't** imply editing, gating or world control from the browser;
  every screen in this system is a read.
- **Don't** put the arena in the canvas showcase; the canvas core is
  for reading programs.
