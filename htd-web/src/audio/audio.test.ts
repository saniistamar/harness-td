// The audio layer's pins: the kit renders a sound that is audible and
// never clips, the catalog maps the game's own words onto cues, the
// ingest reads the field the way the stage reads it, and the player keeps
// its gaps, its gains, its voice count and its mute.

import { describe, expect, test, vi } from "vitest";
import { frameMs } from "../game/db/clock";
import type { EventRow } from "../game/schema";
import { createAudioIngest } from "./ingest";
import { createPlayer } from "./player";
import { CUES, destroyCue } from "./synth";

const peakOf = (samples: Float32Array): number => {
	let peak = 0;
	for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
	return peak;
};

const rmsOf = (samples: Float32Array): number => {
	let sum = 0;
	for (const sample of samples) sum += sample * sample;
	return Math.sqrt(sum / samples.length);
};

const gone = (over: Partial<EventRow> = {}): EventRow => ({
	seq: 1,
	kind: "gone",
	id: "1",
	enemyKind: "chaser",
	x: 300,
	y: 0,
	tick: 1,
	at: 0,
	healthDelta: 0,
	...over,
});

describe("the cue catalog", () => {
	test("every cue renders a sound that is audible and never clips", () => {
		for (const [cue, sound] of Object.entries(CUES)) {
			const samples = sound.render(44100);
			expect(samples.length, `${cue} renders`).toBeGreaterThan(0);
			expect(
				(samples.length / 44100) * 1000,
				`${cue} runs for its own length`,
			).toBeCloseTo(sound.durationMs, -1);
			expect(peakOf(samples), `${cue} never clips`).toBeLessThanOrEqual(1);
			expect(peakOf(samples), `${cue} is audible`).toBeGreaterThan(0.05);
			expect(rmsOf(samples), `${cue} carries body`).toBeGreaterThan(0.005);
		}
	});

	test("the same cue renders the same samples twice", () => {
		for (const [cue, sound] of Object.entries(CUES)) {
			const first = sound.render(48000);
			const second = sound.render(48000);
			expect(Array.from(second), `${cue} repeats`).toEqual(Array.from(first));
		}
	});

	test("the archetype picks the destroy cue", () => {
		expect(destroyCue("swarm")).toBe("enemy.destroyed.swarm");
		expect(destroyCue("tank")).toBe("enemy.destroyed.tank");
		expect(destroyCue("shield")).toBe("enemy.destroyed.shield");
		expect(destroyCue("chaser")).toBe("enemy.destroyed");
		expect(destroyCue("")).toBe("enemy.destroyed");
	});

	test("the catalog carries no shot: the page speaks for events only", () => {
		for (const cue of Object.keys(CUES)) {
			expect(cue.startsWith("weapon."), `${cue} is a shot`).toBe(false);
		}
	});
});

describe("the audio policy", () => {
	test("a body gone away from the core is a kill", () => {
		const ingest = createAudioIngest();
		const requests = ingest.ingest(
			[gone({ enemyKind: "tank", x: 300, y: 0 })],
			frameMs(0),
		);
		expect(requests.map((request) => request.cue)).toEqual([
			"enemy.destroyed.tank",
		]);
	});

	test("a body gone at the core is the leak, not a kill", () => {
		const ingest = createAudioIngest();
		const requests = ingest.ingest(
			[gone({ x: 0, y: 0, healthDelta: -5 })],
			frameMs(0),
		);
		expect(requests.map((request) => request.cue)).toEqual(["core.leak"]);
	});

	test("a health drop is the leak's beat", () => {
		const ingest = createAudioIngest();
		const requests = ingest.ingest(
			[gone({ kind: "spawned", x: 500, healthDelta: -3 })],
			frameMs(0),
		);
		expect(requests.map((request) => request.cue)).toEqual(["core.leak"]);
	});

	test("a spawn says nothing", () => {
		const ingest = createAudioIngest();
		expect(
			ingest.ingest([gone({ kind: "spawned", x: 500 })], frameMs(0)),
		).toEqual([]);
	});

	test("an event the picture dropped stays silent", () => {
		const ingest = createAudioIngest();
		// The stage's catch-up token: an event older than it was never
		// drawn, so it is never heard either.
		const stale = gone({ at: 0 });
		expect(ingest.ingest([stale], frameMs(10_000))).toEqual([]);
		expect(ingest.ingest([stale], frameMs(100)).length).toBeGreaterThan(0);
	});

	test("the sound sits where the body sat: quieter at the rim, wide of centre", () => {
		const ingest = createAudioIngest();
		const near = ingest.ingest([gone({ x: 20, y: 0 })], frameMs(0))[0];
		const far = ingest.ingest([gone({ x: 700, y: 0 })], frameMs(0))[0];
		expect(near).toBeDefined();
		expect(far).toBeDefined();
		expect(near?.gain ?? 0).toBeGreaterThan(far?.gain ?? 1);
		expect(near?.pan ?? 0).toBeGreaterThan(0);
	});
});

class FakeAudioContext {
	static instances: FakeAudioContext[] = [];

	readonly sampleRate = 48000;
	state: AudioContextState = "running";
	created = 0;
	started = 0;
	readonly gains: Array<{ gain: { value: number } }> = [];
	readonly pans: Array<{ pan: { value: number } }> = [];

	constructor() {
		FakeAudioContext.instances.push(this);
	}

	createGain(): GainNode {
		const node = { gain: { value: 1 }, connect: () => undefined };
		this.gains.push(node);
		return node as unknown as GainNode;
	}

	createBuffer(
		_channels: number,
		length: number,
		sampleRate: number,
	): AudioBuffer {
		this.created += 1;
		return {
			length,
			sampleRate,
			getChannelData: () => new Float32Array(length),
		} as unknown as AudioBuffer;
	}

	createBufferSource(): AudioBufferSourceNode {
		return {
			buffer: null,
			playbackRate: { value: 1 },
			connect: () => undefined,
			start: () => {
				this.started += 1;
			},
			stop: () => undefined,
			onended: null,
		} as unknown as AudioBufferSourceNode;
	}

	createStereoPanner(): StereoPannerNode {
		const node = { pan: { value: 0 }, connect: () => undefined };
		this.pans.push(node);
		return node as unknown as StereoPannerNode;
	}

	resume(): Promise<void> {
		this.state = "running";
		return Promise.resolve();
	}

	close(): Promise<void> {
		this.state = "closed";
		return Promise.resolve();
	}
}

describe("the player", () => {
	test("the cue's own gap holds the repeats back and the buffer is rendered once", () => {
		FakeAudioContext.instances.length = 0;
		vi.stubGlobal("AudioContext", FakeAudioContext);
		try {
			const player = createPlayer();
			player.setMuted(false);
			player.play("ui.click");
			player.play("ui.click");
			player.play("core.leak");
			const context = FakeAudioContext.instances[0];
			expect(context?.started).toBe(2);
			expect(context?.created).toBe(2);
			player.play("core.leak");
			expect(context?.created).toBe(2);
			expect(player.voices()).toBe(2);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test("the request's own gain and pan reach the graph", () => {
		FakeAudioContext.instances.length = 0;
		vi.stubGlobal("AudioContext", FakeAudioContext);
		try {
			const player = createPlayer();
			player.setMuted(false);
			player.play("core.leak", { gain: 0.5, pan: 0.25 });
			const context = FakeAudioContext.instances[0];
			expect(context?.gains.at(-1)?.gain.value).toBe(0.5);
			expect(context?.pans.at(-1)?.pan.value).toBe(0.25);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test("the page starts muted: a muted player is silent and holds no context", () => {
		FakeAudioContext.instances.length = 0;
		vi.stubGlobal("AudioContext", FakeAudioContext);
		try {
			const player = createPlayer();
			expect(player.muted()).toBe(true);
			player.play("ui.click");
			expect(FakeAudioContext.instances).toHaveLength(0);
			expect(player.voices()).toBe(0);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test("opening the voice makes the context and the sound", () => {
		FakeAudioContext.instances.length = 0;
		vi.stubGlobal("AudioContext", FakeAudioContext);
		try {
			const player = createPlayer();
			player.setMuted(false);
			expect(player.muted()).toBe(false);
			player.play("ui.click");
			const context = FakeAudioContext.instances[0];
			expect(context?.started).toBe(1);
			// Closing it again falls silent without dropping the page.
			player.setMuted(true);
			player.play("ui.click");
			expect(context?.started).toBe(1);
			expect(player.muted()).toBe(true);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test("the voice cap holds: a busy board never stacks the bus", () => {
		FakeAudioContext.instances.length = 0;
		vi.stubGlobal("AudioContext", FakeAudioContext);
		// The clock moves on, so the cue's own gap never blocks a play.
		let clock = 0;
		const now = vi.spyOn(performance, "now").mockImplementation(() => clock);
		try {
			const player = createPlayer();
			player.setMuted(false);
			for (let i = 0; i < 30; i += 1) {
				clock += 1000;
				player.play("ui.click");
			}
			const context = FakeAudioContext.instances[0];
			// The fake never ends a voice, so the cap is what stops it.
			expect(context?.started).toBe(24);
			expect(player.voices()).toBe(24);
		} finally {
			now.mockRestore();
			vi.unstubAllGlobals();
		}
	});
});
