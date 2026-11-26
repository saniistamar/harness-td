// The token home of the next tree (008 P5.5). Every color, size, spacing,
// duration, and curve the new tree draws with lives here; nothing else may
// carry a magic number. The palette, arena, FX, and curves carry over from
// the old `src/tokens.ts`; MOTION and EVENTS hold the game database's own
// tokens (the slew recovery, the transport-stale gate, the event ring cap)
// that P5.2–P5.4 consume.
//
// The RUST mirror imports the Rust-emitted snapshot directly: tuning
// constants the client displays are pinned to the module source, never
// hand-copied.

import snapshot from "../rust_snapshot.json";

/** The Rust side of the mirror, read at runtime from rust_snapshot.json
 *  (re-emitted by `HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot` in
 *  htd-spacetime and committed). */
export const RUST = {
	/** Per-wave spawn-rate and HP multiplier (mirror of world.rs WAVE_SCALE). */
	waveScale: snapshot.waveScale as number,
	/** Wave-1 baseline chaser HP (mirror of world.rs BASE_ENEMY_HP). */
	baseEnemyHp: snapshot.baseEnemyHp as number,
	/** Tower integrity maximum (mirror of world.rs INTEGRITY_MAX). */
	integrityMax: snapshot.integrityMax as number,
	/** Wave length in server ticks (mirror of world.rs WAVE_DURATION_TICKS). */
	waveDurationTicks: snapshot.waveDurationTicks as number,
	/** Server tick length in ms (mirror of world.rs TICK_MS). */
	tickMs: snapshot.tickMs as number,
} as const;

export const PALETTE = {
	// The Board world (008 P7.1, the branch's D8 record): matte cabinet
	// charcoal chrome around a near-black arena stage, ivory flap glyphs, one
	// amber signal. The KEYS are load-bearing — the arena renderer and the
	// UnoCSS theme read them unchanged; only the values carry the world.
	bg: "#101318",
	/** The arena ground: near-black tarmac under faint warm rings. */
	field: "#0b0d10",
	ring: "#2b2f36",
	ringFaint: "#191d22",
	/** Ivory — flap glyphs and the exec grammar. */
	fg: "#e9e3d3",
	/** Warm plate grey; stays ≥ 4.5:1 on panel and surface (DESIGN.md). */
	muted: "#9d9681",
	/** The one signal: amber — announcements, armed states, the under-face. */
	accent: "#ffbe5c",
	accentDim: "#8a5f26",
	danger: "#e2584a",
	/** Program-live sage: the roster's LIVE cells and the editor's selected
	 *  wire state. Deliberately quiet next to the amber signal. */
	ok: "#95bd74",
	/** Deeper amber: shells, bool wires, move charges — the accent's shadow. */
	warn: "#d99a3d",
	/** Tower body: light ivory-steel. */
	tower: "#d3cec0",
	/** The shield archetype's steel — unmistakably darker than the tower's
	 *  ivory-steel (the one archetype that resists beams must not read as a
	 *  second tower at 1×). */
	shield: "#6b7076",
	/** Cabinet chrome surfaces. */
	panel: "#151a20",
	surface: "#1e242b",
	nodeBg: "#12161b",
	/** Node headers: amber-olive for flow (programs run the world), slate
	 *  for value (pure functions). */
	flowHeader: "#453a20",
	valueHeader: "#2b323a",
	/** Exec wires and pins carry the plain ivory. */
	wireExec: "#e9e3d3",
} as const;

export const ARENA = {
	/** World units — mirror of htd-spacetime/src/geom.rs. */
	radius: 800,
	pad: 40,
	towerRadius: 30,
	/** Screen margin around the spawn rim, in world units. */
	margin: 110,
	/** Concentric guide rings between tower and rim. */
	guideRings: [250, 480, 660],
	/** The placement guide ring — click-to-place puts the module at the
	 *  click angle on this radius. */
	placeRing: 400,
} as const;

/** Motion tokens (008 D6): the tick quantum the segments play against, the
 *  slew that recovers part of a hold, and the transport-stale gate (008 D7:
 *  no world row for longer than the token is a stale plate). The Board's
 *  own motion rides beside them: the split-flap fold and its cascade
 *  stagger, the banner fade, and the D7 sampled-highlight rate — the fold
 *  carries meaning, not motion, so 20 Hz row noise never flips. */
export const MOTION = {
	/** Server tick — the interpolation quantum (mirror of world.rs TICK_MS). */
	tickMs: RUST.tickMs,
	/** One 60fps frame: how much of a hold the segment after it recovers. */
	slewMs: 16,
	/** A world row older than this is a stale transport, not a quiet sim. */
	staleMs: 3000,
	/** Split-flap leaf fold: one cell flip (the signature announce). */
	flipMs: 420,
	/** Stagger between letters flipping in a banner cascade. */
	flipStaggerMs: 36,
	/** Wave banner fade-in (W10/R3: ≤ 400 ms — F14: a single long transition
	 *  never reached full opacity before the timer ended it). */
	bannerFadeMs: 300,
	/** The resume-beat overlay's fade (W8). */
	resumeFadeMs: 480,
	/** Refusal toast fade-in (W4). */
	refusalFadeMs: 160,
	/** Executing-node highlight sample rate (D7: ~5 Hz, never per-tick). */
	highlightMs: 200,
} as const;

/** Game database tokens (008 D5): the event ring is capped at write and
 *  kept for the wave — 256 events covers a wave's kill feed with headroom. */
export const EVENTS = {
	ringCap: 256,
} as const;

/** The Board's income window (W14, 008 P7.3): the rolling per-minute
 *  resource inflow samples over the window, at least one sample step apart —
 *  gains only, so spending is never negative income. */
export const INCOME = {
	windowMs: 30_000,
	sampleMs: 1_000,
} as const;

/** Shell beat tokens (008 P6.3): the transient HUD beats live in the model
 *  and their timers are commands; these are the spans those commands sleep
 *  for. The banner's span is the fade-in plus the full-opacity hold the
 *  old client timed separately (300 + 2300, the F14 split). The heartbeat
 *  re-evaluates the stale predicate when nothing arrives (D7's flag is a
 *  time predicate); the arrival arm outlives an applied batch with zero
 *  changed rows by one second. */
export const SHELL = {
	/** The banner's span is the fade-in plus the full-opacity hold the old
	 *  client timed separately (300 + 2300, the F14 split). */
	bannerMs: MOTION.bannerFadeMs + 2300,
	toastMs: 6000,
	lossFlashMs: 900,
	pushDebounceMs: 300,
	staleHeartbeatMs: 500,
	arrivalArmMs: 1000,
} as const;

/** W1: ONE warning-threshold system — the integrity bands in % of the
 *  maximum. The counter bands, the tower ring, and any future gauge read
 *  these; the old HUD-only 35 is gone. */
export const WARNING = {
	warn: 50,
	danger: 25,
} as const;

/** The Board's layout tokens (008 P7.1, from DESIGN.md): the rig stacks
 *  under 900px; radii are 4px on plates, 6px on the two big windows, 3px
 *  inside editor node inputs; spacing steps xs/sm/md/lg. */
export const BOARD = {
	breakpointPx: 900,
	radius: { sm: 3, md: 4, lg: 6 },
	space: { xs: 4, sm: 8, md: 12, lg: 14 },
} as const;

/** The three self-hosted faces (DESIGN.md Typography): condensed stencil
 *  grotesque for announcements, mono for data, workhorse sans for prose. */
export const FONTS = {
	flap: '"Saira Condensed", "Arial Narrow", sans-serif',
	ui: '"Saira", system-ui, sans-serif',
	mono: '"Spline Sans Mono", ui-monospace, monospace',
} as const;

/** The type ramps (DESIGN.md Typography): one job per face. */
export const RAMP = {
	display: {
		font: FONTS.flap,
		size: 44,
		weight: 700,
		leading: 1,
		tracking: "0.05em",
	},
	title: {
		font: FONTS.flap,
		size: 28,
		weight: 600,
		leading: 1,
		tracking: "0.05em",
	},
	label: {
		font: FONTS.mono,
		size: 10,
		weight: 600,
		leading: 1.5,
		tracking: "0.18em",
	},
	body: {
		font: FONTS.ui,
		size: 14,
		weight: 400,
		leading: 1.45,
		tracking: "normal",
	},
	data: {
		font: FONTS.mono,
		size: 15,
		weight: 400,
		leading: 1.5,
		tracking: "normal",
	},
} as const;

/** The stylesheet's keyframes (008 P7.1): the flap fold and the amber
 *  under-face glint — the fold is the only expressive motion — plus the
 *  banner and toast fade-ins. The resume veil and the loss flash stay
 *  transitions: they fade both ways on a persistent element. */
export const KEYFRAMES = {
	"flap-fold": "{from{transform:rotateX(0deg)}to{transform:rotateX(-180deg)}}",
	"flap-under": "{0%,42%{opacity:0}58%,78%{opacity:0.28}100%{opacity:0}}",
	"banner-in": "{from{opacity:0}to{opacity:1}}",
	"toast-in":
		"{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}",
} as const;

/** The palette as CSS custom properties under the DESIGN.md color names
 *  (`htd-` namespaced). The UnoCSS theme's colors read these vars, so a
 *  retune in PALETTE lands everywhere at once; the PALETTE keys stay the
 *  load-bearing names for the renderer code. */
export const CSS_VARIABLES: Readonly<Record<string, string>> = {
	"--htd-arena-ground": PALETTE.field,
	"--htd-cabinet": PALETTE.bg,
	"--htd-panel": PALETTE.panel,
	"--htd-surface": PALETTE.surface,
	"--htd-editor-node": PALETTE.nodeBg,
	"--htd-ring": PALETTE.ring,
	"--htd-ring-faint": PALETTE.ringFaint,
	"--htd-ivory": PALETTE.fg,
	"--htd-plate-grey": PALETTE.muted,
	"--htd-amber": PALETTE.accent,
	"--htd-amber-deep": PALETTE.warn,
	"--htd-amber-dim": PALETTE.accentDim,
	"--htd-danger": PALETTE.danger,
	"--htd-sage-live": PALETTE.ok,
	"--htd-tower-steel": PALETTE.tower,
	"--htd-shield-steel": PALETTE.shield,
	"--htd-flow-header": PALETTE.flowHeader,
	"--htd-value-header": PALETTE.valueHeader,
	"--htd-wire-exec": PALETTE.wireExec,
	"--htd-font-flap": FONTS.flap,
	"--htd-font-ui": FONTS.ui,
	"--htd-font-mono": FONTS.mono,
	"--htd-dur-flip": `${MOTION.flipMs}ms`,
	"--htd-dur-flip-stagger": `${MOTION.flipStaggerMs}ms`,
	"--htd-dur-banner-fade": `${MOTION.bannerFadeMs}ms`,
	"--htd-dur-loss-flash": `${SHELL.lossFlashMs}ms`,
	"--htd-dur-resume-fade": `${MOTION.resumeFadeMs}ms`,
	"--htd-dur-refusal-fade": `${MOTION.refusalFadeMs}ms`,
	"--htd-radius-sm": `${BOARD.radius.sm}px`,
	"--htd-radius-md": `${BOARD.radius.md}px`,
	"--htd-radius-lg": `${BOARD.radius.lg}px`,
	"--htd-space-xs": `${BOARD.space.xs}px`,
	"--htd-space-sm": `${BOARD.space.sm}px`,
	"--htd-space-md": `${BOARD.space.md}px`,
	"--htd-space-lg": `${BOARD.space.lg}px`,
};

export const FX = {
	/** Kill burst: expanding ring + cross flash radii, world units. */
	burst: { inner: 6, outer: 30, cross: 7 },
	/** Spawn pulse at the rim: radii in world units. */
	spawnPulse: { inner: 12, outer: 26, alpha: 0.5 },
	/** Projectile trail: how many ticks of travel it traces, at what alpha. */
	trail: { ticks: 2, alpha: 0.6, widthPx: 2 },
	/** Beam tracer fade: floor on the fade window, ms. */
	beam: { fadeMinMs: 150, alpha: 0.9 },
	/** Glyphs never render smaller than this many screen pixels. */
	minGlyphPx: 6,
	/** The target dash reads at 1× — alpha and stroke, screen px floor. */
	target: { alpha: 0.85, widthPx: 2, dash: [5, 6] },
	/** Guide ring for click-to-place (screen-constant stroke). */
	placeGuide: { alpha: 0.7, widthPx: 2, dash: [10, 8] },
} as const;

/** Easing curves for the decays above: 0→1 elapsed ratio, 1→0 value. */
export const CURVES = {
	/** Fast out, soft tail — bursts and pulses. */
	out: (t: number): number => 1 - (1 - t) * (1 - t),
	/** Linear — tracers and beams. */
	linear: (t: number): number => 1 - t,
} as const;

/** Enemy glyph geometry, in world units (row `r` is authoritative; these
 *  are the archetype vertex counts and radius fallbacks). */
export const GLYPH = {
	chaser: { r: 10, sides: 3 },
	swarm: { r: 7, sides: 4 },
	tank: { r: 14, sides: 6 },
	shield: { r: 16, sides: 8 },
	/** Tower integrity ring width. */
	towerRingW: 5,
	/** Module body size (rounded square half-extent). */
	moduleHalf: 14,
	/** Projectile dot radii. */
	bolt: 3.5,
	shell: 5.5,
	/** Beam tracer width. */
	beamW: 2.5,
	/** Target-line width (screen-px floor wins at full-arena zoom). */
	targetW: 1.5,
} as const;

/** Mix two `#rrggbb` colors — the damage lerp's formula: t=0 is `a`, t=1
 *  is `b`, clamped. */
export function mixHex(a: string, b: string, t: number): string {
	const k = Math.max(0, Math.min(1, t));
	const channel = (i: number): number =>
		Math.round(
			Number.parseInt(a.slice(1 + i * 2, 3 + i * 2), 16) * (1 - k) +
				Number.parseInt(b.slice(1 + i * 2, 3 + i * 2), 16) * k,
		);
	return `#${channel(0).toString(16).padStart(2, "0")}${channel(1).toString(16).padStart(2, "0")}${channel(2).toString(16).padStart(2, "0")}`;
}
