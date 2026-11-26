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
	/** The near-mono base: deep blue-charcoal field. */
	bg: "#0b0f14",
	field: "#0d1219",
	ring: "#233244",
	ringFaint: "#161f2b",
	fg: "#d7dee6",
	muted: "#8a97a5",
	/** The one accent everything radiating carries. */
	accent: "#53b6f0",
	accentDim: "#2b5d80",
	danger: "#e5534b",
	ok: "#59c96b",
	warn: "#f0a353",
	tower: "#9fb2c6",
	/** The shield archetype's own steel — darker than the tower's light grey
	 *  it used to share (the one archetype that resists beams must not read
	 *  as a second tower at 1×). */
	shield: "#4e6478",
	/** Editor chrome surfaces. */
	panel: "#141b24",
	surface: "#1d2733",
	nodeBg: "#182130",
	/** Node headers: mono blue tones. */
	flowHeader: "#204b6e",
	valueHeader: "#31465c",
	/** Exec wires and pins carry the plain foreground. */
	wireExec: "#d7dee6",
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
 *  no world row for longer than the token is a stale plate). */
export const MOTION = {
	/** Server tick — the interpolation quantum (mirror of world.rs TICK_MS). */
	tickMs: RUST.tickMs,
	/** One 60fps frame: how much of a hold the segment after it recovers. */
	slewMs: 16,
	/** A world row older than this is a stale transport, not a quiet sim. */
	staleMs: 3000,
} as const;

/** Game database tokens (008 D5): the event ring is capped at write and
 *  kept for the wave — 256 events covers a wave's kill feed with headroom. */
export const EVENTS = {
	ringCap: 256,
} as const;

/** Shell beat tokens (008 P6.3): the transient HUD beats live in the model
 *  and their timers are commands; these are the spans those commands sleep
 *  for. The banner's span is the fade-in plus the full-opacity hold the
 *  old client timed separately (300 + 2300, the F14 split). The heartbeat
 *  re-evaluates the stale predicate when nothing arrives (D7's flag is a
 *  time predicate); the arrival arm outlives an applied batch with zero
 *  changed rows by one second. */
export const SHELL = {
	bannerMs: 2600,
	toastMs: 6000,
	lossFlashMs: 900,
	pushDebounceMs: 300,
	staleHeartbeatMs: 500,
	arrivalArmMs: 1000,
} as const;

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
