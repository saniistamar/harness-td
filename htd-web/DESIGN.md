---
name: harness-td web
description: The Board — a split-flap departures board announcing a live tower-defense world
colors:
  arena-ground: "#0b0d10"
  cabinet: "#101318"
  panel: "#151a20"
  surface: "#1e242b"
  editor-node: "#12161b"
  ring: "#2b2f36"
  ring-faint: "#191d22"
  ivory: "#e9e3d3"
  plate-grey: "#9d9681"
  amber: "#ffbe5c"
  amber-deep: "#d99a3d"
  amber-dim: "#8a5f26"
  danger: "#e2584a"
  sage-live: "#95bd74"
  tower-steel: "#d3cec0"
  shield-steel: "#6b7076"
  flow-header: "#453a20"
  value-header: "#2b323a"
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

# Design System: harness-td web — The Board

## Overview

**Creative North Star: "The Night Departures Board"**

harness-td's web face is a station board at night: a matte charcoal cabinet announcing a living world. The arena is the tarmac window — the live game leads from the first viewport — and the board is its announcer. Every semantic state change arrives as a split-flap fold; twenty-hertz simulation noise renders as quiet tabular text and never moves. There is exactly one signal color, amber; everything else is ivory glyph on charcoal plate. The anti-reference is the gray developer console: no chip rows, no pinned tool panels, no default-styled browser chrome. The browser is read-only; editing and the gate are retired in the design target. Viewing is the product.

**Key characteristics:**
- Split-flap cells carry all announcements; the fold is the only expressive motion.
- One amber signal on an ivory-on-charcoal world; sage reserved for program-live.
- Self-hosted condensed stencil grotesque for announcements; mono for data; workhorse sans for prose.
- One dial cropped three ways: arena, board legend and inspector zoom; the journal unrolls the same 1200-tick, 12-mark ruler. No play mode, no gate.

## Colors

A near-black, warm-charcoal world with ivory glyphs and a single amber signal; all values are the canonical hexes in `src/tokens.ts` (`PALETTE`), injected as CSS custom properties by `applyTokens()`.

### Primary
- **Amber** (#ffbe5c): the one signal — announcements, load results, warn-band integrity, the under-face a flap reveals mid-fold. Drives `--accent`.
- **Amber Deep** (#d99a3d): the signal's shadow — shells, bool wires, move charges, warn-band integrity. Drives `--warn`.

### Secondary
- **Sage Live** (#95bd74): program-live only. Roster states use shape, not hue; there is no editor selection. Deliberately quiet next to amber. Drives `--ok`.

### Neutrals
- **Cabinet** (#101318): page and editor ground (`--bg`).
- **Panel** (#151a20): board and workspace chrome (`--panel`).
- **Surface** (#1e242b): raised plates — flap cells, buttons, status (`--surface`).
- **Editor Node** (#12161b): node-graph ground (`--node-bg`).
- **Ring** (#2b2f36) / **Ring Faint** (#191d22): structural hairlines and faint arena guides (`--border`).
- **Ivory** (#e9e3d3): glyphs, exec wires, roster text (`--fg`).
- **Plate Grey** (#9d9681): labels, mono microcopy; stays ≥ 4.5:1 on panel (`--muted`).
- **Arena Ground** (#0b0d10): the stage's near-black tarmac.
- **Tower Steel** (#d3cec0) / **Shield Steel** (#6b7076): the tower's ivory-steel body; shield stays unmistakably darker (one archetype must not read as a second tower).
- **Flow Header** (#453a20) / **Value Header** (#2b323a): amber-olive for flow nodes (programs run the world), slate for pure functions.
- **Danger** (#e2584a): integrity danger band, refusals, loss flash (`--error`).

## Typography

Self-hosted via @fontsource (zero runtime CDN). Three families, one job each.

- **Flap / display — Saira Condensed** (500–700): announcement glyphs. Ramp: 44px/700 wave row (30px ≤900px); 28px/600 clock (21px ≤900px); 17px roll; 14px roster states; 30px banner cascade (20px compact, 17px ≤900px); 13px/700 letter-spacing .22em lowercase wordmark; 16px/600 letter-spacing .12em gate. Always uppercase except the brand name, which stays lowercase (`harness-td`).
- **Data — Spline Sans Mono** (400/600): labels, counters, status, codes. Labels 10px/600, letter-spacing .14–.18em, uppercase; counters 15px with `font-variant-numeric: tabular-nums`; status 11px; refusal codes 12px.
- **Body — Saira** (400/600): prose, editor node rows, buttons. Base 14px/1.45.

## Layout

The rig is a flex row at full viewport height (`100dvh` with a `min-height: 100vh` fallback): stage (`flex: 1`, 14px padding) + fixed 344px board column. The stage frame is the arena window (1px ring border, 6px radius, near-black ground). The board stacks its rows top to bottom: wordmark plate → wave headline → clock + tick graticule → roll → module roster → six counters → status → author rail. At ≤900px the rig stacks: stage holds 52vh, the board takes the rest, paddings tighten to 10px/8px, flap sizes step down. There is no gate and no play-mode swap.

The inspector replaces the retired workspace: strip, miniature, program graph with a ledger strip, journal panel and status rail. It is read-only. Palette, library, placement and reset controls have no place in the design target. The journal is the same dial unrolled: a 12-mark tick ruler, module facts in mono, agent prose in body type, and a break where a tower death returns the clock to tick 0.

## Elevation & Depth

Depth is physical, not layered-UI. Flap cells carry two inset shadows (a dark lower lip and a faint upper sheen) plus a 1px dark seam across the fold line — they read as plates, not cards. The workspace is the cabinet opened up, not a lifted panel: it keeps the flap plates' inset shadows and the 1px ring borders — no offset shadow anywhere in the system. The loss flash is an inset red bloom on the stage frame. No ambient drop shadows anywhere else.

## Shapes

Radius 4px on everything plate-like (flap cells, buttons, inputs, status, toast); 6px only on the two big windows (stage frame, loss flash bounds); 3px inside editor node inputs. Borders are 1px structural hairlines (`--border`); state borders tint the base ring with the state color via `color-mix` (never a colored left/right bar). Flap glyphs render through `::before { content: attr(data-v) }` clipped to halves — cells own their shape, text never overflows the plate.

## Components

- **Flap cell** (`.flap` with sizes `xl/md/sm/xs`): static top/bottom halves plus a folding leaf; the amber under-face glints at the seam mid-fold; `role="img"` with one `aria-label`; honors reduced motion by rendering directly. Folds only on semantic change (wave, clock digit, roll, roster state, banner letter).
- **Board rows**: mono microlabels (min-width 72px) left, announcement cells right; the wave row's cell is the cabinet's largest.
- **Tick graticule**: 12 hairline ticks under the clock — one per 100 of the wave's 1200-tick span; elapsed ticks tint `--accent-dim`, the last three run hot `--accent`.
- **Roster row**: mono module id left, a shape mark right — filled square for LIVE, hollow for STAGED, dash for IDLE. State never rides on hue alone.
- **Counters**: six hairline-underlined label/value rows — integrity, resource, income/min, kills, highest, restarts. Integrity alone takes the band colour and a bar; highest and restarts are the run's memory.
- **Author rail and journal**: read-only plates. The rail names the author outside the page and the last load; the journal interleaves module-written action rows with agent-posted prose by tick, never a transcript.
- **Inspector**: read-only graph, ledger strip (cycle cost, ticks/shot, bytes used, diff vs running) and journal panel. No palette, library, gate or write affordance.
- **Banner**: per-letter flap cascade over the stage (36ms stagger); past 24 characters it reads as one plain mono plate. Sub-line mono amber.
- **Refusal toast**: cabinet plate with danger border and mono code badges, `role="alert"`.

## Do's and Don'ts

- **Do** let the fold announce state; **don't** animate 20 Hz row noise (counters update as guarded plain text).
- **Do** keep amber the single signal; **don't** introduce a second accent hue (danger red stays the error family).
- **Do** render the brand lowercase (`harness-td`); **don't** uppercase the wordmark.
- **Don't** use gradients, glass, icon-glyphs-as-unicode, or card grids; depth is the flap plate's own material.
- **Don't** ship platform-default chrome: selection, caret, focus rings, and scrollbars are themed (amber selection, amber focus ring, thin scrollbars).
- **Don't** self-host substitutes: the three faces are Saira Condensed, Saira, Spline Sans Mono — no system display stand-ins.
- **Don't** imply editing, gating or world control from the browser; those affordances belong to the retired workspace, not to this system.
