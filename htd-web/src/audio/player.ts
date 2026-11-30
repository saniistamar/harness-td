// The page's audio player: the WebAudio half of the sound kit. The page
// holds one context, one master gain, and one cached buffer per cue; a
// play is a source node, a gain, a panner and a stop.
//
// The browser's own rules shape the design: a context starts suspended
// until a gesture, so `unlock` rides the first press; a page that never
// gets one stays silent and costs nothing.

import { CUES, type Cue } from "./synth";

export interface PlayOptions {
	/** The request's own gain — the cue's own gain and the distance scale
	 *  it further. */
	readonly gain?: number;
	/** The playback rate: a pitch shift, the length to match. */
	readonly rate?: number;
	/** The stereo position, -1 hard left to 1 hard right. */
	readonly pan?: number;
}

/** The page's voice: one context, one master gain, one cached buffer per
 *  cue. */
export interface AudioPlayer {
	/** Play a cue. The buffer is rendered once and cached. */
	readonly play: (cue: Cue, options?: PlayOptions) => void;
	/** Resume the context — a gesture handler calls it, and only there. */
	readonly unlock: () => void;
	/** Open or close the page's voice. The page starts open: the room
	 *  hears the game until someone mutes it. */
	readonly setMuted: (muted: boolean) => void;
	/** The page's voice, as the navbar reads it. */
	readonly muted: () => boolean;
	/** The voices alive right now — the tests read the cap through it. */
	readonly voices: () => number;
}

/** The voices alive at once. A wave of kills would otherwise stack forty
 *  sources on the same bus. */
const MAX_VOICES = 24;

/** The master gain: the cues carry their own levels; this only keeps the
 *  sum of a busy board inside the headroom. */
const MASTER_GAIN = 0.9;

export const createPlayer = (): AudioPlayer => {
	let context: AudioContext | null = null;
	let master: GainNode | null = null;
	// The page starts open. The browser still holds the context suspended
	// until the first gesture, so the first press is what actually starts
	// the sound.
	let muted = false;
	const buffers = new Map<Cue, AudioBuffer>();
	const live = new Set<AudioBufferSourceNode>();
	const lastPlayed = new Map<Cue, number>();

	const ensureContext = (): AudioContext | null => {
		if (context !== null) return context;
		if (typeof AudioContext === "undefined") return null;
		try {
			context = new AudioContext();
		} catch {
			// The browser refused the context; the page stays silent and
			// tries again on the next request.
			return null;
		}
		master = context.createGain();
		master.gain.value = muted ? 0 : MASTER_GAIN;
		master.connect(context.destination);
		return context;
	};

	/** The cue's buffer, rendered once and kept: the page never synthesizes
	 *  the same sound twice. */
	const bufferFor = (ctx: AudioContext, cue: Cue): AudioBuffer => {
		const cached = buffers.get(cue);
		if (cached !== undefined) return cached;
		const samples = CUES[cue].render(ctx.sampleRate);
		const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
		buffer.getChannelData(0).set(samples);
		buffers.set(cue, buffer);
		return buffer;
	};

	const play = (cue: Cue, options?: PlayOptions): void => {
		// A muted page is silent and holds no context; an open page pays
		// for the context only once it has something to play.
		if (muted) return;
		const ctx = ensureContext();
		if (ctx === null || master === null) return;
		if (ctx.state === "closed") return;
		// The cue's own gap: a burst of the same sound reads as one
		// gesture, not as a buzz.
		const now = performance.now();
		const last = lastPlayed.get(cue);
		if (last !== undefined && now - last < CUES[cue].minGapMs) return;
		// A suspended context holds the sound until a gesture unlocks it.
		// One waiting sound is enough — a queue would burst on the unlock.
		if (ctx.state !== "running" && live.size > 0) return;
		if (live.size >= MAX_VOICES) return;
		// The gap starts when the sound actually plays: a rejected request
		// never spends the cue's quiet.
		lastPlayed.set(cue, now);

		const source = ctx.createBufferSource();
		source.buffer = bufferFor(ctx, cue);
		if (options?.rate !== undefined) source.playbackRate.value = options.rate;
		const gain = ctx.createGain();
		gain.gain.value = options?.gain ?? 1;
		source.connect(gain);
		let tail: AudioNode = gain;
		if (options?.pan !== undefined && options.pan !== 0) {
			const panner = ctx.createStereoPanner();
			panner.pan.value = Math.max(-1, Math.min(1, options.pan));
			gain.connect(panner);
			tail = panner;
		}
		tail.connect(master);
		source.start();
		live.add(source);
		source.onended = (): void => {
			live.delete(source);
		};
	};

	const unlock = (): void => {
		if (muted) return;
		const ctx = ensureContext();
		if (ctx === null) return;
		if (ctx.state === "suspended") void ctx.resume();
	};

	/** The page's voice. The master gain carries it: one node opens the
	 *  sound, one closes it, and the running voices fall silent with it.
	 *  Opening the voice makes the context, and resumes it — the press
	 *  that opened it is the gesture the browser wants. */
	const setMuted = (value: boolean): void => {
		muted = value;
		if (muted) {
			if (master !== null) master.gain.value = 0;
			return;
		}
		const ctx = ensureContext();
		if (ctx === null) return;
		if (master !== null) master.gain.value = MASTER_GAIN;
		if (ctx.state === "suspended") void ctx.resume();
	};

	return {
		play,
		unlock,
		setMuted,
		muted: () => muted,
		voices: () => live.size,
	};
};
