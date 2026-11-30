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
	// flap sizes (views/flap.ts composes `flap-${size}`)
	"flap-xl",
	"flap-md",
	"flap-sm",
	"flap-clock",
	"flap-xs",
	"flap-banner",
	"flap-banner-compact",
	// The feed rail's three classes compose from the row kind (027 D11).
	"feed-comment",
	"feed-action",
	"feed-event",
	// The towers' program mark composes from the row state.
	"tower-mark",
	"mark-live",
	"mark-staged",
	"mark-idle",
	// The enemy viewer's health bar composes its fill band (views/panels.ts).
	"hp-fill",
	"hp-fill-warn",
	"hp-fill-danger",
	// The canvas host's drag state (canvas/render.ts).
	"canvas-panning",
	// The ladder bar's notches compose from the held tiers (027 D12).
	"ladder-notch",
	"ladder-notch-held",
	// The read-only screens' shell (main.ts composes the screen switch).
	"screen",
	// stage.ts show states
	"banner-show",
	"veil-show",
	// The editor's runtime compositions (P9): the header family and the
	// wire kinds are interpolated from data — the canvas render walk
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
];

/** The `board-down:` variant: the rig stacks at ≤ 1100px (BOARD.breakpointPx).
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

/** The `mobile:` variant: the phone step, where the Game screen is the
 *  arena, its stat strip, and the Feed below them. */
const mobile = {
	name: "mobile",
	match: (matcher: string): undefined | object => {
		const prefix = "mobile:";
		if (!matcher.startsWith(prefix)) return undefined;
		return {
			matcher: matcher.slice(prefix.length),
			handle: (
				input: { parent?: string },
				next: (input: object) => object,
			): object =>
				next({
					...input,
					parent: `@media (max-width: ${BOARD.mobilePx}px)`,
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
	variants: [boardDown, mobile],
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
		// optional health bar beneath it.
		{
			"counter-row":
				"flex flex-col gap-[3px] border-b border-ring bg-transparent pb-[3px] text-ivory",
		},
		// ---- the navbar (027 D12): brand, doors, connection truth ----
		{
			navbar:
				"flex flex-shrink-0 items-center gap-md border-b border-ring bg-panel px-lg py-[10px] mobile:hidden",
		},
		{
			"nav-brand":
				"font-flap text-[13px] font-bold lowercase tracking-[0.22em] text-ivory",
		},
		{ "nav-doors": "flex gap-[2px] font-mono text-[12px]" },
		{
			"nav-door":
				"cursor-pointer rounded-sm border border-transparent bg-transparent px-sm py-[3px] text-plate-grey lowercase hover:border-ring-faint hover:bg-surface hover:text-ivory",
		},
		{
			"nav-active":
				"border-ring-faint bg-surface text-amber hover:border-ring-faint hover:bg-surface hover:text-amber",
		},
		{ "nav-truth": "flex items-center gap-sm font-mono text-[11px]" },
		{ "nav-truth-text": "lowercase tracking-[0.14em] text-plate-grey" },
		{ "nav-truth-group": "ml-auto flex items-center gap-sm" },
		{
			"nav-mute":
				"cursor-pointer rounded-sm border border-transparent bg-transparent p-[2px] text-plate-grey hover:border-ring-faint hover:bg-surface hover:text-ivory",
		},
		{ "nav-mute-open": "text-ivory" },
		{
			"nav-dot":
				"inline-block size-[9px] rounded-full bg-[color-mix(in_srgb,var(--htd-sage-live)_70%,var(--htd-ring))]",
		},
		{ "nav-dot-hot": "bg-amber" },
		// ---- the feed rail (027 D11/D12): the memory, on the left ----
		{
			"feed-rail": `relative flex min-h-0 flex-shrink-0 flex-col overflow-hidden border-r border-ring bg-panel w-[clamp(${RAIL.minPx}px,${RAIL.preferredVw}vw,${RAIL.maxPx}px)] board-down:w-full board-down:h-[45vh] board-down:border-r-0 board-down:border-t`,
		},
		{
			"feed-scroll":
				"flex min-h-0 flex-1 flex-col gap-[6px] overflow-y-auto px-sm py-sm",
		},
		{
			"feed-head":
				"flex items-baseline justify-between font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-plate-grey",
		},
		{
			"feed-order":
				"text-[9px] font-normal lowercase tracking-[0.08em] text-plate-grey",
		},
		{
			// 027 R49: the rows keep their full content height — a
			// shrink-to-fit child makes the rail report no overflow while
			// its newest rows paint below the clip. The follow element
			// pins the scroller once the rows overflow.
			"feed-rows": "flex flex-shrink-0 flex-col gap-[10px]",
		},
		{
			// One row, one announcement: the title line reads at a glance,
			// the composition and the details below it, structured — never
			// a paragraph.
			"feed-row":
				"relative flex flex-col gap-[6px] overflow-hidden rounded-md border border-ring-faint border-l-2 bg-surface px-[10px] py-[9px] transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--htd-surface)_82%,var(--htd-ivory))]",
		},
		{ "feed-head-line": "flex items-baseline gap-[8px]" },
		{
			"feed-title":
				"font-flap text-[15px] font-semibold tracking-[0.04em] text-ivory",
		},
		{
			"feed-author":
				"ml-auto flex shrink-0 items-center gap-[5px] font-mono text-[10px] tracking-[0.08em] text-plate-grey",
		},
		{ "feed-author-name": "lowercase" },
		{ "feed-author-lead": "ml-0" },
		{
			"feed-chip":
				"inline-block size-[8px] shrink-0 rounded-[2px] border border-[color-mix(in_srgb,var(--htd-ring)_60%,transparent)]",
		},
		{ "feed-text": "text-[13px] leading-snug text-ivory" },
		{
			"feed-chips": "flex flex-wrap items-center gap-x-[10px] gap-y-[3px]",
		},
		{
			"feed-chip-item":
				"font-mono text-[10.5px] tracking-[0.04em] text-plate-grey [font-variant-numeric:tabular-nums]",
		},
		{
			"feed-details": "flex flex-wrap items-baseline gap-x-[12px] gap-y-[3px]",
		},
		{
			"feed-detail":
				"flex items-baseline gap-[5px] font-mono text-[10.5px] [font-variant-numeric:tabular-nums]",
		},
		{
			"feed-detail-key":
				"text-[9px] uppercase tracking-[0.14em] text-plate-grey",
		},
		{ "feed-detail-value": "text-ivory" },
		{ "feed-world": "text-plate-grey" },
		{ "feed-player": "" },
		{
			"feed-comment":
				"border-l-[color-mix(in_srgb,var(--htd-sage-live)_70%,transparent)] font-[family-name:var(--htd-font-ui)]",
		},
		{ "feed-action": "border-l-[var(--htd-amber)] font-mono" },
		{ "feed-event": "border-l-[var(--htd-plate-grey)] font-mono" },
		{
			"feed-note":
				"mt-[2px] flex items-baseline gap-[6px] border-l border-ring-faint pl-[8px] text-[12.5px] italic leading-snug text-ivory",
		},
		{
			"feed-anchor":
				"inline-block font-mono text-[9px] uppercase not-italic tracking-[0.14em] text-amber",
		},
		{
			// A comment keeps its prose: the agent's own voice, one block.
			"comment-line": "flex flex-col gap-[4px]",
		},
		{
			"row-danger":
				"border-[color-mix(in_srgb,var(--htd-danger)_45%,var(--htd-ring-faint))]",
		},
		{
			"arena-notes": "pointer-events-none absolute inset-0 z-[2]",
		},
		{
			"arena-note":
				"absolute max-w-[180px] -translate-x-1/2 -translate-y-[130%] rounded-md border border-[color-mix(in_srgb,var(--htd-amber)_45%,var(--htd-ring-faint))] bg-[color-mix(in_srgb,var(--htd-cabinet)_88%,transparent)] px-[8px] py-[5px] font-[family-name:var(--htd-font-ui)] text-[11.5px] leading-snug text-ivory shadow-[0_6px_18px_rgba(0,0,0,0.35)] backdrop-blur-[2px]",
		},
		// The phone step's one read (Game screen): the arena above, the
		// basics below — hidden from the keyboard-sized rig.
		{
			"mobile-stats":
				"hidden flex-wrap items-center gap-x-[16px] gap-y-[4px] border-t border-ring bg-panel px-md py-[9px] mobile:flex",
		},
		{
			"mobile-stat":
				"flex items-baseline gap-[6px] font-mono text-[13px] tracking-[0.08em] [font-variant-numeric:tabular-nums]",
		},
		// ---- the stage and its wave line (PNG 1) ----
		{
			"wave-line-holder":
				"absolute top-[10px] left-[14px] right-[14px] z-[4] mobile:hidden",
		},
		{ "wave-line": "flex items-center gap-md" },
		{
			"wave-read":
				"flex items-baseline gap-[6px] font-mono text-[13px] tracking-[0.12em] text-ivory [font-variant-numeric:tabular-nums]",
		},
		// R44: the wave line's counter labels in the 10px mono uppercase
		// label plane (DESIGN's data typography), the value beside them.
		{
			"wave-label":
				"font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-plate-grey",
		},
		{ "wave-value": "[font-variant-numeric:tabular-nums]" },
		// ---- the right column (PNG 1): time, stats, players, panels ----
		{
			"game-column":
				"flex w-[clamp(280px,22vw,360px)] flex-shrink-0 flex-col gap-md overflow-y-auto border-l border-ring bg-panel px-sm py-sm board-down:w-full board-down:border-l-0 board-down:border-t mobile:hidden",
		},
		// The roster reads as a stack; the viewer and inspector follow it —
		// no pinned foot, so the old dead gap under the players is gone.
		{ "column-tail": "flex flex-col gap-md" },
		{ "time-read": "flex flex-col gap-[4px]" },
		{
			"rail-label":
				"font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-plate-grey",
		},
		{
			"clock-cells":
				"flex items-center gap-[3px] [font-variant-numeric:tabular-nums]",
		},
		{
			"stats-row":
				"flex items-center justify-between gap-[8px] border-y border-ring py-sm",
		},
		{ stat: "flex items-baseline gap-[5px] whitespace-nowrap text-ivory" },
		{
			"stat-label":
				"font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-plate-grey",
		},
		{
			// 027 R49: the value INHERITS the band colour set on `.stat`
			// (stat-warn / stat-danger) — an ivory colour here overrode
			// it and the Health band never fired in a still.
			"stat-value":
				"font-mono text-[15px] whitespace-nowrap [font-variant-numeric:tabular-nums]",
		},
		{ "stat-warn": "text-amber-deep" },
		{ "stat-danger": "text-danger" },
		{
			"stat-total": "text-[11px] tracking-[0.04em] text-plate-grey",
		},
		{
			"stat-value-read":
				"font-mono text-[12px] text-ivory [font-variant-numeric:tabular-nums]",
		},
		{ "players-row": "flex flex-col gap-[4px]" },
		{
			"player-reads": "flex flex-col border-t border-ring-faint",
		},
		{
			"player-read":
				"flex flex-col gap-[7px] border-b border-ring-faint px-[2px] py-[9px]",
		},
		{
			"player-read-head": "flex items-center justify-between gap-[8px]",
		},
		{
			"player-identity": "flex min-w-0 items-center gap-[6px]",
		},
		{
			"player-swatch":
				"inline-block size-[8px] shrink-0 rounded-[2px] border border-[color-mix(in_srgb,var(--htd-ring)_60%,transparent)]",
		},
		{
			"player-read-name":
				"overflow-hidden text-ellipsis whitespace-nowrap font-flap text-[16px] font-semibold tracking-[0.06em]",
		},
		{
			"player-link":
				"underline decoration-dotted decoration-[color-mix(in_srgb,currentColor_55%,transparent)] underline-offset-[3px] hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber",
		},
		{
			"player-credit":
				"flex shrink-0 items-center gap-[4px] text-amber [font-variant-numeric:tabular-nums]",
		},
		{ "player-credit-icon": "shrink-0" },
		{
			"player-credit-value": "font-mono text-[13px] text-ivory",
		},
		{
			"player-gauge": "grid grid-cols-[42px_1fr_46px] items-center gap-[7px]",
		},
		{
			"player-gauge-label":
				"font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-plate-grey",
		},
		{
			"player-gauge-track":
				"h-[5px] overflow-hidden rounded-[2px] bg-ring-faint",
		},
		{
			"player-gauge-fill": "block h-full rounded-[2px] bg-amber",
		},
		{
			"player-gauge-value":
				"text-right font-mono text-[10px] text-ivory [font-variant-numeric:tabular-nums]",
		},
		{
			"player-chip":
				"cursor-pointer rounded-sm border border-ring-faint bg-surface px-[8px] py-[3px] font-mono text-[12px] lowercase hover:border-ring",
		},
		{ "player-chip-selected": "border-amber" },
		// ---- the viewer and the inspector (027 D12/R7) ----
		{
			viewer:
				"flex min-h-[96px] flex-col gap-[8px] rounded-lg border border-ring bg-surface p-sm",
		},
		{
			inspector:
				"flex min-h-[96px] flex-col gap-[6px] rounded-lg border border-ring bg-surface p-sm",
		},
		{
			"panel-head":
				"font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-plate-grey",
		},
		{
			"panel-empty":
				"font-mono text-[11px] lowercase tracking-[0.08em] text-plate-grey",
		},
		{ "stat-row": "flex items-baseline justify-between gap-sm" },
		{
			"inspector-note":
				"mt-[6px] border-t border-ring-faint pt-[7px] text-[12px] leading-snug text-plate-grey",
		},
		{ "viewer-glyph": "flex h-[56px] items-center justify-center" },
		{ "viewer-figure": "flex items-center gap-[10px]" },
		// The enemy's health read: one bar under the glyph, banded like the
		// Health stat — the number stays in the inspector.
		{ "hp-bar": "h-[6px] w-full overflow-hidden rounded-[2px] bg-ring-faint" },
		{ "hp-fill": "block h-full rounded-[2px] bg-amber" },
		{ "hp-fill-warn": "bg-amber-deep" },
		{ "hp-fill-danger": "bg-danger" },
		{
			"hp-read":
				"font-mono text-[10px] tracking-[0.08em] text-plate-grey [font-variant-numeric:tabular-nums]",
		},
		{
			"viewer-kind":
				"font-mono text-[12px] lowercase tracking-[0.14em] text-ivory",
		},
		{ "viewer-player": "flex items-center gap-[8px]" },
		{
			"viewer-name":
				"font-flap text-[20px] font-semibold lowercase tracking-[0.08em]",
		},
		{
			"viewer-owner":
				"font-mono text-[11px] lowercase tracking-[0.08em] text-plate-grey",
		},
		// ---- the pregame overlay (027 D4/D5) ----
		{
			pregame:
				"absolute inset-0 z-20 flex items-center justify-center bg-[color-mix(in_srgb,var(--htd-cabinet)_94%,transparent)]",
		},
		{
			"pregame-plate":
				"flex w-[min(500px,90vw)] flex-col items-center gap-md rounded-lg border border-ring bg-panel p-lg shadow-[inset_0_1px_0_rgba(242,228,207,0.06)]",
		},
		{
			// R45: the plate's URL and join code — mono data lines a guest
			// reads across the table and relays.
			"pregame-line":
				"font-mono text-[12px] tracking-[0.06em] text-amber [font-variant-numeric:tabular-nums] [overflow-wrap:anywhere]",
		},
		{ "pregame-roster": "flex w-full flex-wrap justify-center gap-[6px]" },
		{
			"pregame-count":
				"font-mono text-[12px] tracking-[0.1em] text-ivory [font-variant-numeric:tabular-nums]",
		},
		{
			"pregame-rate": "font-mono text-[12px] tracking-[0.1em] text-amber",
		},
		{
			"pregame-guide":
				"grid w-full grid-cols-3 border-t border-ring-faint pt-[6px]",
		},
		{
			"guide-frame":
				"flex min-w-0 flex-col items-center gap-[2px] px-[4px] py-[2px] text-center [&+&]:border-l [&+&]:border-ring-faint",
		},
		{ "guide-svg": "h-[64px] w-full text-ivory" },
		{ "guide-ink": "text-ivory" },
		{ "guide-signal": "text-amber" },
		{
			"guide-caption":
				"font-mono text-[10px] lowercase leading-tight tracking-[0.02em] text-plate-grey",
		},
		{
			"pregame-start":
				"mt-sm w-full cursor-pointer rounded-md border border-[color-mix(in_srgb,var(--htd-amber)_45%,var(--htd-ring))] bg-surface px-md py-[10px] font-flap text-[16px] font-semibold uppercase tracking-[0.12em] text-amber hover:border-amber",
		},
		// ---- the read-only screens (modules, upgrades) ----
		{
			screen: "flex min-h-0 flex-1 flex-col gap-sm overflow-y-auto px-lg py-md",
		},
		{
			"screen-head":
				"font-flap text-[28px] font-semibold lowercase tracking-[0.05em] text-ivory",
		},
		{ "screen-body": "flex flex-col gap-md" },
		// the Modules screen's rig (PNG 2): the filter-and-list side, the
		// reading area with its camera overlay. The side is a fixed column
		// that scrolls alone; below the Board's step the rig stacks.
		{
			"modules-rig": "flex min-h-0 flex-1 gap-md board-down:flex-col",
		},
		{
			"modules-side":
				"flex min-h-0 w-[380px] flex-shrink-0 flex-col gap-sm overflow-y-auto pr-[2px] board-down:w-full board-down:overflow-visible",
		},
		{
			"modules-filter":
				"flex flex-wrap items-center gap-[6px] border-b border-ring-faint pb-sm",
		},
		{
			"modules-player":
				"flex flex-col gap-[8px] rounded-md border border-ring-faint bg-panel p-sm",
		},
		{ "modules-list": "flex flex-col gap-[6px]" },
		{
			"modules-row":
				"flex w-full cursor-pointer flex-col gap-[4px] rounded-sm border border-ring-faint bg-surface px-[10px] py-[7px] text-left font-mono text-[12px] text-ivory hover:border-ring",
		},
		{ "modules-row-selected": "border-amber" },
		{ "modules-row-head": "flex items-center gap-[6px]" },
		{ "modules-row-sub": "flex items-center gap-[6px]" },
		{
			"modules-sep": "text-[10.5px] text-plate-grey opacity-60",
		},
		{ "modules-tower": "lowercase tracking-[0.08em]" },
		{
			"modules-name": "lowercase tracking-[0.08em] text-amber",
		},
		{
			"modules-desc":
				"truncate text-[10.5px] lowercase tracking-[0.06em] text-plate-grey",
		},
		{
			"modules-meta":
				"text-[10.5px] tracking-[0.06em] text-plate-grey [font-variant-numeric:tabular-nums]",
		},
		{ "modules-state": "ml-auto lowercase tracking-[0.1em] text-plate-grey" },
		{
			"modules-reading":
				"relative flex min-h-0 flex-1 flex-col rounded-lg border border-ring bg-panel p-sm board-down:min-h-[360px]",
		},
		{
			"modules-cam":
				"pointer-events-none absolute top-sm right-sm z-[4] h-[160px] w-[220px] overflow-hidden rounded-md border border-ring bg-arena-ground",
		},
		{ "modules-graph": "min-h-0 flex-1" },
		// the Upgrades screen (PNG 3): the two ladders as horizontal bars,
		// the selected ladder's detail panel beneath
		{
			ladders:
				"flex flex-col gap-sm rounded-md border border-ring-faint bg-panel p-sm",
		},
		{
			ladder:
				"flex cursor-pointer items-center gap-sm rounded-sm border border-ring-faint bg-surface px-sm py-[7px] hover:border-ring",
		},
		{ "ladder-selected": "border-amber" },
		{ "ladder-track": "flex flex-1 items-center gap-[4px]" },
		{
			"ladder-notch":
				"block h-[10px] w-[26px] rounded-[2px] border border-ring",
		},
		{ "ladder-notch-held": "bg-ivory" },
		{
			"ladder-read":
				"font-mono text-[13px] text-ivory [font-variant-numeric:tabular-nums]",
		},
		{
			"ladder-detail":
				"flex flex-col gap-[6px] rounded-md border border-ring-faint bg-panel p-sm",
		},
		// the boss round's flag on the wave line (027 D9)
		{
			"wave-boss":
				"rounded-sm border border-[color-mix(in_srgb,var(--htd-amber)_45%,var(--htd-ring))] px-[7px] py-[2px] font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-amber",
		},
	],
	rules: [
		// ---- the game shell: the rig plus the pregame overlay, one box
		// below the navbar band — the band draws bare above it (027
		// R44/R49: the wireframe's "navbar only") ----
		[
			"game-shell",
			{
				position: "relative",
				display: "flex",
				flex: "1",
				"flex-direction": "column",
				"min-height": "0",
			},
		],
		// ---- the rig: Feed, stage, and column, one row until 1100px ----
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
		// F3: stacked, the arena keeps a real box above the stat strip and the
		// column; the Feed sits after them at the bottom.
		["stage-stacked", { "min-height": "52vh" }],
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
			"rail-towers",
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
			"rail-tower-chips",
			{
				display: "flex",
				"flex-wrap": "wrap",
				gap: `${BOARD.space.sm}px`,
				"padding-top": `${BOARD.space.sm}px`,
			},
		],
		[
			"rail-tower-chip",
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
			"tower-peek",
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
			"tower-peek-head",
			{
				color: v("amber"),
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.12em",
				"text-transform": "uppercase",
			},
		],
		[
			"tower-peek-label",
			{
				color: v("ivory"),
				"font-family": RAMP.display.font,
				"font-size": "17px",
				"font-weight": 600,
				"text-transform": "uppercase",
			},
		],
		[
			"tower-peek-line",
			{ color: v("ivory"), "font-family": RAMP.data.font, "font-size": "11px" },
		],
		[
			"tower-peek-foot",
			{
				color: v("plate-grey"),
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.1em",
				"text-transform": "uppercase",
			},
		],
		[
			"tower-peek-refused",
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
		// W1: the health counter alone takes the bands.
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

		// F4: the stopwatch's colon — a static separator matching the sm
		// cells' face, never a plate of its own (the wireframe's --:--:--).
		[
			"clock-colon",
			{
				"font-family": RAMP.display.font,
				"font-size": "17px",
				"font-weight": 600,
				"line-height": "30px",
				color: v("ivory"),
			},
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
			"flap-clock",
			{
				// The column's stopwatch digit: one-character cells, so the
				// eight-digit read fits the panel without shrinking.
				height: "30px",
				"min-width": "20px",
				padding: "0 4px",
				"font-size": "17px",
				"font-weight": 600,
			},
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
		// The clock cells' short fold (the one clock) needs no rule here:
		// the element scopes --htd-dur-flip to --htd-dur-flip-fast on its
		// own host when the `fast` prop lands (views/flap.ts).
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
		// The banner's own layer (F1): under the wave line's row, over the
		// arena — the wave stats read alone at the frame's top (the Game PNG).
		[
			"banner-layer",
			{
				position: "absolute",
				top: "54px",
				left: "14px",
				right: "14px",
				display: "flex",
				"justify-content": "center",
				"pointer-events": "none",
				"z-index": "5",
			},
		],
		[
			"wave-banner",
			{
				// the layer centres it; the banner itself stacks cells over sub
				display: "flex",
				"flex-direction": "column",
				"align-items": "center",
				gap: "6px",
				opacity: "0",
				"pointer-events": "none",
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
				// R46: the pinned sub-line — mono amber; a tower event's
				// owner rides a colour chip, so the line flexes a gap.
				"font-family": RAMP.data.font,
				"font-size": "11px",
				"letter-spacing": "0.08em",
				color: v("amber"),
				"text-transform": "uppercase",
				display: "flex",
				"align-items": "center",
				gap: "6px",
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
		// its connection and dead-process lines.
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
		[
			"node-tip",
			{
				position: "absolute",
				left: "8px",
				bottom: "calc(100% + 6px)",
				"z-index": "5",
				"min-width": "150px",
				"max-width": "240px",
				"white-space": "pre-line",
				padding: "7px 9px",
				"border-radius": `${BOARD.radius.md}px`,
				border: `1px solid ${v("ring")}`,
				background: v("cabinet"),
				color: v("ivory"),
				"font-family": RAMP.label.font,
				"font-size": "10px",
				"line-height": "1.45",
				"pointer-events": "none",
				"box-shadow": "0 6px 18px rgba(0,0,0,0.35)",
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
		// ---- the records column (019 P6.3/P6.4): feed + tree ----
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
			"feed",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.sm}px`,
				// The feed keeps its natural height; the rows cap their own
				// scroll and the column scrolls past both panels — a flex-1
				// feed basis-0 collapses to 0 under a tall tree and the
				// tree paints over it (P6 review fix).
				flex: "0 0 auto",
				"min-height": "0",
			},
		],
		["feed-stacked", { flex: "0 0 auto", "min-height": "0" }],
		[
			"feed-rows",
			{
				display: "flex",
				"flex-direction": "column",
				"max-height": "34vh",
				"overflow-y": "auto",
				gap: `${BOARD.space.xs}px`,
			},
		],
		[
			"feed-row",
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
			"feed-kind",
			{
				"font-family": RAMP.label.font,
				"font-size": "9px",
				"letter-spacing": "0.08em",
				"text-transform": "uppercase",
				color: "inherit",
			},
		],
		[
			"feed-text",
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
			"feed-prose",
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
			"feed-divider",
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
		["feed-divider-run", { color: v("accent") }],
		[
			"feed-consequence",
			{
				"font-family": RAMP.data.font,
				"font-size": "10px",
				color: v("plate-grey"),
				"white-space": "nowrap",
			},
		],
		// The world's voice reads muted; the player's prose rides feed-prose.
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
			"feed-splits",
			{
				display: "flex",
				"flex-direction": "column",
				gap: `${BOARD.space.xs}px`,
				"flex-shrink": 0,
			},
		],
		[
			"feed-head",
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
		// (roster-id, feed-kind) — no rules of their own (019 P6.5).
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
			"tower-mark",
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
			"feed-screen-view",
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
			"inspector-towers",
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
			"inspector-tower",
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
		["inspector-tower-selected", { color: v("amber") }],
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
			// The read-only canvas host (027 D12, revised): the graph is
			// transformed to fit, never scrolled — the box clips, and the
			// modules view pans by drag at 100%. `canvas-preview` is the
			// right panel's whole-program thumbnail.
			"canvas-host",
			{
				flex: "1",
				"min-height": "0",
				position: "relative",
				display: "flex",
				overflow: "hidden",
				border: `1px solid ${v("ring")}`,
				"border-radius": `${BOARD.radius.lg}px`,
				background: v("cabinet"),
				cursor: "grab",
			},
		],
		[
			"canvas-preview",
			{
				flex: "none",
				height: "170px",
				cursor: "default",
			},
		],
		["canvas-panning", { cursor: "grabbing" }],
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
			"inspector-feed",
			{
				display: "flex",
				"flex-direction": "column",
				"min-height": "0",
				flex: "1",
			},
		],
		[
			"feed-summary",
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
			"feed-screen-main",
			{ flex: "1", "min-height": "0", padding: `${BOARD.space.lg}px` },
		],
		[
			"feed-screen-body",
			{
				height: "100%",
				display: "grid",
				"grid-template-columns": "minmax(0, 1fr) 260px",
				gap: `${BOARD.space.md}px`,
				"min-height": "0",
			},
		],
		[
			"feed-main",
			{
				display: "flex",
				"flex-direction": "column",
				"min-height": "0",
				"max-width": "82ch",
				gap: `${BOARD.space.sm}px`,
			},
		],
		[
			"feed-side",
			{
				position: "sticky",
				top: "0",
				"align-self": "start",
				"max-height": "100%",
				"overflow-y": "auto",
				"min-height": "0",
			},
		],
		["feed-rows-full", { "max-height": "none", flex: "1", "min-height": "0" }],
		[
			"feed-rows-inspector",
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
		["feed-screen-body-mobile", { "grid-template-columns": "1fr" }],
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
