// The Board's UnoCSS theme (008 P7.1). The theme takes everything from
// `src/next/tokens.ts`: the palette as CSS variables, the type ramps, radii,
// spacing, the 900px breakpoint, and the flap/banner keyframes. The custom
// rules carry the flap material, glyph, and seam; the shortcuts carry the
// named components of DESIGN.md (flap-cell, board-gate, board-status,
// counter-row, editor-button). The safelist holds every class name the views
// compose at run time (the interpolation results — static literals in the
// view sources are extracted straight from `src/**/*.ts`); the build-time
// guard in `src/next/uno-safelist.test.ts` proves the coverage.

import { readFileSync } from "node:fs";
import { defineConfig, presetWind3 } from "unocss";
import {
	BOARD,
	CSS_VARIABLES,
	FONTS,
	KEYFRAMES,
	RAMP,
} from "./src/next/tokens";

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
	// board.ts compositions
	"roll-hot",
	"roster-live",
	"roster-staged",
	"roster-idle",
	"roster-selected",
	"tick-on",
	"tick-hot",
	"counter-warn",
	"counter-danger",
	"plate-hot",
	"plate-dead",
	"gate-open",
	// stage.ts show states
	"banner-show",
	"veil-show",
	"flash-show",
	"toast-show",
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
		// counter-row: one hairline-underlined label/value row.
		{
			"counter-row":
				"flex items-baseline justify-between gap-[8px] border-b border-ring bg-transparent pb-[3px] text-ivory",
		},
		// editor-button: the editor's chrome buttons (the workspace, P9).
		{
			"editor-button":
				"cursor-pointer rounded-md border border-ring bg-surface px-[10px] py-[4px] text-[12px] text-ivory",
		},
	],
	rules: [
		// ---- the rig: stage + board, one row until 900px ----
		[
			"rig",
			{
				position: "relative",
				display: "flex",
				"min-height": "100vh",
				height: "100dvh",
			},
		],
		["rig-stacked", { "flex-direction": "column" }],
		["stage", { flex: "1", "min-width": "0", padding: "14px" }],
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
		["tick-scale", { display: "flex", gap: "2px" }],
		[
			"tick",
			{
				height: "3px",
				flex: "1",
				background: v("surface"),
				"border-radius": "1px",
			},
		],
		["tick-on", { background: v("amber-dim") }],
		["tick-hot", { background: v("amber") }],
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
			"roster-live",
			{
				color: v("sage-live"),
				"border-color": `color-mix(in srgb, ${v("sage-live")} 45%, ${v("ring")})`,
			},
		],
		[
			"roster-staged",
			{
				color: v("amber"),
				"border-color": `color-mix(in srgb, ${v("amber")} 55%, ${v("ring")})`,
			},
		],
		["roster-idle", { color: v("plate-grey") }],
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
		// The gate's open state recedes: editing lives in the workspace, not
		// the rail.
		[
			"gate-open",
			{
				color: v("ivory"),
				"border-color": v("ring"),
				background: v("panel"),
			},
		],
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
		["flap-xs", { height: "26px", padding: "0 7px", "font-size": "14px" }],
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
		[
			"toast-anchor",
			{
				position: "absolute",
				left: "0",
				right: "0",
				bottom: "12px",
				display: "flex",
				"justify-content": "center",
				"pointer-events": "none",
				"z-index": "6",
			},
		],
		[
			"refusal-surface",
			{
				background: `color-mix(in srgb, ${v("panel")} 94%, transparent)`,
				border: `1px solid ${v("danger")}`,
				"border-radius": `${BOARD.radius.md}px`,
				padding: "6px 12px",
				"max-width": "80%",
				"font-family": RAMP.data.font,
				"font-size": "12px",
				opacity: "0",
				transform: "translateY(6px)",
				transition:
					"opacity var(--htd-dur-refusal-fade) ease-out, transform var(--htd-dur-refusal-fade) ease-out",
			},
		],
		[
			"toast-show",
			{
				opacity: "1",
				transform: "translateY(0)",
				animation: "toast-in var(--htd-dur-refusal-fade) ease-out",
			},
		],
		[
			"refusal-line",
			{
				display: "flex",
				gap: `${BOARD.space.sm}px`,
				"align-items": "baseline",
				padding: "1px 0",
			},
		],
		["refusal-code", { color: v("danger"), "font-weight": "600" }],

		// ---- the compact Board strip (the workspace's one-line Board, D13) ----
		[
			"strip",
			{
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
		// A status line inside the plate: block-level, so the plate stacks
		// its connection, oracle, and dead-process lines.
		["status-line", { display: "block" }],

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
				return readFileSync("src/next/styles/board.css", "utf8");
			},
		},
	],
	safelist: COMPOSED,
});
