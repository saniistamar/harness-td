// The frame projection (008 P5.4): rendered positions, glyphs, beams, and
// target lines. The target-selection assertions carry over from
// tests/world-store.test.ts — the mirror of world.rs `ModuleReader::select`
// — and the module's own selection vectors replay against the mirror.

import { describe, expect, test } from "vitest";
import snapshot from "../../rust_snapshot.json";
import { GLYPH } from "../../tokens";
import { frameMs } from "../db/clock";
import { createGameStore, readEnemies } from "../db/store";
import { ENEMIES, hitboxRadius } from "../enemies";
import { createHandlers } from "../handlers";
import {
	beam,
	enemy,
	flush,
	moduleRow,
	projectile,
	scriptedClock,
	worldRow,
} from "../testing/rows";
import { renderFrame, selectTarget } from "./frame";

function rig() {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	const h = createHandlers(db, clock);
	return { db, h, setNow: set };
}

/** The authored record for one archetype id (the data is the authority the
 *  test reads — a missing id is a red test, not a fallback). */
function authored(id: string): {
	glyph: string;
	hitbox: string;
	radius: number;
} {
	const record = ENEMIES.find((rec) => rec.id === id);
	if (record === undefined) throw new Error(`no authored record for ${id}`);
	return {
		glyph: record.glyph,
		hitbox: record.hitbox,
		radius: hitboxRadius(record.hitbox),
	};
}

async function field(r: ReturnType<typeof rig>): Promise<void> {
	r.h.markApplied();
	r.setNow(5000);
	r.h.world(worldRow(100));
	r.h.enemyUpserted(enemy(1, 100, 0, { kind: "chaser" }));
	r.h.enemyUpserted(enemy(2, 100, 0, { kind: "tank", hp: 1, r: 14 }));
	r.h.enemyUpserted(enemy(3, 210, 0, { kind: "shield", hp: 5, r: 16 }));
	r.h.enemyUpserted(enemy(4, 210, 0, { kind: "swarm", hp: 5 }));
	r.h.projectileUpserted(projectile(9, 150, 10));
	r.h.projectileUpserted(projectile(10, 160, 20, { kind: "shell" }));
	r.h.moduleUpserted(moduleRow(1, 200, 0, { heading: 1.25 }));
	r.h.beamInserted(beam(77, 0, 0, 30, 40));
	await flush();
}

describe("glyphs", () => {
	test("archetypes carry the authored hull, glyph, and row radius (018 P6.6)", async () => {
		const r = rig();
		await field(r);
		const frame = renderFrame(r.db, frameMs(5000));
		const byKey = new Map(frame.entities.map((e) => [e.key, e]));
		// The row's r is authoritative; the fixture rows carry their own.
		expect(byKey.get("enemies:1")?.glyph).toMatchObject({
			shape: "chaser",
			glyph: authored("chaser").glyph,
			hitbox: authored("chaser").hitbox,
			radius: 10,
			hp: 3,
			elite: false,
		});
		expect(byKey.get("enemies:2")?.glyph).toMatchObject({
			shape: "tank",
			glyph: authored("tank").glyph,
			hitbox: authored("tank").hitbox,
			radius: 14,
		});
		expect(byKey.get("enemies:3")?.glyph).toMatchObject({
			shape: "shield",
			glyph: authored("shield").glyph,
			hitbox: authored("shield").hitbox,
			radius: 16,
		});
		expect(byKey.get("enemies:4")?.glyph).toMatchObject({
			shape: "swarm",
			glyph: authored("swarm").glyph,
			hitbox: authored("swarm").hitbox,
		});
		expect(byKey.get("projectiles:9")?.glyph).toMatchObject({
			shape: "bolt",
			radius: GLYPH.bolt,
		});
		expect(byKey.get("projectiles:10")?.glyph).toMatchObject({
			shape: "shell",
			radius: GLYPH.shell,
		});
		expect(byKey.get("modules:1")?.glyph).toMatchObject({
			shape: "module",
			radius: GLYPH.moduleHalf,
			heading: 1.25,
		});
	});

	test("a zero-radius row falls back to its authored hull radius", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(5000);
		r.h.world(worldRow(100));
		// A synthetic row with r 0 (a store seeded without the sim's price):
		// the authored hull covers the draw, never a zero-scale silhouette.
		r.h.enemyUpserted(enemy(5, 0, 0, { kind: "tank", r: 0 }));
		await flush();
		const glyph = renderFrame(r.db, frameMs(5000)).entities.find(
			(e) => e.key === "enemies:5",
		)?.glyph;
		expect(glyph?.radius).toBe(authored("tank").radius);
		expect(glyph?.radius).toBeGreaterThan(0);
	});
});

describe("rendered positions", () => {
	test("entities render along their segments, not at row values", async () => {
		const r = rig();
		await field(r);
		// A stretch for enemy 1: 3 ticks of travel, applied at 5050.
		r.setNow(5050);
		r.h.world(worldRow(103));
		r.h.enemyUpserted(enemy(1, 160, 0));
		await flush();
		// Halfway along the segment (hold: appearance ended at 5000).
		const mid = 5050 + (3 * 50) / 2;
		const frame = renderFrame(r.db, frameMs(mid));
		const e1 = frame.entities.find((e) => e.key === "enemies:1");
		expect(e1?.x).toBeCloseTo(130, 6);
		expect(e1?.y).toBe(0);
	});
});

describe("beams", () => {
	test("beams pass through with their geometry and key", async () => {
		const r = rig();
		await field(r);
		const frame = renderFrame(r.db, frameMs(5000));
		expect(frame.beams).toEqual([
			{ key: "77", x1: 0, y1: 0, x2: 30, y2: 40, ttl: 5 },
		]);
	});
});

describe("target lines", () => {
	test("the selection mirror of ModuleReader::select", async () => {
		const r = rig();
		await field(r);
		const enemies = readEnemies(r.db);
		// nearest to the module (200,0): the pair at (210,0), lower id wins
		expect(selectTarget("nearest", enemies, 200, 0)?.id).toBe(3n);
		// strongest = highest hp: the same tie breaks on lower id
		expect(selectTarget("strongest", enemies, 200, 0)?.id).toBe(3n);
		// advanced = closest to the tower: (100,0), lower id wins
		expect(selectTarget("advanced", enemies, 200, 0)?.id).toBe(1n);
	});

	test("lines run between rendered positions", async () => {
		const r = rig();
		await field(r);
		const frame = renderFrame(r.db, frameMs(5000));
		// Module 1 (nearest) targets enemy 3; both render at row values here.
		expect(frame.targetLines).toHaveLength(1);
		const line = frame.targetLines[0]!;
		expect(line.moduleKey).toBe("modules:1");
		expect(line.from).toEqual({ x: 200, y: 0 });
		expect(line.to).toEqual({ x: 210, y: 0 });
	});
});

// The module's own selection vectors (snapshot.rs `selectVectors`): every
// tie-break rule of `ModuleReader::select` — strongest hp, advanced
// distance, nearest, and the lower-id tie each rule shares — replayed
// against the TS mirror. The Rust test emits them; drift is red here.
interface SelectVector {
	mode: string;
	module: { x: number; y: number };
	enemies: Array<{ id: number; x: number; y: number; hp: number }>;
	expectedId: number;
}

describe("the module's select vectors", () => {
	test("replay against the selection mirror", () => {
		const vectors = snapshot.selectVectors as SelectVector[];
		expect(vectors.length).toBeGreaterThanOrEqual(6);
		for (const vector of vectors) {
			const enemies = vector.enemies.map((e) =>
				enemy(e.id, e.x, e.y, { hp: e.hp }),
			);
			expect(
				selectTarget(vector.mode, enemies, vector.module.x, vector.module.y)
					?.id,
				`${vector.mode} from (${vector.module.x},${vector.module.y})`,
			).toBe(BigInt(vector.expectedId));
		}
	});
});
