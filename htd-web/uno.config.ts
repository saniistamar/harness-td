// The Board's UnoCSS theme (008 P7.1). The theme takes everything from
// `src/tokens.ts`: the palette as CSS variables, the type ramps, radii,
// spacing, the 900px breakpoint, and the flap/banner keyframes. The custom
// rules carry the flap material, glyph, and seam; the shortcuts carry the
// named components of DESIGN.md (flap-cell, board-gate, board-status,
// counter-row, editor-button). The safelist holds every class name the views
// compose at run time (the interpolation results — static literals in the
// view sources are extracted straight from `src/**/*.ts`); the build-time
// guard in `src/uno-safelist.test.ts` proves the coverage.

import { readFileSync } from "node:fs";
import { defineConfig, presetWind3 } from "unocss";
import {
	BOARD,
	CSS_VARIABLES,
	FONTS,
	KEYFRAMES,
	RAIL,
	RAMP,
	WORKSPACE,
} from "./src/tokens";

// The design-name → CSS-variable map the rules below draw with. Colors are
// variables, never literals: a retune in PALETTE lands everywhere at once.
const v = (name: string): string => `var(--htd-${name})`;

// The theme's color names are the DESIGN.md names; each reads its variable.
const themeColors = Object.fromEntries(
	Object.keys(CSS_VARIABLES)
		.filter(
			(name) =>
				name.startsWith("--htd-") &&
				!name.startsWith("--htd-font") &&
				!name.startsWith("--htd-dur") &&
				!name.startsWith("--htd-radius") &&
				!name.startsWith("--htd-space"),
		)
		.map((name) => [
			name.slice("--htd-".length),
			v(name.slice("--htd-".length)),
		]),
) as Record<string, string>;

// Class names composed at run time, by interpolation site. A name here that
// no rule generates is exactly what the safelist guard exists to catch.
const COMPOSED = [
	// flap sizes (views/flap.ts composes `flap-${size}` + the narrow steps)
	"flap-xl",
	"flap-md",
	"flap-sm",
	"flap-xs",
	"flap-banner",
	"flap-banner-compact",
	"board-down:flap-xl-narrow",
	"board-down:flap-md-narrow",
	"board-down:flap-banner-narrow",
	"board-down:rig-flow",
	"board-down:ticker-rows",
	"board-down:stage-clock-mobile",
	"board-down:rail-modules",
	"board-down:board-flow",
	"board-down:records-flow",
	"board-down:inspector-body-mobile",
	"board-down:inspector-center-mobile",
	"board-down:ledger-grid-mobile",
	"board-down:journal-screen-body-mobile",
	"board-down:screen-strip-mobile",
	"board-down:strip-status-mobile",
	// board.ts compositions
	"roll-hot",
	"roster-selected",
	// 019 P6.2: the slot refill marks compose from the wave row's ready
	// ticks — ready or refilling.
	"slot-ready",
	"slot-refilling",
	// The 2026-11-28 composition: rail rows and the strip's hot read.
	"rail",
	"rail-vitals",
	"rail-modules",
	"rail-module-chip",
	"module-peek",
	"module-peek-head",
	"module-peek-label",
	"module-peek-line",
	"module-peek-foot",
	"module-peek-refused",
	"rail-ticker-section",
	"rail-score",
	"ticker-rows",
	"ticker-beat",
	"chat-world",
	"chat-agent",
	"stage-clock",
	"stage-clock-label",
	"strip-status-hot",
	"ticker-prose",
	// 024 D13: the journal's dividers and the refusal consequence mark.
	"journal-divider",
	"journal-divider-run",
	"journal-consequence",
	// 024 D13: the journal's two voices (player, world) and the danger row
	// family.
	"voice-player",
	"voice-world",
	"row-danger",
	// 019 P6.4: the tree's owned/available/locked states compose from the
	// owned set.
	// 019 P6.5: the pool meter's segments compose from the allocation.
	"pool-seg-live",
	"pool-seg-reserved",
	"counter-warn",
	"counter-danger",
	"plate-hot",
	"plate-dead",
	// stage.ts show states
	"banner-show",
	"veil-show",
	"flash-show",
	// The editor's runtime compositions (P9): the header family and the
	// wire kinds are interpolated from data — the workspace's editor walk
	// (uno-safelist.test.ts) proves them against the generator at build
	// time. (wire-bool keeps its rule — the moved vocabulary — but composes
	// on no wire today: every bool pin is an input, and a wire's kind reads
	// its FROM pin.)
	"node-header-flow",
	"node-header-value",
	"wire-exec",
	"wire-number",
	// 019 P4.3/P4.4: the weapon and any wires compose from data like the
	// rest of the kind family.
	"wire-weapon",
	"wire-any",
	// The read-only screens' runtime compositions.
	"module-mark",
	"mark-live",
	"mark-staged",
	"mark-idle",
	"roster-state-label",
	"counter-bar",
	"counter-fill",
	"records-head",
	"screen",
	"screen-strip",
	"screen-nav",
	"screen-nav-button",
	"nav-active",
	"strip-brand",
	"strip-read",
	"strip-readonly",
	"strip-status",
	"inspector-screen",
	"inspector-body",
	"inspector-left",
	"inspector-center",
	"inspector-right",
	"inspector-modules",
	"inspector-module",
	"inspector-module-selected",
	"inspector-draw",
	"inspector-head",
	"inspector-empty",
	"inspector-canvas-head",
	"canvas-host",
	"canvas-empty",
	"energy-panel",
	"ledger",
	"ledger-head",
	"ledger-grid",
	"ledger-cell",
	"ledger-label",
	"ledger-value",
	"live-branch",
	"live-branch-label",
	"inspector-journal",
	"journal-summary",
	"journal-rows",
	"journal-rows-full",
	"journal-rows-inspector",
	"journal-screen-view",
	"journal-screen-main",
	"journal-screen-body",
	"journal-main",
	"journal-side",
	"tree-summary",
	"tree-summary-row",
	"tree-summary-branch",
	"tree-summary-count",
	"tree-summary-next",
	"tree-screen-view",
	"tree-screen-main",
	"tree-canvas",
	"tree-svg",
	"tree-svg-node",
	"tree-svg-selected",
	"tree-detail",
	"tree-detail-head",
	"tree-detail-kicker",
	"tree-detail-cost",
	"tree-detail-title",
	"tree-detail-body",
	"tree-detail-note",
	"board-wave-meta",
];

/** The `board-down:` variant: the rig stacks at ≤ 900px (BOARD.breakpointPx).
 *  The built-in `lt-` prefix cuts 0.1px short of the size; the Board's
 *  breakpoint is inclusive, as the branch's stylesheet had it. */
const boardDown = {
	name: "board-down",
	match: (matcher: string): undefined | object => {
		const prefix = "board-down:";
		if (!matcher.startsWith(prefix)) return undefined;
		return {
			matcher: matcher.slice(prefix.length),
			handle: (
				input: { parent?: string },
				next: (input: object) => object,
			): object =>
				next({
					...input,
					parent: `@media (max-width: ${BOARD.breakpointPx}px)`,
				}),
		};
	},
	multiPass: true,
};

export default defineConfig({
	content: {
		pipeline: {
			// The pipeline default does not extract plain `.ts` files; foldkit
			// views are `.ts`, so the Board names its own sources — scoped to
			// the tree and excluding node_modules, or dependency class-like
			// tokens (tinybase, effect, foldkit) would ship as dead rules and
			// the safelist would stop bounding the CSS (008 P7.5, premortem
			// F4).
			include: [
				/\/src\/.*\.[jt]s($|\?)/,
				// The dev showcases (019 P8): same treatment — the showcases'
				// own files join the scan, the lib files under `src/` they
				// import are already covered.
				/\/showcases\/.*\.[jt]s($|\?)/,
				/\.(vue|svelte|[jt]sx|mdx?|astro|elm|php|phtml|marko|html)($|\?)/,
			],
			exclude: [/\/node_modules\//],
		},
	},
	presets: [presetWind3()],
	theme: {
		// Colors are CSS variables under the DESIGN.md names.
		colors: themeColors,
		// The 900px breakpoint (DESIGN.md Layout), carried under its name.
		// Named `stack`: the rig stacks under it. The name must not collide
		// with class prefixes — `board` is the column class family.
		breakpoints: { stack: `${BOARD.breakpointPx}px` },
		// The three self-hosted faces, one job each.
		fontFamily: { flap: FONTS.flap, ui: FONTS.ui, mono: FONTS.mono },
		// Radii: 3px inside node inputs, 4px on plates, 6px on the two big
		// windows (DESIGN.md Shapes) — the preset's rem steps do not apply.
		borderRadius: {
			sm: `${BOARD.radius.sm}px`,
			md: `${BOARD.radius.md}px`,
			lg: `${BOARD.radius.lg}px`,
		},
		// The Board's spacing steps (DESIGN.md front matter).
		spacing: Object.fromEntries(
			Object.entries(BOARD.space).map(([k, px]) => [k, `${px}px`]),
		),
		animation: { keyframes: { ...KEYFRAMES } },
	},
	variants: [boardDown],
	// The named components of DESIGN.md, as shortcuts over the theme.
	shortcuts: [
		// flap-cell: DESIGN.md's name of the split-flap plate; the material
		// itself is the `flap` rule below, the sizes compose on top of it.
		{ "flap-cell": "flap" },
		// board-gate: the amber play gate at the board's bottom rail.
		{
			"board-gate":
				"cursor-pointer rounded-md border border-[color-mix(in_srgb,var(--htd-amber)_45%,var(--htd-ring))] bg-surface font-flap font-semibold text-amber uppercase tracking-[0.12em] text-[16px]",
		},
		// board-status: the status plate at the bottom rail.
		{
			"board-status":
				"mt-auto min-h-[36px] [overflow-wrap:anywhere] rounded-md border border-ring bg-surface font-mono text-[11px] leading-normal text-plate-grey",
		},
		// counter-row: one hairline-underlined label/value row, with an
		// optional integrity bar beneath it.
		{
			"counter-row":
				"flex flex-col gap-[3px] border-b border-ring bg-transparent pb-[3px] text-ivory",
		},
	],
	rules: [
		// ---- the rig: stage + rail, one row until 1100px ----
		[
			"rig",
			{
				position: "relative",
				display: "flex",
				flex: "1",
				"min-height": "0",
				height: "auto",
			},
		],
		["rig-stacked", { "flex-direction": "column" }],
		["stage", { flex: "1", "min-width": "0", padding: "14px" }],
		[
			"stage-column",
			{
				flex: "1",
				"min-width": "0",
				display: "flex",
				"flex-direction": "column",
			},
		],
		[
			"stamp-row",
			{
				"flex-shrink": "0",
				display: "flex",
				gap: "10px",
				"align-items": "baseline",
				padding: "6px 16px 10px",
				"border-top": `1px solid ${v("ringFaint")}`,
				"font-family": RAMP.data.font,
				"font-size": "10.5px",
				"letter-spacing": "0.12em",
				color: v("plate-grey"),
			},
		],
		["stage-held", { flex: "none", height: "52vh", padding: "10px" }],
		[
			"stage-frame",
			{
				position: "relative",
				height: "100%",
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.lg}px`,
				background: v("cabinet"),
				overflow: "hidden",
			},
		],
		["arena-mount", { position: "absolute", inset: "0" }],
		[
			"stage-clock",
			{
				position: "absolute",
				top: "14px",
				left: "16px",
				zIndex: "4",
				display: "flex",
				"align-items": "center",
				gap: "3px",
				"pointer-events": "none",
			},
		],
		[
			"stage-clock-label",
			{
				"margin-right": `${BOARD.space.sm}px`,
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.16em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		// ---- the run ladder rail (2026-11-28 composition) ----
		[
			"rail",
			{
				width: `clamp(${RAIL.minPx}px, ${RAIL.preferredVw}vw, ${RAIL.maxPx}px)`,
				"flex-shrink": "0",
				display: "flex",
				"flex-direction": "column",
				"min-height": "0",
				overflow: "hidden",
				background: v("panel"),
				"border-left": `1px solid ${v("ring")}`,
			},
		],
		[
			"rail-vitals",
			{
				"flex-shrink": "0",
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
				padding: "10px 12px",
				"border-bottom": `1px solid ${v("ring")}`,
			},
		],
		[
			"rail-label",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.16em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"rail-wave",
			{
				display: "flex",
				"align-items": "center",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"rail-roll",
			{
				"margin-left": "auto",
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.12em",
				color: v("amber"),
			},
		],
		[
			"rail-caps-grid",
			{
				display: "grid",
				"grid-template-columns": "repeat(2, minmax(0, 1fr))",
				gap: `${BOARD.space.md}px`,
			},
		],
		[
			"rail-cap",
			{
				display: "flex",
				"flex-direction": "column",
				gap: "2px",
			},
		],
		[
			"rail-cap-value",
			{
				"font-family": RAMP.display.font,
				"font-size": "26px",
				"font-weight": 700,
				"font-variant-numeric": "tabular-nums",
				"line-height": 1,
				color: v("amber"),
			},
		],
		[
			"rail-modules",
			{
				position: "relative",
				"flex-shrink": "0",
				padding: "8px 12px",
				"border-bottom": `1px solid ${v("ring-faint")}`,
			},
		],
		[
			"rail-head",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.16em",
				"text-transform": "uppercase",
				color: v("ivory"),
			},
		],
		[
			"rail-module-chips",
			{
				display: "flex",
				"flex-wrap": "wrap",
				gap: `${BOARD.space.sm}px`,
				"padding-top": `${BOARD.space.sm}px`,
			},
		],
		[
			"rail-module-chip",
			{
				minWidth: "32px",
				padding: "4px 8px",
				background: "transparent",
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				cursor: "pointer",
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: v("plate-grey"),
			},
		],
		[
			"module-peek",
			{
				position: "absolute",
				top: "100%",
				right: `${BOARD.space.md}px`,
				zIndex: "6",
				display: "flex",
				"flex-direction": "column",
				gap: "3px",
				width: "260px",
				padding: `${BOARD.space.sm}px`,
				"border-radius": `${BOARD.radius.md}px`,
				border: `1px solid ${v("ring")}`,
				background: v("surface"),
				"pointer-events": "none",
			},
		],
		[
			"module-peek-head",
			{
				color: v("amber"),
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.12em",
				"text-transform": "uppercase",
			},
		],
		[
			"module-peek-label",
			{
				color: v("ivory"),
				"font-family": RAMP.display.font,
				"font-size": "17px",
				"font-weight": 600,
				"text-transform": "uppercase",
			},
		],
		[
			"module-peek-line",
			{ color: v("ivory"), "font-family": RAMP.data.font, "font-size": "11px" },
		],
		[
			"module-peek-foot",
			{
				color: v("plate-grey"),
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.1em",
				"text-transform": "uppercase",
			},
		],
		[
			"module-peek-refused",
			{
				color: v("danger"),
				"font-family": RAMP.label.font,
				"font-size": "9px",
			},
		],
		[
			"rail-ticker-section",
			{
				flex: "1",
				"min-height": "0",
				display: "flex",
				"flex-direction": "column",
				padding: "8px 12px",
				overflow: "hidden",
			},
		],
		[
			"rail-head-button",
			{
				width: "100%",
				padding: "0 0 6px",
				background: "transparent",
				border: "0",
				"border-bottom": `1px solid ${v("ring")}`,
				cursor: "pointer",
				"text-align": "left",
			},
		],
		[
			"ticker-rows",
			{
				flex: "1",
				"min-height": "0",
				"overflow-y": "auto",
				display: "flex",
				// DOM order is newest first; reverse makes the newest message
				// sit at the bottom with the scroll already at the live edge.
				"flex-direction": "column-reverse",
				gap: `${BOARD.space.sm}px`,
				"padding-top": `${BOARD.space.sm}px`,
			},
		],
		[
			"ticker-beat",
			{
				display: "grid",
				"grid-template-columns": "38px 48px minmax(0, 1fr)",
				gap: "6px",
				"align-items": "start",
				padding: "6px 0",
				"font-family": RAMP.data.font,
				"font-size": "10.5px",
				"line-height": 1.45,
			},
		],
		[
			"chat-world",
			{
				"border-bottom": `1px solid ${v("ring-faint")}`,
				color: v("plate-grey"),
			},
		],
		[
			"chat-agent",
			{
				"margin-left": "12%",
				padding: "6px 8px",
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				background: v("surface"),
			},
		],
		["ticker-tick", { color: v("plate-grey") }],
		[
			"ticker-kind",
			{
				"font-family": RAMP.label.font,
				"font-size": "8px",
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.1em",
				color: v("amber"),
			},
		],
		["ticker-text", { color: v("ivory"), "overflow-wrap": "anywhere" }],
		[
			"ticker-prose",
			{
				"font-family": RAMP.body.font,
				"font-size": "12px",
				"font-style": "normal",
			},
		],
		[
			"rail-score",
			{
				"flex-shrink": "0",
				padding: "10px 12px",
				"border-top": `1px solid ${v("ring")}`,
				background: v("cabinet"),
			},
		],
		[
			"rail-score-grid",
			{
				display: "grid",
				"grid-template-columns": "repeat(4, minmax(0, 1fr))",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"rail-score-cell",
			{ display: "flex", "flex-direction": "column", gap: "2px" },
		],
		[
			"rail-score-label",
			{
				"font-family": RAMP.label.font,
				"font-size": "8px",
				"letter-spacing": "0.12em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"rail-score-value",
			{
				"font-family": RAMP.display.font,
				"font-size": "20px",
				"font-weight": 700,
				"font-variant-numeric": "tabular-nums",
				"line-height": 1,
				color: v("ivory"),
			},
		],
		[
			"rail-memory",
			{
				"margin-top": `${BOARD.space.sm}px`,
				"font-family": RAMP.data.font,
				"font-size": "9.5px",
				color: v("plate-grey"),
			},
		],
		[
			"rail-ladder",
			{
				width: "100%",
				"margin-top": "6px",
				padding: "6px 0 0",
				background: "transparent",
				border: "0",
				"border-top": `1px solid ${v("ring-faint")}`,
				cursor: "pointer",
				"text-align": "left",
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("amber"),
			},
		],
		["strip-status-hot", { color: v("amber") }],
		[
			"board",
			{
				width: "344px",
				"flex-shrink": "0",
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.md}px`,
				padding: "14px",
				background: v("panel"),
				"border-left": `1px solid ${v("ring")}`,
				"overflow-y": "auto",
			},
		],
		[
			"board-stacked",
			{
				width: "auto",
				flex: "1",
				"min-height": "0",
				gap: `${BOARD.space.sm}px`,
				padding: "10px",
				"border-left": "none",
				"border-top": `1px solid ${v("ring")}`,
			},
		],
		[
			"board-plate",
			{
				"font-family": RAMP.display.font,
				"font-weight": 700,
				"font-size": "13px",
				"letter-spacing": "0.22em",
				color: v("plate-grey"),
				background: v("surface"),
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: "7px 10px",
			},
		],
		[
			"board-promise",
			{
				// The product's voice under the wordmark (008 P7.5, R12): the
				// one prose line on the board, the workhorse sans, quiet.
				"font-family": RAMP.body.font,
				"font-weight": RAMP.body.weight,
				"font-size": "12px",
				"line-height": RAMP.body.leading,
				color: v("plate-grey"),
			},
		],
		[
			"board-row",
			{
				display: "flex",
				"align-items": "center",
				// One right edge (P10.4 finish review F4): the row's label keeps
				// its 72px left seat and the announcement cell joins the
				// countdown, roster, and counters on the board's right
				// padding line.
				"justify-content": "space-between",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"board-label",
			{
				"font-family": RAMP.label.font,
				"font-size": `${RAMP.label.size}px`,
				"font-weight": RAMP.label.weight,
				"letter-spacing": RAMP.label.tracking,
				"text-transform": "uppercase",
				color: v("plate-grey"),
				"min-width": "72px",
			},
		],
		[
			"clock-stack",
			{
				flex: "1",
				"min-width": "0",
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.xs}px`,
			},
		],
		[
			"clock-cells",
			{
				display: "flex",
				gap: "3px",
				"justify-content": "flex-end",
			},
		],
		[
			"slot-marks",
			{
				display: "flex",
				gap: `${BOARD.space.xs}px`,
				alignItems: "center",
				flex: "1",
				justifyContent: "flex-end",
				"min-height": "22px",
			},
		],
		[
			"slot-mark",
			{
				height: "22px",
				minWidth: "34px",
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				fontFamily: RAMP.label.font,
				fontSize: "8px",
				letterSpacing: "0.1em",
				textTransform: "uppercase",
				borderRadius: "2px",
				border: `1px solid ${v("ring")}`,
				color: v("plate-grey"),
			},
		],
		// Ready: a spawn can happen now — the amber signal.
		["slot-ready", { borderColor: v("amber"), color: v("amber") }],
		// Refilling: the mark carries the wave-relative second it opens.
		["slot-refilling", { color: v("plate-grey"), background: v("surface") }],
		// The roll cell runs hot when the wave's boundary roll is announced.
		[
			"roll-hot",
			{
				color: v("amber"),
				"border-color": `color-mix(in srgb, ${v("amber")} 55%, ${v("ring")})`,
			},
		],
		[
			"board-roster",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.xs}px`,
				"max-height": "26vh",
				"overflow-y": "auto",
				// The board scrolls; its rows never shrink to fit.
				"flex-shrink": "0",
			},
		],
		[
			"roster-row",
			{
				display: "flex",
				"align-items": "center",
				gap: "6px",
			},
		],
		["roster-selected", { "border-color": v("sage-live") }],
		[
			"roster-id",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				"letter-spacing": "0.08em",
				color: v("plate-grey"),
			},
		],
		[
			"roster-state",
			{
				"margin-left": "auto",
				"min-width": "64px",
				"text-align": "center",
			},
		],
		[
			"board-counters",
			{
				display: "grid",
				"grid-template-columns": "1fr 1fr",
				gap: "6px 16px",
			},
		],
		[
			"counter-label",
			{
				"font-family": RAMP.label.font,
				"font-size": `${RAMP.label.size}px`,
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.14em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"counter-value",
			{
				"font-family": RAMP.data.font,
				"font-size": `${RAMP.data.size}px`,
				"font-variant-numeric": "tabular-nums",
			},
		],
		// W1: the integrity counter alone takes the bands.
		["counter-warn", { color: v("amber-deep") }],
		["counter-danger", { color: v("danger") }],
		// The status plate's hot state: the one amber signal, on the cabinet.
		[
			"plate-hot",
			{
				color: v("amber"),
				"border-color": `color-mix(in srgb, ${v("amber")} 55%, ${v("ring")})`,
			},
		],
		// R4: a dead-process line reads in the danger family.
		["plate-dead", { color: v("danger") }],
		[
			"gate-hover",
			{ background: `color-mix(in srgb, ${v("amber")} 12%, ${v("surface")})` },
		],

		// ---- the split-flap cell: material, glyph, seam (P7.1's custom rules) ----
		[
			"flap",
			{
				// the plate material: two inset shadows and a 1px seam make it
				// read as a plate, not a card (DESIGN.md Elevation)
				position: "relative",
				display: "inline-block",
				background: v("surface"),
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				color: v("ivory"),
				"font-family": RAMP.display.font,
				"font-weight": 600,
				"letter-spacing": "0.05em",
				"line-height": "1",
				"text-transform": "uppercase",
				perspective: "320px",
				overflow: "hidden",
				"font-variant-numeric": "tabular-nums",
				"box-shadow":
					"inset 0 -10px 14px -12px rgb(0 0 0 / 0.6), inset 0 10px 14px -12px rgb(255 255 255 / 0.05)",
			},
		],
		[
			"flap-xl",
			{
				height: "64px",
				"min-width": "108px",
				padding: "0 12px",
				"font-size": `${RAMP.display.size}px`,
				"font-weight": 700,
			},
		],
		[
			"flap-xl-narrow",
			{ height: "46px", "min-width": "84px", "font-size": "30px" },
		],
		[
			"flap-md",
			{
				height: "42px",
				"min-width": "34px",
				padding: "0 6px",
				"font-size": `${RAMP.title.size}px`,
			},
		],
		[
			"flap-md-narrow",
			{ height: "34px", "min-width": "26px", "font-size": "21px" },
		],
		[
			"flap-sm",
			{
				height: "30px",
				"min-width": "76px",
				padding: "0 8px",
				"font-size": "17px",
			},
		],
		[
			"flap-xs",
			{
				height: "24px",
				"min-width": "20px",
				padding: "0 4px",
				"font-size": "16px",
				"font-weight": 600,
			},
		],
		[
			"flap-banner",
			{
				height: "46px",
				"min-width": "26px",
				padding: "0 4px",
				"font-size": "30px",
				"font-weight": 700,
			},
		],
		[
			"flap-banner-narrow",
			{
				height: "30px",
				"min-width": "13px",
				padding: "0 2px",
				"font-size": "17px",
			},
		],
		[
			"flap-banner-compact",
			{
				height: "34px",
				"min-width": "18px",
				"font-size": "20px",
			},
		],
		[
			"flap-under-face",
			{
				// the amber under-face: revealed only mid-fold (the risograph
				// raise — the cell's own material carries the state change)
				position: "absolute",
				inset: "0",
				background: v("amber"),
				opacity: "0",
				"z-index": "0",
				"pointer-events": "none",
			},
		],
		[
			"flap-under-glint",
			{
				animation: "flap-under var(--htd-dur-flip) linear forwards",
				// cascade cells carry --htd-cell-i; a plain fold lands 0
				"animation-delay":
					"calc(var(--htd-dur-flip-stagger) * var(--htd-cell-i, 0))",
			},
		],
		[
			"flap-half",
			{
				position: "absolute",
				left: "0",
				right: "0",
				height: "50%",
				overflow: "hidden",
				"z-index": "1",
			},
		],
		["flap-half-top", { top: "0" }],
		["flap-half-bottom", { bottom: "0" }],
		[
			"flap-glyph",
			{
				// the glyph: one text box, centered on the full cell, clipped
				// by its half — cells own their shape, text never overflows
				position: "absolute",
				left: "0",
				right: "0",
				height: "200%",
				display: "flex",
				"align-items": "center",
				"justify-content": "center",
			},
		],
		[
			"flap-glyph-bottom",
			{
				// the bottom half reads the glyph's lower half: the text box
				// shifts up by one full cell height
				top: "-100%",
			},
		],
		[
			"flap-seam",
			{
				// the seam: one dark hairline across the fold line of every cell
				position: "absolute",
				left: "0",
				right: "0",
				top: "50%",
				height: "1px",
				transform: "translateY(-0.5px)",
				background: "rgb(0 0 0 / 0.45)",
				"z-index": "3",
				"pointer-events": "none",
			},
		],
		[
			"flap-leaf",
			{
				position: "absolute",
				inset: "0",
				"z-index": "2",
				"transform-style": "preserve-3d",
				display: "none",
			},
		],
		[
			"flap-leaf-fold",
			{
				display: "block",
				animation:
					"flap-fold var(--htd-dur-flip) cubic-bezier(0.6, 0.05, 0.5, 0.95) forwards",
				"animation-delay":
					"calc(var(--htd-dur-flip-stagger) * var(--htd-cell-i, 0))",
			},
		],
		[
			"flap-cascade-hold",
			{
				// The cascade hold (P10.4 finish review F5): a cascade cell
				// waits out its stagger with the plate invisible, so
				// back-to-back banners never show an all-blank row — each
				// cell appears exactly when its own fold fires. The hold
				// arms per cell with the fold's own delay; `backwards` fills
				// the wait with the hidden first frame.
				animation: "flap-hold 1ms linear backwards",
				"animation-delay":
					"calc(var(--htd-dur-flip-stagger) * var(--htd-cell-i, 0))",
			},
		],
		[
			"flap-leaf-face",
			{
				position: "absolute",
				inset: "0",
				background: v("surface"),
				"backface-visibility": "hidden",
				display: "flex",
				"align-items": "center",
				"justify-content": "center",
			},
		],
		// Reduced motion: the board tells, it does not flip or fade.
		[
			"motion-still",
			{
				animation: "none !important",
				transition: "none !important",
			},
		],

		// ---- stage overlays ----
		[
			"wave-banner",
			{
				position: "absolute",
				top: "16px",
				left: "50%",
				translate: "-50% 0",
				display: "flex",
				"flex-direction": "column",
				"align-items": "center",
				gap: "6px",
				opacity: "0",
				"pointer-events": "none",
				"z-index": "5",
			},
		],
		[
			"banner-show",
			{
				opacity: "1",
				animation: "banner-in var(--htd-dur-banner-fade) ease-out",
			},
		],
		["banner-cells", { display: "flex", gap: "3px" }],
		["banner-gap", { width: "10px" }],
		["banner-gap-narrow", { width: "6px" }],
		[
			"banner-plain",
			{
				// past 24 characters the line reads as plain mono text — the
				// fold stays legible, never a blur
				"font-family": RAMP.data.font,
				"font-size": "13px",
				"letter-spacing": "0.14em",
				"text-transform": "uppercase",
				color: v("ivory"),
				background: `color-mix(in srgb, ${v("panel")} 88%, transparent)`,
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: "8px 14px",
			},
		],
		[
			"banner-sub",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				"letter-spacing": "0.08em",
				color: v("amber-deep"),
				"text-transform": "uppercase",
			},
		],
		[
			"stage-veil",
			{
				// the resume beat: fades over the stage while (re)subscribing
				position: "absolute",
				inset: "0",
				display: "flex",
				"align-items": "center",
				"justify-content": "center",
				background: v("cabinet"),
				color: v("plate-grey"),
				"font-family": RAMP.data.font,
				"font-size": "12px",
				"letter-spacing": "0.1em",
				opacity: "0",
				transition: "opacity var(--htd-dur-resume-fade) ease-out",
				"pointer-events": "none",
				"z-index": "4",
			},
		],
		["veil-show", { opacity: "1" }],
		[
			"loss-flash",
			{
				// W10: a red beat across the stage when a wave restarts
				position: "absolute",
				inset: "0",
				"box-shadow": `inset 0 0 60px color-mix(in srgb, ${v("danger")} 55%, transparent)`,
				"border-radius": `${BOARD.radius.lg}px`,
				opacity: "0",
				transition: "opacity var(--htd-dur-loss-flash) ease-out",
				"pointer-events": "none",
				"z-index": "6",
			},
		],
		["flash-show", { opacity: "1" }],

		// ---- the compact Board strip (the workspace's one-line Board, D13) ----
		[
			"strip",
			{
				// The workspace's top rail (P9.4): the strip seats across all
				// three columns of the ruled grid.
				"grid-area": "strip",
				display: "flex",
				"align-items": "center",
				gap: `${BOARD.space.sm}px`,
				padding: `${BOARD.space.xs}px ${BOARD.space.sm}px`,
				background: v("panel"),
				"border-bottom": `1px solid ${v("ring")}`,
				overflow: "hidden",
			},
		],
		[
			"strip-plate",
			{
				"font-family": RAMP.display.font,
				"font-weight": 700,
				"font-size": "11px",
				"letter-spacing": "0.22em",
				color: v("plate-grey"),
				// The wordmark never breaks mid-name (P10.4 finish review F1).
				"white-space": "nowrap",
			},
		],
		[
			"strip-counters",
			{
				"font-family": RAMP.data.font,
				"font-size": "12px",
				"font-variant-numeric": "tabular-nums",
				color: v("ivory"),
				"white-space": "nowrap",
				// The pay line never yields its digits (the P9.1 pay clause):
				// the connection status beside it carries the ellipsis.
				"flex-shrink": "0",
			},
		],
		[
			"strip-status",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: v("plate-grey"),
				"margin-left": "auto",
				"white-space": "nowrap",
				overflow: "hidden",
				"text-overflow": "ellipsis",
			},
		],
		// The strip's stacked reflow (P10.4 finish review F1): at ≤900px the
		// rail wraps into three rows — plate + cells, the counters (their
		// own full row; the digits never yield), and the status flexing
		// beside the gate — so the workspace's only exit stays reachable at
		// 390px.
		[
			"strip-narrow",
			{
				"flex-wrap": "wrap",
				"row-gap": "4px",
			},
		],
		[
			"strip-counters-narrow",
			{
				"flex-basis": "100%",
			},
		],
		[
			"strip-status-narrow",
			{
				flex: "1",
				"margin-left": "0",
			},
		],
		// A status line inside the plate: block-level, so the plate stacks
		// its connection, oracle, and dead-process lines.
		["status-line", { display: "block" }],

		// ---- the editor's markers and controls (P9.4: the styles move from
		// the old stylesheet into these rules — same values, the tokens'
		// names) ----
		[
			"editor-area",
			{
				flex: "1",
				position: "relative",
				"min-height": "0",
				overflow: "auto",
				background: v("cabinet"),
				outline: "none",
			},
		],
		// W17: the graph wrapper scales (and, since P9.2, pans) through one
		// inline transform set by the editor; the host scrolls past the fit
		// floor.
		[
			"graph",
			{ position: "absolute", top: "0", left: "0", "transform-origin": "0 0" },
		],
		[
			"wires",
			{
				position: "absolute",
				inset: "0",
				width: "100%",
				height: "100%",
				"pointer-events": "none",
			},
		],
		["wire", { fill: "none", "pointer-events": "none" }],
		["wire-exec", { stroke: v("wire-exec"), "stroke-width": "2.5" }],
		["wire-number", { stroke: v("amber"), "stroke-width": "2" }],
		["wire-bool", { stroke: v("amber-deep"), "stroke-width": "2" }],
		[
			"wire-temp",
			{
				stroke: v("plate-grey"),
				"stroke-width": "2",
				"stroke-dasharray": "4 3",
			},
		],
		[
			"wire-hit",
			{
				fill: "none",
				stroke: "transparent",
				"stroke-width": "10",
				"pointer-events": "stroke",
				cursor: "pointer",
			},
		],
		// D1: the interaction layer never paints over the wire SVG; nodes
		// re-enable pointer events on themselves.
		["layer", { position: "absolute", inset: "0", "pointer-events": "none" }],
		[
			"node",
			{
				position: "absolute",
				width: "170px",
				background: v("editor-node"),
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.lg}px`,
				"user-select": "none",
				"pointer-events": "auto",
			},
		],
		[
			"node-header",
			{
				height: "26px",
				padding: "3px 8px",
				"font-weight": "600",
				"border-bottom": `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.lg}px ${BOARD.radius.lg}px 0 0`,
				cursor: "grab",
			},
		],
		["node-header-flow", { background: v("flow-header"), color: v("ivory") }],
		["node-header-value", { background: v("value-header"), color: v("ivory") }],
		["node-selected", { "border-color": v("sage-live") }],
		[
			"node-executing",
			{
				"box-shadow": `0 0 0 2px ${v("sage-live")}, 0 0 12px color-mix(in srgb, ${v("sage-live")} 40%, transparent)`,
			},
		],
		["node-invalid", { "box-shadow": `0 0 0 2px ${v("danger")}` }],
		[
			"row",
			{
				position: "relative",
				height: "22px",
				display: "flex",
				"align-items": "center",
				gap: "6px",
				padding: "0 10px",
			},
		],
		[
			"row-label",
			{ color: v("plate-grey"), "font-size": "12px", "white-space": "nowrap" },
		],
		["out-row", { "justify-content": "flex-end" }],
		[
			"pin",
			{
				position: "absolute",
				top: "50%",
				translate: "0 -50%",
				width: "13px",
				height: "13px",
				"border-radius": "50%",
				border: `2px solid ${v("cabinet")}`,
				cursor: "crosshair",
				"pointer-events": "auto",
			},
		],
		["pin-in", { left: "-7px" }],
		["pin-out", { right: "-7px" }],
		["pin-exec", { background: v("wire-exec") }],
		["pin-number", { background: v("amber") }],
		["pin-bool", { background: v("amber-deep") }],
		// The weapon descriptors (019 P4.3) and value.if's resolved-any pins
		// (016 D7): the weapon carries the accent's dim shadow, the any pin
		// the sage — both quiet next to the amber value kinds.
		["pin-weapon", { background: v("amber-dim") }],
		["pin-any", { background: v("ok") }],
		["wire-weapon", { stroke: v("amber-dim"), "stroke-width": "2" }],
		["wire-any", { stroke: v("ok"), "stroke-width": "2" }],
		// The editor's inputs (P9.4's letter): text inputs, the field-list
		// textarea, and the disabled state — one material, flat tokens.
		[
			"field-input",
			{
				background: v("cabinet"),
				color: v("ivory"),
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.sm}px`,
				padding: "1px 4px",
				font: "inherit",
			},
		],
		["field-num", { width: "58px" }],
		["field-text", { width: "110px" }],
		["field-list", { width: "130px", resize: "vertical" }],
		["field-disabled", { opacity: "0.35" }],
		// The status rail: the editor's own bottom edge (the workspace's
		// center zone), W4's five states riding flat tokens.
		[
			"editor-status",
			{
				position: "absolute",
				left: "0",
				right: "0",
				bottom: "0",
				"max-height": "130px",
				overflow: "auto",
				background: `color-mix(in srgb, ${v("panel")} 92%, transparent)`,
				"border-top": `1px solid ${v("ring")}`,
				padding: "4px 10px",
				"font-size": "12px",
				"pointer-events": "auto",
			},
		],
		["status-err", { color: v("danger") }],
		["status-idle", { color: v("plate-grey") }],
		["status-pending", { color: v("amber") }],
		["status-pushed", { color: v("sage-live"), "font-weight": "600" }],
		["status-danger", { color: v("danger"), "font-weight": "600" }],
		// The price tags (W13 + the ruled `~` grammar): one badge grammar on
		// node headers and palette entries alike.
		[
			"cost",
			{
				color: v("plate-grey"),
				"font-size": "10px",
				"margin-left": "5px",
				"font-variant-numeric": "tabular-nums",
			},
		],
		["consult", { color: v("amber") }],
		["move-charge", { color: v("amber-deep") }],

		// ---- the workspace (P9.4, the ruled four-zone layout) ----
		[
			"workspace",
			{
				display: "grid",
				flex: "1",
				"min-width": "0",
				height: "100dvh",
				"min-height": "100vh",
				"grid-template-columns": `${WORKSPACE.miniPx}px minmax(0, 1fr) ${WORKSPACE.shelfPx}px`,
				"grid-template-rows": "auto minmax(0, 1fr)",
				"grid-template-areas": '"strip strip strip" "mini graph shelf"',
				background: v("panel"),
			},
		],
		// Mobile ≤900px: one scrollable column — strip, miniature (short
		// fixed band), arena rail, graph (flex 1), status, shelf.
		[
			"workspace-stacked",
			{
				display: "flex",
				flex: "none",
				"flex-direction": "column",
				height: "auto",
				"min-height": "100dvh",
				"overflow-y": "auto",
				"grid-template-columns": "none",
				"grid-template-rows": "none",
				"grid-template-areas": "none",
			},
		],
		[
			"mini-col",
			{
				"grid-area": "mini",
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
				padding: "14px",
				"border-right": `1px solid ${v("ring")}`,
				"min-height": "0",
				background: v("panel"),
			},
		],
		[
			"mini-col-stacked",
			{
				padding: "10px",
				"border-right": "none",
				"border-bottom": `1px solid ${v("ring")}`,
			},
		],
		// ---- the records column (019 P6.3/P6.4): journal + tree ----
		[
			"records-in-board",
			{
				width: "auto",
				"flex-shrink": "1",
				padding: "0",
				background: "transparent",
				"border-left": "none",
				overflow: "visible",
				"min-height": "0",
			},
		],
		[
			"records",
			{
				width: "344px",
				"flex-shrink": 0,
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.md}px`,
				padding: "14px",
				background: v("panel"),
				"border-left": `1px solid ${v("ring")}`,
				"overflow-y": "auto",
				"min-height": "0",
			},
		],
		[
			"records-stacked",
			{
				width: "auto",
				flex: "1",
				"min-height": "0",
				gap: `${BOARD.space.sm}px`,
				padding: "10px",
				"border-left": "none",
				"border-top": `1px solid ${v("ring")}`,
			},
		],
		[
			"journal",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
				// The journal keeps its natural height; the rows cap their own
				// scroll and the column scrolls past both panels — a flex-1
				// journal basis-0 collapses to 0 under a tall tree and the
				// tree paints over it (P6 review fix).
				flex: "0 0 auto",
				"min-height": "0",
			},
		],
		["journal-stacked", { flex: "0 0 auto", "min-height": "0" }],
		[
			"journal-rows",
			{
				display: "flex",
				"flex-direction": "column",
				"max-height": "34vh",
				"overflow-y": "auto",
				gap: `${BOARD.space.xs}px`,
			},
		],
		[
			"journal-row",
			{
				display: "grid",
				"grid-template-columns": "38px 84px 1fr",
				gap: `${BOARD.space.xs}px`,
				"align-items": "baseline",
				paddingBottom: `${BOARD.space.xs}px`,
				borderBottom: `1px solid ${v("ring-faint")}`,
			},
		],
		[
			"journal-tick",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				color: "inherit",
				"font-variant-numeric": "tabular-nums",
			},
		],
		[
			"journal-kind",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.08em",
				"text-transform": "uppercase",
				color: "inherit",
			},
		],
		[
			"journal-text",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: "inherit",
				"min-width": 0,
				"overflow-wrap": "anywhere",
			},
		],
		// The agent prose voice: body type, quiet (019 D6's two voices).
		[
			"journal-prose",
			{
				"font-family": RAMP.body.font,
				"font-size": "13px",
				color: "inherit",
				"min-width": 0,
				"overflow-wrap": "anywhere",
			},
		],
		[
			"roster-refused",
			{
				"border-left": `2px solid ${v("danger")}`,
				"padding-left": "6px",
			},
		],
		["voice-player", { color: v("ivory") }],
		[
			"journal-divider",
			{
				"border-top": `1px solid ${v("ring")}`,
				"margin-top": "6px",
				"padding-top": "5px",
				"font-family": RAMP.data.font,
				"font-size": "10px",
				"letter-spacing": "0.14em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		["journal-divider-run", { color: v("accent") }],
		[
			"journal-consequence",
			{
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
				"white-space": "nowrap",
			},
		],
		// The world's voice reads muted; the player's prose rides journal-prose.
		[
			"voice-world",
			{
				color: v("plate-grey"),
			},
		],
		// The danger kinds read the error family.
		[
			"row-danger",
			{
				color: v("danger"),
			},
		],
		[
			"journal-empty",
			{
				color: v("plate-grey"),
				"font-family": RAMP.data.font,
				"font-size": "11px",
			},
		],
		[
			"journal-splits",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.xs}px`,
				"flex-shrink": 0,
			},
		],
		[
			"journal-head",
			{
				"font-family": RAMP.label.font,
				"font-size": `${RAMP.label.size}px`,
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.14em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"split-row",
			{
				display: "flex",
			},
		],
		[
			"split-line",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				"font-variant-numeric": "tabular-nums",
				color: v("ivory"),
			},
		],
		[
			"tree",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
				"flex-shrink": 0,
			},
		],
		["tree-stacked", { "flex-shrink": 0 }],
		[
			"tree-branch",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.xs}px`,
			},
		],
		[
			"tree-node",
			{
				display: "grid",
				"grid-template-columns": "1fr",
				gap: "1px",
				padding: `${BOARD.space.xs}px 6px`,
				"border-radius": `${BOARD.radius.sm}px`,
				border: `1px solid ${v("ring")}`,
			},
		],
		// Owned filled, available hollow, locked dashed (DESIGN.md states).
		["tree-owned", { background: v("surface"), borderColor: v("amber-dim") }],
		["tree-available", { background: "transparent" }],
		[
			"tree-label",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: "inherit",
			},
		],
		[
			"tree-effect",
			{
				"font-family": RAMP.label.font,
				"font-size": "8px",
				"letter-spacing": "0.06em",
				color: v("plate-grey"),
			},
		],
		[
			"tree-prereq",
			{
				"font-family": RAMP.label.font,
				"font-size": "8px",
				color: v("ring"),
				"min-height": "10px",
			},
		],
		// ---- the inspector (019 P6.5): pool + target modes on the bench ----
		[
			"inspector",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.xs}px`,
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: `${BOARD.space.sm}px`,
				background: v("surface"),
				"flex-shrink": 0,
			},
		],
		["inspector-stacked", { "flex-shrink": 0 }],
		[
			"inspector-head",
			{
				"font-family": RAMP.label.font,
				"font-size": `${RAMP.label.size}px`,
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.14em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"inspector-empty",
			{
				color: v("plate-grey"),
				"font-family": RAMP.data.font,
				"font-size": "11px",
			},
		],
		[
			"pool-meter",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.xs}px`,
			},
		],
		[
			"pool-read",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				"font-variant-numeric": "tabular-nums",
				color: v("ivory"),
			},
		],
		[
			"pool-bar",
			{
				display: "flex",
				gap: "2px",
			},
		],
		[
			"pool-seg",
			{
				flex: "1",
				height: "8px",
				background: v("ring-faint"),
				"border-radius": "1px",
			},
		],
		["pool-seg-live", { background: v("amber") }],
		["pool-seg-reserved", { background: v("amber-dim") }],
		[
			"target-row",
			{
				display: "flex",
				"justify-content": "space-between",
				gap: `${BOARD.space.sm}px`,
			},
		],
		// The row's two spans compose the cabinet's existing text families
		// (roster-id, journal-kind) — no rules of their own (019 P6.5).
		[
			"mini-frame",
			{
				position: "relative",
				flex: "1",
				"min-height": "0",
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.lg}px`,
				background: v("arena-ground"),
				overflow: "hidden",
			},
		],
		// The mobile band: short and fixed — the rings must still read
		// (WORKSPACE.miniBandPx; the token carries the number).
		["mini-band", { flex: "none", height: `${WORKSPACE.miniBandPx}px` }],
		[
			"arena-rail",
			{
				display: "flex",
				"align-items": "center",
				"flex-wrap": "wrap",
				gap: "6px",
			},
		],
		[
			"rail-select",
			{
				background: v("surface"),
				color: v("ivory"),
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: "3px 6px",
				font: "inherit",
			},
		],
		[
			"place-hint",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: v("plate-grey"),
			},
		],
		[
			"graph-zone",
			{
				"grid-area": "graph",
				position: "relative",
				display: "flex",
				"flex-direction": "column",
				padding: "14px",
				"min-height": "0",
				"min-width": "0",
				gap: `${BOARD.space.xs}px`,
			},
		],
		[
			"graph-zone-stacked",
			{ flex: "1", padding: "10px", "min-height": "340px" },
		],
		[
			"bench-line",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				"letter-spacing": "0.08em",
				color: v("plate-grey"),
				padding: "0 2px",
			},
		],
		[
			"shelf",
			{
				"grid-area": "shelf",
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
				padding: "14px",
				"border-left": `1px solid ${v("ring")}`,
				background: v("panel"),
				"overflow-y": "auto",
				"min-height": "0",
			},
		],
		[
			"shelf-row",
			{
				display: "flex",
				"align-items": "center",
				"flex-wrap": "wrap",
				gap: "6px",
			},
		],
		[
			"shelf-empty",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: v("plate-grey"),
			},
		],
		[
			"palette",
			{
				"overflow-y": "auto",
				padding: "8px",
				"max-height": "38vh",
				"flex-shrink": "0",
			},
		],
		[
			"palette-head",
			{
				"font-size": "11px",
				"text-transform": "uppercase",
				"letter-spacing": "0.08em",
				color: v("plate-grey"),
				margin: "12px 4px 4px",
			},
		],
		[
			"library",
			{
				"border-top": `1px solid ${v("ring")}`,
				padding: "6px 8px",
				"max-height": "22vh",
				"overflow-y": "auto",
				"flex-shrink": "0",
			},
		],
		["library-row", { display: "flex", gap: "4px", "align-items": "center" }],
		["lib-name", { flex: "1", "min-width": "120px" }],
		[
			"lib-delete",
			{
				color: v("danger"),
				padding: "2px 6px",
				cursor: "pointer",
				background: "transparent",
				border: "none",
			},
		],
		// The capture rig's stress probe (R15a): the stage arena kept beside
		// the workspace under DEV's ?both=1. Never mounted in production.
		[
			"both-stage",
			{
				flex: "1",
				"min-width": "0",
				display: "flex",
				"flex-direction": "column",
				padding: "14px",
				"border-left": `1px solid ${v("ring")}`,
			},
		],

		// ---- the crash face (P7.3): the dark plate outside the runtime ----
		[
			"crash-root",
			{
				"align-items": "center",
				"justify-content": "center",
				padding: "24px",
			},
		],
		[
			"crash-plate",
			{
				"margin-top": "0",
				display: "flex",
				"flex-direction": "column",
				"align-items": "center",
				gap: `${BOARD.space.md}px`,
				padding: "24px 32px",
				"min-width": "min(360px, 92vw)",
				"text-align": "center",
			},
		],
		[
			"crash-dot",
			{
				width: "8px",
				height: "8px",
				"border-radius": "50%",
				background: v("amber"),
			},
		],
		[
			"crash-title",
			{
				"font-family": RAMP.display.font,
				"font-weight": 700,
				"font-size": "20px",
				"letter-spacing": "0.05em",
				color: v("ivory"),
				margin: "0",
			},
		],
		[
			"crash-error",
			{
				"font-family": RAMP.data.font,
				"font-size": "12px",
				color: v("plate-grey"),
				"overflow-wrap": "anywhere",
				margin: "0",
			},
		],
		[
			"crash-reload",
			{ "margin-top": `${BOARD.space.xs}px`, "font-size": "14px" },
		],
		// ---- the read-only screens (2026-11-28) ----
		[
			"counter-line",
			{
				display: "flex",
				"align-items": "baseline",
				"justify-content": "space-between",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"counter-bar",
			{
				height: "3px",
				background: v("ring-faint"),
				"border-radius": "1px",
				overflow: "hidden",
				color: v("amber"),
			},
		],
		["counter-fill", { height: "100%", background: "currentColor" }],
		[
			"module-mark",
			{
				width: "10px",
				height: "10px",
				"box-sizing": "border-box",
				border: `1px solid ${v("ivory")}`,
				display: "inline-block",
				"flex-shrink": "0",
			},
		],
		["mark-live", { background: v("ivory") }],
		["mark-staged", { background: "transparent" }],
		[
			"mark-idle",
			{
				height: "2px",
				border: "0",
				background: v("plate-grey"),
				"align-self": "center",
			},
		],
		[
			"roster-state-label",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.08em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"roster-row",
			{
				display: "flex",
				"align-items": "center",
				gap: `${BOARD.space.sm}px`,
				width: "100%",
				padding: "4px 0",
				background: "transparent",
				border: "0",
				"border-bottom": `1px solid ${v("ring-faint")}`,
				color: "inherit",
				font: "inherit",
				cursor: "pointer",
				"text-align": "left",
			},
		],
		[
			"roster-selected",
			{
				color: v("amber"),
			},
		],
		[
			"roster-selected",
			{
				"border-color": v("amber-dim"),
			},
		],
		[
			"board-wave-meta",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.08em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
				"margin-left": "auto",
				"text-align": "right",
				"white-space": "nowrap",
			},
		],
		[
			"records-head",
			{
				width: "100%",
				padding: "0 0 4px",
				background: "transparent",
				border: "0",
				"border-bottom": `1px solid ${v("ring")}`,
				cursor: "pointer",
				"text-align": "left",
				"font-family": RAMP.label.font,
				"font-size": `${RAMP.label.size}px`,
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.14em",
				"text-transform": "uppercase",
				color: v("ivory"),
			},
		],
		[
			"screen",
			{
				height: "100dvh",
				"min-height": "100vh",
				overflow: "hidden",
				background: v("cabinet"),
			},
		],
		[
			"screen-strip",
			{
				display: "flex",
				"align-items": "center",
				gap: `${BOARD.space.lg}px`,
				padding: "10px 14px",
				"border-bottom": `1px solid ${v("ring")}`,
				background: v("panel"),
				"flex-wrap": "wrap",
			},
		],
		[
			"strip-brand",
			{
				"font-family": RAMP.display.font,
				"font-size": "13px",
				"font-weight": 700,
				"letter-spacing": "0.22em",
				color: v("plate-grey"),
			},
		],
		["screen-nav", { display: "flex", gap: "2px" }],
		[
			"screen-nav-button",
			{
				padding: "4px 8px",
				background: "transparent",
				border: "1px solid transparent",
				cursor: "pointer",
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.12em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		["nav-active", { color: v("amber"), "border-color": v("amber-dim") }],
		[
			"strip-read",
			{
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
				"white-space": "nowrap",
			},
		],
		[
			"strip-readonly",
			{
				color: v("amber"),
				"text-transform": "uppercase",
				"letter-spacing": "0.12em",
			},
		],
		[
			"strip-status",
			{
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
				"margin-left": "auto",
				"overflow-wrap": "anywhere",
			},
		],
		[
			"inspector-screen",
			{
				display: "flex",
				"flex-direction": "column",
				height: "100%",
				"min-height": "0",
			},
		],
		[
			"journal-screen-view",
			{
				display: "flex",
				"flex-direction": "column",
				height: "100%",
				"min-height": "0",
			},
		],
		[
			"tree-screen-view",
			{
				display: "flex",
				"flex-direction": "column",
				height: "100%",
				"min-height": "0",
			},
		],
		[
			"inspector-body",
			{
				flex: "1",
				"min-height": "0",
				display: "grid",
				"grid-template-columns": "260px minmax(0, 1fr) 280px",
				gap: `${BOARD.space.lg}px`,
				padding: `${BOARD.space.lg}px`,
				overflow: "hidden",
			},
		],
		[
			"inspector-left",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.md}px`,
				"min-height": "0",
				"overflow-y": "auto",
			},
		],
		[
			"inspector-right",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.md}px`,
				"min-height": "0",
				"overflow-y": "auto",
			},
		],
		[
			"inspector-center",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
				"min-height": "0",
			},
		],
		[
			"inspector-modules",
			{
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: `${BOARD.space.sm}px`,
				background: v("surface"),
			},
		],
		[
			"energy-panel",
			{
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: `${BOARD.space.sm}px`,
				background: v("surface"),
			},
		],
		[
			"ledger",
			{
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: `${BOARD.space.sm}px`,
				background: v("surface"),
			},
		],
		[
			"inspector-head",
			{
				"font-family": RAMP.label.font,
				"font-size": `${RAMP.label.size}px`,
				"font-weight": RAMP.label.weight,
				"letter-spacing": "0.14em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
				"margin-bottom": `${BOARD.space.xs}px`,
			},
		],
		[
			"inspector-module",
			{
				display: "flex",
				"align-items": "center",
				gap: `${BOARD.space.sm}px`,
				width: "100%",
				padding: "5px 0",
				background: "transparent",
				border: "0",
				"border-bottom": `1px solid ${v("ring-faint")}`,
				color: "inherit",
				font: "inherit",
				cursor: "pointer",
				"text-align": "left",
			},
		],
		["inspector-module-selected", { color: v("amber") }],
		[
			"inspector-draw",
			{
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("amber"),
				"margin-left": "auto",
			},
		],
		[
			"inspector-empty",
			{
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
			},
		],
		[
			"inspector-canvas-head",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.12em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"canvas-host",
			{
				flex: "1",
				"min-height": "320px",
				position: "relative",
				display: "flex",
				overflow: "auto",
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.lg}px`,
				background: v("cabinet"),
			},
		],
		[
			"canvas-empty",
			{
				position: "absolute",
				inset: "0",
				display: "flex",
				"align-items": "center",
				"justify-content": "center",
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: v("plate-grey"),
			},
		],
		[
			"ledger-head",
			{
				display: "flex",
				"justify-content": "space-between",
				gap: `${BOARD.space.sm}px`,
				paddingBottom: `${BOARD.space.xs}px`,
				"border-bottom": `1px solid ${v("ring")}`,
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.1em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"ledger-grid",
			{
				display: "grid",
				"grid-template-columns": "repeat(4, minmax(0, 1fr))",
				gap: `${BOARD.space.sm}px`,
				"margin-top": `${BOARD.space.sm}px`,
			},
		],
		[
			"ledger-label",
			{
				"font-family": RAMP.label.font,
				"font-size": "8px",
				"letter-spacing": "0.1em",
				"text-transform": "uppercase",
				color: v("plate-grey"),
			},
		],
		[
			"ledger-value",
			{
				"font-family": RAMP.data.font,
				"font-size": "11px",
				color: v("ivory"),
				"margin-top": "2px",
			},
		],
		[
			"live-branch",
			{
				display: "flex",
				gap: `${BOARD.space.sm}px`,
				"align-items": "baseline",
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
			},
		],
		[
			"live-branch-label",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.12em",
				"text-transform": "uppercase",
				color: v("amber"),
				"white-space": "nowrap",
			},
		],
		[
			"inspector-journal",
			{
				display: "flex",
				"flex-direction": "column",
				"min-height": "0",
				flex: "1",
			},
		],
		[
			"journal-summary",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"tree-summary",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"tree-summary-row",
			{
				display: "grid",
				"grid-template-columns": "1fr auto",
				gap: "2px 8px",
				padding: "4px 0",
				"border-bottom": `1px solid ${v("ring-faint")}`,
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
			},
		],
		["tree-summary-branch", { color: v("ivory") }],
		["tree-summary-count", { color: v("amber"), "text-align": "right" }],
		[
			"tree-summary-next",
			{ "grid-column": "1 / -1", "font-size": "9px", color: v("plate-grey") },
		],
		[
			"journal-screen-main",
			{ flex: "1", "min-height": "0", padding: `${BOARD.space.lg}px` },
		],
		[
			"journal-screen-body",
			{
				height: "100%",
				display: "grid",
				"grid-template-columns": "minmax(0, 1fr) 260px",
				gap: `${BOARD.space.md}px`,
				"min-height": "0",
			},
		],
		[
			"journal-main",
			{
				display: "flex",
				"flex-direction": "column",
				"min-height": "0",
				"max-width": "82ch",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"journal-side",
			{
				position: "sticky",
				top: "0",
				"align-self": "start",
				"max-height": "100%",
				"overflow-y": "auto",
				"min-height": "0",
			},
		],
		[
			"journal-rows-full",
			{ "max-height": "none", flex: "1", "min-height": "0" },
		],
		[
			"journal-rows-inspector",
			{
				"max-height": "none",
				flex: "1",
				"min-height": "0",
				"overflow-y": "auto",
			},
		],
		[
			"tree-screen-main",
			{
				flex: "1",
				"min-height": "0",
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.md}px`,
				padding: `${BOARD.space.lg}px`,
			},
		],
		[
			"tree-canvas",
			{
				flex: "1",
				"min-height": "0",
				overflow: "auto",
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.lg}px`,
				background: v("surface"),
				padding: `${BOARD.space.sm}px`,
			},
		],
		[
			"tree-svg",
			{ width: "100%", "min-width": "900px", height: "auto", display: "block" },
		],
		["tree-svg-node", { cursor: "pointer" }],
		[
			"tree-detail",
			{
				border: `1px solid ${v("amber-dim")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: "10px 12px",
				background: v("surface"),
			},
		],
		[
			"tree-detail-head",
			{
				display: "flex",
				"justify-content": "space-between",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"tree-detail-kicker",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.12em",
				"text-transform": "uppercase",
				color: v("amber"),
			},
		],
		[
			"tree-detail-cost",
			{ "font-family": RAMP.data.font, "font-size": "12px", color: v("amber") },
		],
		[
			"tree-detail-title",
			{
				"font-family": RAMP.display.font,
				"font-size": "24px",
				"font-weight": 600,
				color: v("ivory"),
				"margin-top": "2px",
			},
		],
		[
			"tree-detail-body",
			{
				display: "flex",
				"flex-wrap": "wrap",
				gap: "4px 14px",
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
				"margin-top": "4px",
			},
		],
		[
			"tree-detail-note",
			{
				"font-family": RAMP.data.font,
				"font-size": "9px",
				color: v("plate-grey"),
				"margin-top": "6px",
			},
		],
		["rig-flow", { height: "auto !important", "min-height": "100dvh" }],
		[
			"board-flow",
			{
				flex: "none !important",
				"max-height": "none",
				"overflow-y": "visible !important",
			},
		],
		[
			"records-flow",
			{ flex: "none !important", "overflow-y": "visible !important" },
		],
		[
			"inspector-body-mobile",
			{ "grid-template-columns": "1fr", "overflow-y": "auto" },
		],
		["inspector-center-mobile", { "min-height": "52vh" }],
		[
			"ledger-grid-mobile",
			{ "grid-template-columns": "repeat(2, minmax(0, 1fr))" },
		],
		["journal-screen-body-mobile", { "grid-template-columns": "1fr" }],
		["screen-strip-mobile", { gap: `${BOARD.space.sm}px` }],
		["strip-status-mobile", { "margin-left": "0" }],
		["stage-clock-mobile", { top: "auto", bottom: "14px", left: "14px" }],
		// The rail becomes a flowing second band; only the page scrolls.
		[
			"rail-stacked",
			{
				width: "auto",
				flex: "none",
				"min-height": "0",
				overflow: "visible",
				"border-left": "none",
				"border-top": `1px solid ${v("ring")}`,
			},
		],
	],

	// The `:root` custom properties and the base/scrollbar preflight, both in
	// the generated stylesheet — the page loads virtual:uno.css and nothing
	// else.
	preflights: [
		{
			layer: "theme",
			getCSS: (): string => {
				const decls = Object.entries(CSS_VARIABLES)
					.map(([name, value]) => `\t${name}: ${value};`)
					.join("\n");
				// The keyframes ride the theme layer: the rules reference them
				// from raw `animation:` declarations, and theme.animation's
				// keyframes only emit through `animate-*` utilities — without
				// this the folds never ship (008 P7.5, three seats).
				const keyframes = Object.entries(KEYFRAMES)
					.map(([name, body]) => `@keyframes ${name}${body}`)
					.join("\n");
				return `:root {\n${decls}\n}\n${keyframes}\n`;
			},
		},
		{
			layer: "base",
			getCSS: (): string => {
				// The config loads through vite's node ESM and through the
				// vitest project's config loader, whose import.meta.url shim
				// is unreliable — anchor on the project root instead. Every
				// gate and script runs with cwd = htd-web.
				return readFileSync("src/styles/board.css", "utf8");
			},
		},
	],
	safelist: COMPOSED,
});
