// D4 look tokens — THE design surface. Every color, size, spacing, motion
// curve the field and HUD draw with lives here; nothing else may carry a
// magic number. style.css reads the same values through the CSS variables
// `applyTokens()` injects at boot, so a retune lands everywhere at once.
//
// The RUST mirror (W6) imports the Rust-emitted snapshot directly: tuning
// constants the client displays are pinned to the module source, never
// hand-copied.

import snapshot from "./rust_snapshot.json";

/** The Rust side of the mirror, read at runtime from rust_snapshot.json
 *  (re-emitted by `HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot` in
 *  htd-spacetime and committed). Tests pin the file's surface too. */
export const RUST = {
	/** Per-wave spawn-rate and HP multiplier (mirror of world.rs WAVE_SCALE). */
	waveScale: snapshot.waveScale as number,
	/** Wave-1 baseline chaser HP (mirror of world.rs BASE_ENEMY_HP). */
	baseEnemyHp: snapshot.baseEnemyHp as number,
	/** Tower integrity maximum (mirror of world.rs INTEGRITY_MAX). */
	integrityMax: snapshot.integrityMax as number,
	/** Wave length in server ticks (mirror of world.rs WAVE_DURATION_TICKS). */
	waveDurationTicks: snapshot.waveDurationTicks as number,
} as const;

export const PALETTE = {
	// The Board world: matte cabinet charcoal chrome around a near-black
	// arena, ivory flap glyphs, one amber signal. The KEYS are load-bearing —
	// field.ts and the CSS variables read them unchanged; only the values
	// carry the world.
	bg: "#101318",
	/** The arena ground: near-black tarmac under faint warm rings. */
	field: "#0b0d10",
	ring: "#2b2f36",
	ringFaint: "#191d22",
	/** Ivory — flap glyphs and the exec grammar. */
	fg: "#e9e3d3",
	/** Warm plate grey; stays ≥ 4.5:1 on panel and surface. */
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
	/** W12: the placement guide ring — click-to-place puts the module at the
	 *  click angle on this radius (the old "place" button's random radius). */
	placeRing: 400,
} as const;

export const MOTION = {
	/** Server tick — the interpolation quantum. */
	tickMs: 50,
	/** Kill burst lifetime. */
	burstMs: 420,
	/** Spawn pulse lifetime at the rim. */
	spawnPulseMs: 650,
	/** Staged-swap pulse on a module (W11: the hot-swap flash). */
	swapPulseMs: 900,
	/** Split-flap leaf fold: one cell flip (the signature announce). */
	flipMs: 420,
	/** Stagger between letters flipping in a banner cascade. */
	flipStaggerMs: 36,
	/** Resume-beat overlay fade. */
	resumeFadeMs: 480,
	/** Refusal toast fade transition. */
	refusalFadeMs: 160,
	/** HUD text refresh gate (the frame loop samples at this rate). */
	hudMs: 100,
	/** Boot framing overlay hold before its fade (W15). */
	introMs: 9000,
	/** Boot framing fade-out transition. */
	introFadeMs: 600,
	/** Wave banner fade-in (W10/R3: ≤ 400 ms — F14: the old single 2600 ms
	 *  transition never reached full opacity before the timer ended it). */
	bannerFadeMs: 300,
	/** Wave banner full-opacity hold after the fade-in. */
	bannerHoldMs: 2300,
	/** Wave-loss flash hold time (W10). */
	lossFlashMs: 900,
	/** Executing-node highlight sample rate (~5 Hz, D7). */
	highlightMs: 200,
	/** Debounce for pushing program edits to the server. */
	pushDebounceMs: 300,
	/** Refusal toast lifetime. */
	toastMs: 6000,
} as const;

/** W1: ONE warning-threshold system — the ring's 50/25 bands. The HUD chip,
 *  the tower ring, and any future gauge read these; the old HUD-only 35 is
 *  gone. Values are integrity fractions in %. */
export const WARNING = {
	warn: 50,
	danger: 25,
} as const;

/** Renderer constants the field draws with (W1: out of field.ts). */
export const FX = {
	/** Kill burst: expanding ring + cross flash radii, world units. */
	burst: { inner: 6, outer: 30, cross: 7 },
	/** Spawn pulse at the rim: radii in world units. */
	spawnPulse: { inner: 12, outer: 26, alpha: 0.5 },
	/** Projectile trail: how many ticks of travel it traces, at what alpha. */
	trail: { ticks: 2, alpha: 0.6, widthPx: 2 },
	/** Beam tracer fade: floor on the fade window, ms. */
	beam: { fadeMinMs: 150, alpha: 0.9 },
	/** W16: glyphs never render smaller than this many screen pixels. */
	minGlyphPx: 6,
	/** W11: the target dash reads at 1× — alpha and stroke, screen px floor. */
	target: { alpha: 0.85, widthPx: 2, dash: [5, 6] },
	/** W18/none: guide ring for click-to-place (screen-constant stroke). */
	placeGuide: { alpha: 0.7, widthPx: 2, dash: [10, 8] },
} as const;

/** Easing curves for the decays above: 0→1 elapsed ratio, 1→0 value. */
export const CURVES = {
	/** Fast out, soft tail — bursts and pulses. */
	out: (t: number): number => 1 - (1 - t) * (1 - t),
	/** Linear — tracers and beams. */
	linear: (t: number): number => 1 - t,
} as const;

/** Mix two `#rrggbb` colors — the damage lerp's formula (R3/F13): t=0 is
 *  `a`, t=1 is `b`, clamped. The body's neutral→danger shift is a gradient,
 *  not bands, so a wounded enemy reads its remaining HP continuously. */
export function mixHex(a: string, b: string, t: number): string {
	const k = Math.max(0, Math.min(1, t));
	const channel = (i: number): number =>
		Math.round(
			parseInt(a.slice(1 + i * 2, 3 + i * 2), 16) * (1 - k) +
				parseInt(b.slice(1 + i * 2, 3 + i * 2), 16) * k,
		);
	return `#${channel(0).toString(16).padStart(2, "0")}${channel(1).toString(16).padStart(2, "0")}${channel(2).toString(16).padStart(2, "0")}`;
}

/** Enemy glyph radii, in world units (row `r` is authoritative; these are fallbacks). */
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

/** Enemy archetype HP multipliers — mirror of world.rs `EnemyKind::hp_mult`
 *  (the client prices max HP from spawn wave × these, W7). */
export const HP_MULT: Record<string, number> = {
	chaser: 1.0,
	swarm: 0.5,
	tank: 3.0,
	shield: 8.0,
} as const;

/** Inject the tokens as CSS custom properties so DOM styling and canvas
 *  drawing share one source (W1: durations too). */
export function applyTokens(): void {
	const vars: Array<[string, string | number]> = [
		["--bg", PALETTE.bg],
		["--panel", PALETTE.panel],
		["--surface", PALETTE.surface],
		["--node-bg", PALETTE.nodeBg],
		["--flow-header", PALETTE.flowHeader],
		["--value-header", PALETTE.valueHeader],
		["--wire-exec", PALETTE.wireExec],
		["--border", PALETTE.ring],
		["--fg", PALETTE.fg],
		["--muted", PALETTE.muted],
		["--accent", PALETTE.accent],
		["--accent-dim", PALETTE.accentDim],
		["--error", PALETTE.danger],
		["--ok", PALETTE.ok],
		["--warn", PALETTE.warn],
		["--font-flap", '"Saira Condensed", "Arial Narrow", sans-serif'],
		["--font-ui", '"Saira", system-ui, sans-serif'],
		["--font-mono", '"Spline Sans Mono", ui-monospace, monospace'],
		["--dur-flip", `${MOTION.flipMs}ms`],
		["--dur-flip-stagger", `${MOTION.flipStaggerMs}ms`],
		["--dur-resume-fade", `${MOTION.resumeFadeMs}ms`],
		["--dur-refusal-fade", `${MOTION.refusalFadeMs}ms`],
		["--dur-banner-fade", `${MOTION.bannerFadeMs}ms`],
		["--dur-loss-flash", `${MOTION.lossFlashMs}ms`],
		["--dur-intro-fade", `${MOTION.introFadeMs}ms`],
	];
	const style = document.createElement("style");
	style.textContent = `:root { ${vars.map(([k, v]) => `${k}: ${v};`).join(" ")} }`;
	document.head.append(style);
}
