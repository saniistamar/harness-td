// The frame projection (008 P5.4): what the arena draws this frame.
// Rendered positions come from the motion view; glyphs carry the carried
// encoding (008 D8: archetype as vertex count, the heading nose tick,
// health as a value the renderer arcs); beams pass through; target lines
// run from module to selected enemy at RENDERED positions (008 D6). The
// selection itself is the mirror of world.rs `ModuleReader::select` — the
// rows decide, the lines merely draw.

import type { Enemy, Module } from "../../../module_bindings/types";
import { GLYPH } from "../../tokens";
import type { FrameMs } from "../db/clock";
import {
	type GameStore,
	readBeams,
	readEnemies,
	readEnemyMeta,
	readModules,
	readProjectiles,
} from "../db/store";
import { enemyKey, moduleKey, projectileKey } from "../schema";
import { advance, type Position } from "../views/motion";

export interface FrameGlyph {
	/** The archetype or projectile kind, as the row carries it. */
	shape: string;
	/** Vertex count — the archetype encoding (008 D8). */
	sides: number;
	/** World units; the row's `r` is authoritative, the token is the floor. */
	radius: number;
	/** Radians, modules only (the nose tick). */
	heading: number;
	/** Enemies only; the renderer arcs it. */
	hp: number;
	/** Enemies only — the spawn-time mirror's price (008 fix pass); the row
	 *  mirrors it, the current hp covers a missing mirror row. */
	maxHp: number;
	elite: boolean;
}

export interface FrameEntity {
	key: string;
	kind: "enemy" | "projectile" | "module";
	x: number;
	y: number;
	glyph: FrameGlyph;
}

export interface FrameBeam {
	key: string;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	ttl: number;
}

export interface FrameTargetLine {
	moduleKey: string;
	from: Position;
	to: Position;
}

export interface Frame {
	entities: FrameEntity[];
	beams: FrameBeam[];
	targetLines: FrameTargetLine[];
}

const ENEMY_GLYPHS: Record<string, { r: number; sides: number }> = {
	chaser: GLYPH.chaser,
	swarm: GLYPH.swarm,
	tank: GLYPH.tank,
	shield: GLYPH.shield,
};

/** Mirror of world.rs `ModuleReader::select` — strongest = max hp;
 *  advanced = closest to the tower; nearest = closest to the module; ties
 *  break on lower id. An unknown mode reads as nearest. */
export function selectTarget(
	mode: string,
	enemies: Enemy[],
	mx: number,
	my: number,
): Enemy | null {
	let best: Enemy | null = null;
	for (const candidate of enemies) {
		if (best === null || betterTarget(mode, candidate, best, mx, my)) {
			best = candidate;
		}
	}
	return best;
}

function betterTarget(
	mode: string,
	candidate: Enemy,
	best: Enemy,
	mx: number,
	my: number,
): boolean {
	const tieBreaks = candidate.id < best.id;
	switch (mode) {
		case "strongest":
			return candidate.hp > best.hp || (candidate.hp === best.hp && tieBreaks);
		case "advanced": {
			const dCand = candidate.x * candidate.x + candidate.y * candidate.y;
			const dBest = best.x * best.x + best.y * best.y;
			return dCand < dBest || (dCand === dBest && tieBreaks);
		}
		default: {
			const dCand = (candidate.x - mx) ** 2 + (candidate.y - my) ** 2;
			const dBest = (best.x - mx) ** 2 + (best.y - my) ** 2;
			return dCand < dBest || (dCand === dBest && tieBreaks);
		}
	}
}

function enemyGlyph(e: Enemy, maxHp: number): FrameGlyph {
	const token = ENEMY_GLYPHS[e.kind] ?? GLYPH.chaser;
	return {
		shape: e.kind,
		sides: token.sides,
		// The row's r is authoritative; the archetype token covers a zero.
		radius: e.r > 0 ? e.r : token.r,
		heading: 0,
		hp: e.hp,
		maxHp,
		elite: e.elite,
	};
}

function projectileGlyph(kind: string): FrameGlyph {
	return {
		shape: kind,
		sides: 0,
		// Projectile dot sizes are tokens, not row values.
		radius: kind === "shell" ? GLYPH.shell : GLYPH.bolt,
		heading: 0,
		hp: 0,
		maxHp: 0,
		elite: false,
	};
}

function moduleGlyph(m: Module): FrameGlyph {
	return {
		shape: "module",
		sides: 4,
		radius: GLYPH.moduleHalf,
		heading: m.heading,
		hp: 0,
		maxHp: 0,
		elite: false,
	};
}

export function renderFrame(db: GameStore, nowMs: FrameMs): Frame {
	const positions = advance(db, nowMs);
	const enemies = readEnemies(db);
	const projectiles = readProjectiles(db);
	const modules = readModules(db);
	const entities: FrameEntity[] = [];
	for (const e of enemies) {
		const key = enemyKey(e.id);
		const pos = positions.get(key) ?? { x: e.x, y: e.y };
		entities.push({
			key,
			kind: "enemy",
			x: pos.x,
			y: pos.y,
			// The spawn-time price; the current hp covers a missing mirror
			// row (a store seeded without it).
			glyph: enemyGlyph(e, readEnemyMeta(db, key)?.maxHp ?? e.hp),
		});
	}
	for (const p of projectiles) {
		const key = projectileKey(p.id);
		const pos = positions.get(key) ?? { x: p.x, y: p.y };
		entities.push({
			key,
			kind: "projectile",
			x: pos.x,
			y: pos.y,
			glyph: projectileGlyph(p.kind),
		});
	}
	for (const m of modules) {
		const key = moduleKey(m.id);
		const pos = positions.get(key) ?? { x: m.x, y: m.y };
		entities.push({
			key,
			kind: "module",
			x: pos.x,
			y: pos.y,
			glyph: moduleGlyph(m),
		});
	}
	const targetLines: FrameTargetLine[] = [];
	for (const m of modules) {
		const target = selectTarget(m.targetMode, enemies, m.x, m.y);
		if (target === null) continue;
		const modulePos = positions.get(moduleKey(m.id)) ?? { x: m.x, y: m.y };
		const targetPos = positions.get(enemyKey(target.id)) ?? {
			x: target.x,
			y: target.y,
		};
		targetLines.push({
			moduleKey: moduleKey(m.id),
			from: modulePos,
			to: targetPos,
		});
	}
	const beams: FrameBeam[] = readBeams(db).map((b) => ({
		key: b.id.toString(),
		x1: b.x1,
		y1: b.y1,
		x2: b.x2,
		y2: b.y2,
		ttl: b.ttl,
	}));
	return { entities, beams, targetLines };
}
