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

harness-td's web face is a station board at night: a matte charcoal cabinet announcing a living world. The arena is the tarmac window — the live game leads from the first viewport — and the board is its announcer. Every semantic state change arrives as a split-flap fold; twenty-hertz simulation noise renders as quiet tabular text and never moves. There is exactly one signal color, amber; everything else is ivory glyph on charcoal plate. The anti-reference is the gray developer console: no chip rows, no pinned tool panels, no default-styled browser chrome. Editing exists but recedes behind a gate — viewing is the product.

**Key characteristics:**
- Split-flap cells carry all announcements; the fold is the only expressive motion.
- One amber signal on an ivory-on-charcoal world; sage reserved for program-live.
- Self-hosted condensed stencil grotesque for announcements; mono for data; workhorse sans for prose.
- Spectate-first rig: stage + board; play opens a full-window workspace (strip, miniature, graph, shelf) behind the one amber gate.

## Colors

A near-black, warm-charcoal world with ivory glyphs and a single amber signal; all values are the canonical hexes in `src/tokens.ts` (`PALETTE`), injected as CSS custom properties by `applyTokens()`.

### Primary
- **Amber** (#ffbe5c): the one signal — announcements, armed states, the gate, the under-face a flap reveals mid-fold. Drives `--accent`.
- **Amber Deep** (#d99a3d): the signal's shadow — shells, bool wires, move charges, warn-band integrity. Drives `--warn`.

### Secondary
- **Sage Live** (#95bd74): program-live only — roster LIVE cells, editor selection/executing states. Deliberately quiet next to amber. Drives `--ok`.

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

The rig is a flex row at full viewport height (`100dvh` with a `min-height: 100vh` fallback): stage (`flex: 1`, 14px padding) + fixed 344px board column. The stage frame is the arena window (1px ring border, 6px radius, near-black ground). The board stacks its rows top to bottom: wordmark plate → wave headline → clock + tick graticule → roll → module roster → counters → status → gate. At ≤900px the rig stacks: stage holds 52vh, the board takes the rest, paddings tighten to 10px/8px, flap sizes step down. Play swaps the whole rig for the workspace — the stage arena unmounts and the miniature mounts in its place.

The workspace is a full-window grid on the same cabinet: the strip seats as the full-width top rail with the gate at its right end; the left column holds the arena miniature at the Board's 344px width token (spatial memory — the arena never changes size across the gate) with the arena rail (module select, place at click, place auto, remove module, reset world, placement hint) beneath it; the graph takes the center at maximum area with the status rail on its bottom edge; the right shelf orders palette (flow, then value) → examples → library. At ≤900px it stacks one scrollable column in the same order — strip, miniature (a short fixed band, the rings still read), arena rail, graph (flex 1), status, shelf. The strip itself reflows narrow (the P10.4 finish review): it wraps into three rows — wordmark and the wave/roll cells, then the counters on their own full row (the digits never yield), then the status flexing beside the gate — so the workspace's only exit stays reachable at 390px. The workspace never reflows the board: the board is gone while it is open, and the gate's second seat closes it.

## Elevation & Depth

Depth is physical, not layered-UI. Flap cells carry two inset shadows (a dark lower lip and a faint upper sheen) plus a 1px dark seam across the fold line — they read as plates, not cards. The workspace is the cabinet opened up, not a lifted panel: it keeps the flap plates' inset shadows and the 1px ring borders — no offset shadow anywhere in the system. The loss flash is an inset red bloom on the stage frame. No ambient drop shadows anywhere else.

## Shapes

Radius 4px on everything plate-like (flap cells, buttons, inputs, status, toast); 6px only on the two big windows (stage frame, loss flash bounds); 3px inside editor node inputs. Borders are 1px structural hairlines (`--border`); state borders tint the base ring with the state color via `color-mix` (never a colored left/right bar). Flap glyphs render through `::before { content: attr(data-v) }` clipped to halves — cells own their shape, text never overflows the plate.

## Components

- **Flap cell** (`.flap` with sizes `xl/md/sm/xs`): static top/bottom halves plus a folding leaf; the amber under-face glints at the seam mid-fold; `role="img"` with one `aria-label`; honors reduced motion by rendering directly. Folds only on semantic change (wave, clock digit, roll, roster state, banner letter).
- **Board rows**: mono microlabels (min-width 72px) left, announcement cells right; the wave row's cell is the cabinet's largest.
- **Tick graticule**: 12 hairline ticks under the clock — one per 100 of the wave's 1200-tick span; elapsed ticks tint `--accent-dim`, the last three run hot `--accent`.
- **Roster row**: mono module id left, folding state cell right (min-width 64px); LIVE sage / STAGED amber / IDLE grey.
- **Counters**: 2-column grid of hairline-underlined label/value rows; tabular numerals; integrity alone takes the warn/danger text bands (the W1 threshold system).
- **Status + gate**: the status plate and the amber PLAY — manual override gate cluster at the board's bottom rail; the gate opens the workspace and reports `aria-expanded`. The gate is one builder with two seats: the Board renders it in spectate, the workspace's strip renders it while open ("close override").
- **Workspace**: the full-window editing bench (strip / miniature + arena rail / graph + status rail / shelf) behind the gate. The miniature is the arena's second mount with a compact profile — the glyph contract, the leak geometry, the occupancy pip, and placement keep; particles, trails, light pools, bloom, vignette, kick, and kill marks drop; it never blurs. The banner cascade folds over the miniature (one cascade builder, two stages); the refusal toast anchors at the status rail.
- **Banner**: per-letter flap cascade over the stage (36ms stagger); past 24 characters it reads as one plain mono plate. Sub-line mono amber.
- **Refusal toast**: cabinet plate with danger border and mono code badges, `role="alert"`.

## Do's and Don'ts

- **Do** let the fold announce state; **don't** animate 20 Hz row noise (counters update as guarded plain text).
- **Do** keep amber the single signal; **don't** introduce a second accent hue (danger red stays the error family).
- **Do** render the brand lowercase (`harness-td`); **don't** uppercase the wordmark.
- **Don't** use gradients, glass, icon-glyphs-as-unicode, or card grids; depth is the flap plate's own material.
- **Don't** ship platform-default chrome: selection, caret, focus rings, and scrollbars are themed (amber selection, amber focus ring, thin scrollbars).
- **Don't** self-host substitutes: the three faces are Saira Condensed, Saira, Spline Sans Mono — no system display stand-ins.
