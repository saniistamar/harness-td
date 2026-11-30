// The sound kit and the cue catalog. Pure DSP: no browser types, no game
// types, no globals — a sound is a function from a sample rate to a mono
// buffer, so the same code renders the WAV preview offline
// (scripts/render-sounds.mjs) and the live AudioBuffer in the page, sample
// for sample.
//
// The kit stays small on purpose: the game's sounds are short, low and
// repetitive, so an oscillator, a noise bed, an envelope and two filters
// cover every one of them. Nothing here runs per frame — the page renders
// a cue once and caches the buffer.

// ---- the kit ----

/** The shapes the oscillators take. */
export type Shape = "sine" | "square" | "saw" | "triangle";

/** A length in milliseconds, as samples at `sampleRate`. */
export const ms = (milliseconds: number, sampleRate: number): number =>
	Math.max(1, Math.round((milliseconds / 1000) * sampleRate));

/** A deterministic noise bed (mulberry32): the same seed renders the same
 *  grain every time, so a preview and the live buffer match. */
export const noiseBed = (seed: number): (() => number) => {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

/** White noise, `count` samples long. */
export const white = (count: number, seed: number): Float32Array => {
	const bed = noiseBed(seed);
	const out = new Float32Array(count);
	for (let i = 0; i < count; i += 1) out[i] = bed() * 2 - 1;
	return out;
};

const shapeAt = (shape: Shape, phase: number): number => {
	const cycle = phase - Math.floor(phase);
	switch (shape) {
		case "sine":
			return Math.sin(cycle * 2 * Math.PI);
		case "square":
			return cycle < 0.5 ? 1 : -1;
		case "saw":
			return cycle * 2 - 1;
		case "triangle":
			return cycle < 0.5 ? cycle * 4 - 1 : 3 - cycle * 4;
		default:
			throw new Error(`unknown shape ${shape}`);
	}
};

/** One oscillator: `shape` at `from` Hz, gliding to `to` Hz across the
 *  buffer's length. The glide is exponential, so a pitch drop reads as one
 *  gesture rather than a slide. */
export const sweep = (
	shape: Shape,
	from: number,
	to: number,
	count: number,
	sampleRate: number,
): Float32Array => {
	const out = new Float32Array(count);
	const glide = Math.log(to / from);
	let phase = 0;
	for (let i = 0; i < count; i += 1) {
		const hz = from * Math.exp((glide * i) / count);
		phase += hz / sampleRate;
		out[i] = shapeAt(shape, phase);
	}
	return out;
};

/** The envelope: a linear attack over `attackMs`, then an exponential fall
 *  with the time constant `tauMs`. */
export const envelope = (
	count: number,
	sampleRate: number,
	attackMs: number,
	tauMs: number,
): Float32Array => {
	const out = new Float32Array(count);
	const attack = Math.max(1, Math.round((attackMs / 1000) * sampleRate));
	for (let i = 0; i < count; i += 1) {
		const rise = i < attack ? i / attack : 1;
		out[i] = rise * Math.exp((-1000 * i) / (sampleRate * tauMs));
	}
	return out;
};

/** A one-pole lowpass with a per-sample cutoff — a swept cutoff is what
 *  turns a noise burst into a whoosh. */
export const lowpass = (
	samples: Float32Array,
	cutoffAt: (index: number) => number,
	sampleRate: number,
): Float32Array => {
	const out = new Float32Array(samples.length);
	let y = 0;
	for (let i = 0; i < samples.length; i += 1) {
		const cutoff = Math.min(Math.max(cutoffAt(i), 20), sampleRate * 0.45);
		const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
		y += a * ((samples[i] ?? 0) - y);
		out[i] = y;
	}
	return out;
};

/** A bandpass (a state-variable filter): the narrow band the UI click
 *  lives in. */
export const bandpass = (
	samples: Float32Array,
	centreAt: (index: number) => number,
	sampleRate: number,
): Float32Array => {
	const out = new Float32Array(samples.length);
	let low = 0;
	let band = 0;
	for (let i = 0; i < samples.length; i += 1) {
		const centre = Math.min(Math.max(centreAt(i), 20), sampleRate * 0.45);
		const f = 2 * Math.sin((Math.PI * centre) / sampleRate);
		const high = (samples[i] ?? 0) - low - 0.9 * band;
		band += f * high;
		low += f * band;
		out[i] = band;
	}
	return out;
};

/** A layer of the mix: the samples, their envelope, and the layer's gain. */
export interface Layer {
	readonly samples: Float32Array;
	readonly env: Float32Array;
	readonly gain: number;
}

/** The sum of the layers, each scaled by its own envelope. */
export const mix = (
	base: Float32Array,
	layers: ReadonlyArray<Layer>,
): Float32Array => {
	let length = base.length;
	for (const layer of layers) {
		length = Math.max(length, layer.samples.length);
	}
	const out = new Float32Array(length);
	for (let i = 0; i < base.length; i += 1) out[i] = base[i] ?? 0;
	for (const layer of layers) {
		for (let i = 0; i < layer.samples.length; i += 1) {
			out[i] =
				(out[i] ?? 0) +
				(layer.samples[i] ?? 0) * (layer.env[i] ?? 0) * layer.gain;
		}
	}
	return out;
};

/** A soft clip: the summed layers never bite, and the edges stay round. */
export const softClip = (samples: Float32Array, drive = 1.4): Float32Array => {
	const out = new Float32Array(samples.length);
	const norm = Math.tanh(drive);
	for (let i = 0; i < samples.length; i += 1) {
		out[i] = Math.tanh((samples[i] ?? 0) * drive) / norm;
	}
	return out;
};

// ---- the recipes ----

const CLICK_MS = 42;
const DESTROY_MS = 170;
const SWARM_MS = 120;
const TANK_MS = 250;
const SHIELD_MS = 340;
const LEAK_MS = 520;

/** The UI click: a short band of noise with a low blip under it. Quiet by
 *  design — it answers a press, it does not announce itself. */
const clickSound = (sampleRate: number): Float32Array => {
	const count = ms(CLICK_MS, sampleRate);
	return softClip(
		mix(new Float32Array(count), [
			{
				samples: bandpass(white(count, 0x51ed), () => 2400, sampleRate),
				env: envelope(count, sampleRate, 0.6, 8),
				gain: 0.42,
			},
			{
				samples: sweep("sine", 1500, 820, count, sampleRate),
				env: envelope(count, sampleRate, 0.4, 10),
				gain: 0.16,
			},
		]),
	);
};

/** The destroy: a crunch of filtered noise over a short thump. `pitch`
 *  moves the whole sound — the swarm pops high, the tank thuds low. */
const destroySound = (
	sampleRate: number,
	pitch: number,
	decayMs: number,
	seed: number,
): Float32Array => {
	const count = ms(decayMs, sampleRate);
	const closing = (i: number): number =>
		2600 * pitch * (1 - (0.75 * i) / count);
	return softClip(
		mix(new Float32Array(count), [
			{
				samples: lowpass(white(count, seed), closing, sampleRate),
				env: envelope(count, sampleRate, 0.8, decayMs * 0.28),
				gain: 0.22,
			},
			{
				samples: sweep("sine", 420 * pitch, 120 * pitch, count, sampleRate),
				env: envelope(count, sampleRate, 1, decayMs * 0.22),
				gain: 0.16,
			},
		]),
	);
};

/** The shield's death: a struck ring — two detuned partials over a short
 *  crack. The archetype reads as metal, not as a body. */
const ringSound = (sampleRate: number): Float32Array => {
	const count = ms(SHIELD_MS, sampleRate);
	const crackCount = ms(18, sampleRate);
	return softClip(
		mix(new Float32Array(count), [
			{
				samples: sweep("sine", 1180, 1120, count, sampleRate),
				env: envelope(count, sampleRate, 1.5, 95),
				gain: 0.12,
			},
			{
				samples: sweep("sine", 1770, 1690, count, sampleRate),
				env: envelope(count, sampleRate, 1.5, 85),
				gain: 0.08,
			},
			{
				samples: bandpass(white(crackCount, 0x3c9f), () => 4200, sampleRate),
				env: envelope(crackCount, sampleRate, 0.2, 3.2),
				gain: 0.1,
			},
		]),
	);
};

/** The leak: the core took a hit — a low body under a falling tone, the
 *  one sound the whole table must hear. */
const leakSound = (sampleRate: number): Float32Array => {
	const count = ms(LEAK_MS, sampleRate);
	const impactCount = ms(130, sampleRate);
	return softClip(
		mix(new Float32Array(count), [
			{
				samples: sweep("sine", 96, 58, count, sampleRate),
				env: envelope(count, sampleRate, 2, 170),
				gain: 0.4,
			},
			{
				samples: sweep("triangle", 320, 150, count, sampleRate),
				env: envelope(count, sampleRate, 8, 120),
				gain: 0.12,
			},
			{
				samples: lowpass(white(impactCount, 0x6ab1), () => 420, sampleRate),
				env: envelope(impactCount, sampleRate, 1, 40),
				gain: 0.2,
			},
		]),
	);
};

/** A tower's shot: a short ticked transient, the cosmetic pack's own
 *  timbre. Quiet and dry — a defense fires often, so the cue is a texture,
 *  never an announcement. */
const fireSound = (
	sampleRate: number,
	pitch: number,
	decayMs: number,
	seed: number,
): Float32Array => {
	const count = ms(decayMs, sampleRate);
	const tick = ms(10, sampleRate);
	return softClip(
		mix(new Float32Array(count), [
			{
				samples: bandpass(white(tick, seed), () => 1800 * pitch, sampleRate),
				env: envelope(tick, sampleRate, 0.2, 2.4),
				gain: 0.16,
			},
			{
				samples: sweep("triangle", 620 * pitch, 340 * pitch, count, sampleRate),
				env: envelope(count, sampleRate, 0.4, decayMs * 0.28),
				gain: 0.07,
			},
		]),
	);
};

// ---- the catalog ----

/** The game's cues. Every name is a sound the page can play. */
export type Cue =
	| "ui.click"
	| "enemy.destroyed"
	| "enemy.destroyed.swarm"
	| "enemy.destroyed.tank"
	| "enemy.destroyed.shield"
	| "tower.fire.bright"
	| "tower.fire.heavy"
	| "core.leak";

/** One cue: how long it runs, how long it waits between two plays, and
 *  the buffer it renders. */
export interface Sound {
	readonly durationMs: number;
	/** The shortest gap between two plays of this cue, in milliseconds —
	 *  a wave of kills never turns into a buzz. */
	readonly minGapMs: number;
	readonly render: (sampleRate: number) => Float32Array;
}

/** The catalog: the cue's own recipe, its length, and the gap it keeps
 *  between two plays. */
export const CUES: Readonly<Record<Cue, Sound>> = {
	"ui.click": {
		durationMs: CLICK_MS,
		minGapMs: 40,
		render: clickSound,
	},
	"enemy.destroyed": {
		durationMs: DESTROY_MS,
		minGapMs: 45,
		render: (rate) => destroySound(rate, 1, DESTROY_MS, 0x9e37),
	},
	"enemy.destroyed.swarm": {
		durationMs: SWARM_MS,
		minGapMs: 40,
		render: (rate) => destroySound(rate, 1.35, SWARM_MS, 0x1f83),
	},
	"enemy.destroyed.tank": {
		durationMs: TANK_MS,
		minGapMs: 60,
		render: (rate) => destroySound(rate, 0.68, TANK_MS, 0x77c1),
	},
	"enemy.destroyed.shield": {
		durationMs: SHIELD_MS,
		minGapMs: 70,
		render: ringSound,
	},
	"tower.fire.bright": {
		durationMs: 70,
		minGapMs: 90,
		render: (rate) => fireSound(rate, 1.5, 70, 0x2f19),
	},
	"tower.fire.heavy": {
		durationMs: 120,
		minGapMs: 120,
		render: (rate) => fireSound(rate, 0.7, 120, 0x6d2b),
	},
	"core.leak": {
		durationMs: LEAK_MS,
		minGapMs: 260,
		render: leakSound,
	},
};

/** The destroy cue for an archetype: the swarm pops, the tank thuds, the
 *  shield rings. An unknown body reads the default crunch. */
export const destroyCue = (enemyKind: string): Cue => {
	switch (enemyKind) {
		case "swarm":
			return "enemy.destroyed.swarm";
		case "tank":
			return "enemy.destroyed.tank";
		case "shield":
			return "enemy.destroyed.shield";
		default:
			return "enemy.destroyed";
	}
};
