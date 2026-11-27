---
name: harness-td web
description: The warm pie Board — a read-only spectator for a live tower-defense world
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
  danger: "#cf5a55"
  sage-live: "#9ab27a"
  tower-steel: "#e8d4b8"
  shield-steel: "#8d7864"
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
  board-gate:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.amber}"
    rounded: "{rounded.md}"
    padding: "12px"
  board-status:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.plate-grey}"
    rounded: "{rounded.md}"
    padding: "8px 10px"
  counter-row:
    backgroundColor: "transparent"
    textColor: "{colors.ivory}"
    padding: "0 0 3px 0"
  editor-button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ivory}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
---

# Design System: harness-td web — The Pie Board

## Overview

**Creative North Star: "The Warm Departures Board"**

harness-td's web face is a station board at the Thanksgiving table: a
warm matte cabinet announcing a living world. The arena is the tarmac
window; the board is its announcer. Every semantic state change arrives
as a split-flap fold; twenty-hertz simulation noise renders as quiet
tabular text and never moves. There is exactly one signal colour,
crust-amber; everything else is cream glyph on warm charcoal. The
anti-reference is the gray developer console: no chip rows, no pinned
tool panels, no default-styled browser chrome. The browser is read-only;
editing and the gate are retired.

The wave lane is the one dial. A wave is a point budget and a slot
count; the lane is cropped as the arena's spawn bearings, the board's
slot track and the journal's ruler. The tech tree is the run's shape:
owned filled, available hollow, locked dashed. The inspector is the
read-only canvas: the program in force, its draw on the shared energy
pool and its live branch. Energy is a complexity cap: it limits the
total node draw across all loaded programs, paid at load, not per
execution.

**Key characteristics:**
- Split-flap cells carry announcements; the fold is the only expressive
  motion.
- One amber signal on a cream-on-warm world; sage reserved for
  program-live.
- Self-hosted condensed stencil grotesque for announcements; mono for
  data; workhorse sans for prose.
- State by shape: filled live/owned, hollow staged/available, dashed
  refused/locked, dash empty.
- The two showcases are development-only. They never enter the product
  navigation; the canvas showcase never mounts an arena.

## Colors

A warm, near-black world with cream glyphs and a single amber signal;
all values are the canonical hexes in `src/tokens.ts` (`PALETTE`),
injected as CSS custom properties by `applyTokens()`.

### Primary
- **Amber** (#e0a24a): the one signal — announcements, load results,
  warn-band integrity, the under-face a flap reveals mid-fold. Drives
  `--accent`.
- **Amber Deep** (#c37f32): the signal's shadow — shells, bool wires,
  move charges, the warn band. Drives `--warn`.

### Secondary
- **Sage Live** (#9ab27a): program-live only. Roster states use shape,
  not hue; there is no editor selection. Deliberately quiet next to
  amber. Drives `--ok`.

### Neutrals
- **Cabinet** (#1a1210): page and editor ground (`--bg`).
- **Panel** (#241a16): board and workspace chrome (`--panel`).
- **Surface** (#30231d): raised plates — flap cells, buttons, status
  (`--surface`).
- **Editor Node** (#1d1512): node-graph ground (`--node-bg`).
- **Ring** (#45342b) / **Ring Faint** (#2c211c): structural hairlines
  and faint arena guides (`--border`).
- **Ivory** (#f2e4cf): glyphs, exec wires, roster text (`--fg`).
- **Plate Grey** (#b49b84): labels, mono microcopy; stays ≥ 4.5:1 on
  panel (`--muted`).
- **Arena Ground** (#140e0c): the stage's near-black tarmac.
- **Tower Steel** (#e8d4b8) / **Shield Steel** (#8d7864): the tower's
  cream-steel body; shield stays unmistakably darker.
- **Flow Header** (#4a3120) / **Value Header** (#33302f): warm-olive
  for flow nodes, slate for pure functions.
- **Danger** (#cf5a55): integrity danger band, refusals, loss flash,
  the refused mark. The error family is the one permitted hue on a
  roster row.

## Typography

Self-hosted via @fontsource (zero runtime CDN). Three families, one job
each.

- **Flap / display — Saira Condensed** (500–700): announcement glyphs.
  Ramp: 44px/700 wave row (30px ≤900px); 28px/600 clock or slot line
  (21px ≤900px); 17px roll; 14px roster states; 30px banner cascade
  (20px compact, 17px ≤900px); 13px/700 letter-spacing .22em lowercase
  wordmark; 16px/600 letter-spacing .12em gate. Always uppercase except
  the brand name, which stays lowercase (`harness-td`).
- **Data — Spline Sans Mono** (400/600): labels, counters, status,
  codes. Labels 10px/600, letter-spacing .14–.18em, uppercase; counters
  15px with `font-variant-numeric: tabular-nums`; status 11px; refusal
  codes 12px.
- **Body — Saira** (400/600): prose, editor node rows, buttons. Base
  14px/1.45.

**Distance rule.** The 44px wave row, the 30px banner and the integrity
ring must parse at 3 m; the 10px mono label plane is for a glance and a
return, not across the room. The author rail is the second read, not the
first; the board earns it with the loader, the program and the AI reason.

## Layout

The rig is a flex row at full viewport height (`100dvh` with a `min-height:
100vh` fallback): stage (`flex: 1`, 14px padding) + fixed 344px board
column. The stage frame is the arena window (1px ring border, 6px radius,
near-black ground). The board stacks its rows top to bottom: wordmark
plate → wave lane (budget, slots, slot track) → eight counters (integrity,
credits, income/min, peak energy, modules, kills, highest, restarts) →
status with the last AI reason → module roster → author rail (last load,
program) → mode. At ≤900px the rig stacks: stage holds 52vh, the board
takes the rest, paddings tighten to 10px/8px, flap sizes step down. There
is no gate and no play-mode swap.

The inspector replaces the retired workspace: strip, module roster,
shared energy meter, read-only canvas, ledger, selected-node details and
journal panel. Palette, library, placement and reset controls have no
place in the design target. The tech tree is its own read-only screen: a
full-width DAG with a selected-node panel and the branch summary. The
journal is the wave lane unrolled: one mark per slot, module facts in
mono, AI reasons in mono amber, and agent prose in body type. A tower
death breaks the lane and returns it to slot 0.

The two showcases live under `htd-web/showcases/`, not in the product
navigation. The arena showcase is a scripted battle at 60 fps with a cue
sheet; the canvas showcase is a read-only program at the board-strip,
inspector and full-canvas crops. Both import the shared libs.

## Elevation & Depth

Depth is physical, not layered-UI. Flap cells carry two inset shadows (a
dark lower lip and a faint upper sheen) plus a 1px dark seam across the
fold line — they read as plates, not cards. The workspace is the cabinet
opened up, not a lifted panel: it keeps the flap plates' inset shadows and
the 1px ring borders — no offset shadow anywhere in the system. The loss
flash is an inset red bloom on the stage frame. No ambient drop shadows
anywhere else.

## Shapes

Radius 4px on everything plate-like (flap cells, buttons, inputs, status,
toast); 6px only on the two big windows (stage frame, loss flash bounds);
3px inside editor node inputs. Borders are 1px structural hairlines
(`--border`); state borders tint the base ring with the state color via
`color-mix` (never a colored left/right bar). Flap glyphs render through
`::before { content: attr(data-v) }` clipped to halves — cells own their
shape, text never overflows the plate.

State language: filled live/owned, hollow staged/available, dashed
refused/locked, dash empty. Refused is the error family and may carry
danger; every other roster state carries shape alone. The shield enemy is
cream like every other glyph; its double outline, not a dim stroke,
carries the distinction. The integrity ring takes the danger band at 25
and the amber-deep band at 50.

## Components

- **Flap cell** (`.flap` with sizes `xl/md/sm/xs`): static top/bottom
  halves plus a folding leaf; the amber under-face glints at the seam
  mid-fold; `role="img"` with one `aria-label`; honors reduced motion by
  rendering directly. Folds only on semantic change (wave, slot, roll,
  roster state, banner letter).
- **Board rows**: mono microlabels left, announcement cells right; the
  wave row carries the wave number and the budget/slots.
- **Wave lane**: one mark per slot; spent slots amber, the next slot
  outlined, future slots faint. The lane is the clock; there is no
  countdown ring.
- **Roster row**: mono module id left, a shape mark right — filled square
  for LIVE, hollow for STAGED, dashed danger for REFUSED, dash for IDLE.
  State never rides on hue alone.
- **Counters**: eight hairline-underlined label/value rows — integrity,
  credits, income/min, peak energy, modules, kills, highest, restarts.
  Integrity alone takes the band colour and a bar; highest and restarts
  are the run's memory.
- **Status and author rail**: status names the connection, the last AI
  reason and a paused world (“waiting for a watcher · lane holds”). The
  author rail names the last load, the loader (`loaded_by`) and the
  program's weapon branch. The author is present on the first screen,
  not only in the inspector. A live module with no shot in N slots reads
  as quiet; the protagonist is never silent without a word.
- **Journal**: three voices — SYSTEM (mono), AI (mono amber), AGENT
  (body). Rows interleave by slot; a death breaks the lane and returns it
  to slot 0. The AI row is the squad id plus the defense feature the
  choice exploited; the load row carries `loaded_by`. Refused is a row
  state, not a voice.
- **Tech tree**: read-only DAG with filled owned, hollow available,
  dashed locked nodes. A selected-node panel names cost, effect and
  prerequisites; the agent buys, the browser reads.
- **Inspector / canvas**: read-only graph with input/output handles,
  energy badges, a weapon input port and a live branch line sourced from
  the execution-state row (live node id, weapon family). The ledger
  carries peak world energy, ticks/shot, bytes and the diff. No palette,
  library, gate or write affordance.
- **Banner**: per-letter flap cascade over the stage (36ms stagger); past
  24 characters it reads as one plain mono plate. Sub-line mono amber.
- **Refusal toast**: cabinet plate with danger border and mono code
  badges, `role="alert"`.
- **Showcases**: dev-only. The arena showcase draws six cues (spawn,
  beam, bullet, wave, splash, hold) and names Canvas 2D, 60 fps,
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
- **Do** keep state on shape; **don't** make a live or staged roster row
  rely on hue.
- **Don't** use gradients, glass, icon-glyphs-as-unicode, or card grids;
  depth is the flap plate's own material.
- **Don't** ship platform-default chrome: selection, caret, focus rings,
  and scrollbars are themed (amber selection, amber focus ring, thin
  scrollbars).
- **Don't** self-host substitutes: the three faces are Saira Condensed,
  Saira, Spline Sans Mono — no system display stand-ins.
- **Don't** imply editing, gating or world control from the browser;
  those affordances belong to the retired workspace, not to this system.
- **Don't** put the arena in the canvas showcase; the editor core is for
  reading programs.
