// The composer's contracts (008 P8.1, P8.5): the kill/leak/neutral
// synthesis reads positions and timing only (R10), the resume gate
// discards anything older than the catch-up token, and the occupancy heat
// decays what a stall may not.

import { Identity } from "spacetimedb";
import { describe, expect, test } from "vitest";
import { enemyRecord, hitboxRadius, hullEdges } from "../../game/enemies";
import type { Frame, FrameGlyph } from "../../game/projections/frame";
import { towerKey } from "../../game/schema";
import type { Tower } from "../../module_bindings/types";
import { FX as Tokens } from "../../tokens";
import { createFx, type Fx } from "./fx";

const IDENTITY = Identity.zero();

/** The authored hull's enclosing radius — the kill spray's scale read. */
const chaserRecord = enemyRecord("chaser");
const chaserRadius = hitboxRadius(chaserRecord.hitbox);
const chaserHitbox = chaserRecord.hitbox;

/** A frame glyph off the shape the row carries (019 P6.6: enemies read the
 *  authored record; projectiles read the token dots). */
const enemyGlyph = (shape: string): FrameGlyph => {
	if (shape === "bolt") {
		return {
			shape,
			glyph: "",
			hitbox: "",
			radius: 3.5,
			heading: 0,
			hp: 0,
			maxHp: 0,
			elite: false,
			boss: null,
		};
	}
	const record = enemyRecord(shape);
	return {
		shape,
		glyph: record.glyph,
		hitbox: record.hitbox,
		radius: hitboxRadius(record.hitbox),
		heading: 0,
		hp: 100,
		maxHp: 100,
		elite: false,
		boss: null,
	};
};

const towerAt = (id: number, x: number, y: number): Tower => ({
	id,
	identity: IDENTITY,
	owner: 1,
	placedCost: 10,
	kills: 0,
	damage: 0,
	x,
	y,
	heading: 0,
	targetMode: "nearest",
	programJson: '{"version":1}',
	pendingJson: "",
	frameNode: "",
	frameKey: "",
	frameTicks: 0,
	frameDeg: 0,
	frameT: 0,
	frameCond: false,
	frameWeapon: "",
	frameMode: "",
	frameTx: 0,
	frameTy: 0,
	frameDigest: "",
	frameOccupied: 0,
	decision: 0,
	restarting: false,
	latch: "",
	currentNode: "",
});

const emptyFrame = (): Frame => ({ entities: [], beams: [], targetLines: [] });

const goneEvent = (overrides: {
	x: number;
	y: number;
	healthDelta?: number;
	at?: number;
	enemyKind?: string;
}) => ({
	seq: 1,
	kind: "gone",
	id: "9",
	enemyKind: overrides.enemyKind ?? "chaser",
	x: overrides.x,
	y: overrides.y,
	tick: 100,
	at: overrides.at ?? 1000,
	healthDelta: overrides.healthDelta ?? 0,
});

describe("the classification (R10: positions and timing only)", () => {
	test("the core-hit beat fires on the falling delta alone (retune 8)", () => {
		const fx = createFx(
			() => [],
			() => false,
		);
		// A far-out gone in a falling burst: no rim contact, so no danger
		// flash or leak sparks — but the stage answer (dim, pulse, kick)
		// still fires on the delta alone.
		fx.ingestEvents(
			[goneEvent({ x: -420, y: 260, healthDelta: -5 })],
			emptyFrame(),
			new Map(),
			1000,
		);
		expect(fx.marks.leak(1000)).not.toBeNull();
		expect(fx.marks.kickAlpha(1050)).toBeGreaterThan(0);
		expect(fx.lights.live()).toBe(0);
	});

	test("a gone within contact distance while health fell is a leak", () => {
		const fx = createFx(
			() => [],
			() => false,
		);
		fx.ingestEvents(
			[goneEvent({ x: 60, y: 0, healthDelta: -5 })],
			emptyFrame(),
			new Map(),
			1000,
		);
		// No kill mark — a danger flash at the rim contact.
		expect(fx.marks.bursts()).toHaveLength(0);
		expect(fx.marks.leak(1000)).not.toBeNull();
		// The danger light and the leak sparks went out.
		expect(fx.lights.live()).toBe(1);
		expect(fx.particles.alive()).toBe(Tokens.particles.leakSpark.count);
	});

	test("a gone with converging evidence far out is a kill", () => {
		const fx = createFx(
			() => [],
			() => false,
		);
		// A bolt converging from the core side, inside the converge token.
		const frame = emptyFrame();
		frame.entities.push({
			key: "projectiles:1",
			kind: "projectile",
			x: 300,
			y: 0,
			glyph: enemyGlyph("bolt"),
		});
		const velocities = new Map([["1", { vx: 1, vy: 0 }]]);
		fx.ingestEvents([goneEvent({ x: 340, y: 0 })], frame, velocities, 1000);
		const burst = fx.marks.bursts()[0];
		expect(burst?.neutral).toBe(false);
		// Death tells you the archetype twice: the spray scales with the
		// authored hull's radius and the shatter carries its edge count —
		// the data the gone event's kind names.
		expect(fx.lights.live()).toBe(1); // the kill flash
		expect(fx.particles.alive()).toBe(
			Tokens.particles.spray.base +
				Math.round(chaserRadius * Tokens.particles.spray.perR) +
				hullEdges(chaserHitbox),
		);
	});

	test("a gone with neither proximity nor a converging projectile draws the neutral mark", () => {
		const fx = createFx(
			() => [],
			() => false,
		);
		fx.ingestEvents(
			[goneEvent({ x: -420, y: 260 })],
			emptyFrame(),
			new Map(),
			1000,
		);
		expect(fx.marks.bursts()[0]?.neutral).toBe(true);
		// An honest question mark: no light, no spray.
		expect(fx.lights.live()).toBe(0);
		expect(fx.particles.alive()).toBe(0);
	});

	test("the resume gate discards events older than the catch-up token", () => {
		const fx = createFx(
			() => [],
			() => false,
		);
		fx.ingestEvents(
			[goneEvent({ x: 340, y: 0, at: 1000 - Tokens.resume.catchUpMs - 50 })],
			emptyFrame(),
			new Map(),
			1000,
		);
		expect(fx.marks.bursts()).toHaveLength(0);
		// One tick inside the token still lands.
		fx.ingestEvents(
			[
				goneEvent({
					x: 340,
					y: 0,
					at: 1000 - Tokens.resume.catchUpMs + 10,
				}),
			],
			emptyFrame(),
			new Map(),
			1000,
		);
		expect(fx.marks.bursts()).toHaveLength(1);
	});
});

describe("the occupancy heat (D7 cadence)", () => {
	test("a beam attributes by start-point geometry and folds at the sample", () => {
		const towers = [towerAt(2, 300, 0)];
		const fx = createFx(
			() => towers,
			() => false,
		);
		const frame = emptyFrame();
		frame.beams.push({
			key: "1",
			x1: 310,
			y1: 0,
			x2: 500,
			y2: 80,
			ttl: 10,
		});
		fx.observeFrame(frame, 1000);
		expect(fx.occupancy().get(towerKey(2)) ?? 0).toBe(0);
		// The sample boundary folds the pending count in.
		fx.sampleOccupancy(
			1000 + Tokens.occupancy.sampleMs,
			Tokens.occupancy.sampleMs,
		);
		expect(fx.occupancy().get(towerKey(2)) ?? 0).toBeGreaterThan(0);
	});

	test("a far beam attributes to nobody", () => {
		const towers = [towerAt(2, 300, 0)];
		const fx = createFx(
			() => towers,
			() => false,
		);
		const frame = emptyFrame();
		frame.beams.push({ key: "1", x1: -700, y1: 0, x2: -600, y2: 0, ttl: 10 });
		fx.observeFrame(frame, 1000);
		fx.sampleOccupancy(
			1000 + Tokens.occupancy.sampleMs,
			Tokens.occupancy.sampleMs,
		);
		expect(fx.occupancy().size).toBe(0);
	});

	test("the frame delta clamp bounds what a stall decays", () => {
		const towers = [towerAt(2, 300, 0)];
		const fx = createFx(
			() => towers,
			() => false,
		);
		const frame = emptyFrame();
		frame.beams.push({ key: "1", x1: 300, y1: 0, x2: 500, y2: 80, ttl: 10 });
		fx.observeFrame(frame, 0);
		fx.sampleOccupancy(Tokens.occupancy.sampleMs, Tokens.occupancy.sampleMs);
		const hot = fx.occupancy().get(towerKey(2)) ?? 0;
		// A five-second hidden gap presents as one clamped delta: the heat
		// decays by the clamp, not by the gap.
		fx.sampleOccupancy(Tokens.occupancy.sampleMs + 5000, Tokens.resume.clampMs);
		const afterGap = fx.occupancy().get(towerKey(2)) ?? 0;
		const floor =
			hot *
			Tokens.occupancy.decay **
				(Tokens.resume.clampMs / Tokens.occupancy.sampleMs);
		expect(afterGap).toBeCloseTo(floor, 6);
		expect(afterGap).toBeGreaterThan(hot * Tokens.occupancy.decay ** 5);
	});
});

describe("the compact profile (008 P9)", () => {
	/** The compact miniature's composer: every pooled system dropped. */
	const compactFx = (towers: Tower[] = []): Fx =>
		createFx(
			() => towers,
			() => false,
			{ particles: false, lights: false, trails: false },
		);

	/** A projectile and an enemy inside the final-approach ring. */
	const movingFrame = (): Frame => {
		const frame = emptyFrame();
		frame.entities.push(
			{
				key: "projectiles:1",
				kind: "projectile",
				x: 300,
				y: 0,
				glyph: enemyGlyph("bolt"),
			},
			{
				key: "enemies:1",
				kind: "enemy",
				x: 200,
				y: 0,
				glyph: enemyGlyph("chaser"),
			},
		);
		return frame;
	};

	test("the dropped systems hold empty state and no-op", () => {
		const fx = compactFx();
		fx.particles.emit({
			kind: "rim",
			x: 0,
			y: 0,
			angle: 0,
			count: 8,
			now: 1000,
		});
		expect(fx.particles.alive()).toBe(0);
		fx.particles.step(3000);
		expect(fx.particles.alive()).toBe(0);
		fx.lights.add({
			key: "kill",
			x: 0,
			y: 0,
			radius: 10,
			alpha: 1,
			born: 1000,
			ttl: 100,
		});
		expect(fx.lights.live()).toBe(0);
		fx.lights.step(3000);
		expect(fx.lights.live()).toBe(0);
		// No trail histories collect — the ribbon and approach-trail maps
		// stay empty across frames.
		fx.observeFrame(movingFrame(), 1000);
		fx.observeFrame(movingFrame(), 1016);
		expect(fx.ribbons().size).toBe(0);
		expect(fx.trails().size).toBe(0);
		// The event ingest runs its classification; the dropped systems
		// never fill and the kept marks still land.
		fx.ingestEvents(
			[goneEvent({ x: -420, y: 260, healthDelta: -5 })],
			emptyFrame(),
			new Map(),
			1000,
		);
		expect(fx.marks.bursts()).toHaveLength(1);
		expect(fx.marks.leak(1000)).not.toBeNull();
		expect(fx.particles.alive()).toBe(0);
		expect(fx.lights.live()).toBe(0);
		fx.step(3000);
		expect(fx.particles.alive()).toBe(0);
		expect(fx.lights.live()).toBe(0);
	});

	test("occupancy heat and beamSeen stay active in compact", () => {
		const towers = [towerAt(2, 300, 0)];
		const fx = compactFx(towers);
		const frame = emptyFrame();
		frame.beams.push({
			key: "7",
			x1: 300,
			y1: 0,
			x2: 500,
			y2: 80,
			ttl: 10,
		});
		fx.observeFrame(frame, 1000);
		// beamSeen: the tracer fade and the occupancy attribution read it.
		expect(fx.beamSeen().get("7")).toBe(1000);
		fx.sampleOccupancy(
			1000 + Tokens.occupancy.sampleMs,
			Tokens.occupancy.sampleMs,
		);
		expect(fx.occupancy().get(towerKey(2)) ?? 0).toBeGreaterThan(0);
	});

	test("the stage profile still collects what compact drops", () => {
		const fx = createFx(
			() => [],
			() => false,
		);
		const frame = movingFrame();
		frame.beams.push({
			key: "7",
			x1: 300,
			y1: 0,
			x2: 500,
			y2: 80,
			ttl: 10,
		});
		fx.observeFrame(frame, 1000);
		fx.observeFrame(frame, 1016);
		expect(fx.ribbons().size).toBe(1);
		expect(fx.trails().size).toBe(1);
		expect(fx.beamSeen().get("7")).toBe(1000);
	});
});
