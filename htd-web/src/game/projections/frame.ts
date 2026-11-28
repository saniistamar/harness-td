// The frame projection (008 P5.4): what the arena draws this frame.
// Rendered positions come from the motion view; glyphs carry the authored
// shape (019 P6.6: the silhouette reads enemies.json — the authored
// hitbox path and glyph per archetype, scaled to the row's `r`), the
// heading nose tick, health as a value the renderer arcs; beams pass
// through; target lines run from tower to selected enemy at RENDERED
// positions (008 D6). The selection itself is the mirror of world.rs
// `TowerReader::select` — the rows decide, the lines merely draw.

import type { Enemy, Tower } from "../../module_bindings/types";
import { GLYPH } from "../../tokens";
import type { FrameMs } from "../db/clock";
import {
	type GameStore,
	readBeams,
	readEnemies,
	readEnemyMeta,
	readProjectiles,
	readTowers,
} from "../db/store";
import { enemyRecord, hitboxRadius } from "../enemies";
import { enemyKey, projectileKey, towerKey } from "../schema";
import { advance, type Position } from "../views/motion";

export interface FrameGlyph {
	/** The archetype or projectile kind, as the row carries it. */
	shape: string;
	/** The authored glyph name (triangle | fork | hexagon | ring) — 018
	 *  P6.6 draws the silhouette from data. */
	glyph: string;
	/** The authored hitbox path, scaled by the renderer to `radius`. */
	hitbox: string;
	/** World units; the row's `r` is authoritative, the authored hull's
	 *  enclosing radius covers a zero. */
	radius: number;
	/** Radians, towers only (the nose tick). */
	heading: number;
	/** Enemies only; the renderer arcs it. */
	hp: number;
	/** Enemies only — the spawn-time mirror's price (the intake hp, 019
	 *  P6.1); the current hp covers a missing mirror row. */
	maxHp: number;
	elite: boolean;
	/** The boss pool index (027 R35), null on a plain body: the renderer
	 *  resolves the modifier's data tint through the snapshot's pool. */
	boss: number | null;
}

export interface FrameEntity {
	key: string;
	kind: "enemy" | "projectile" | "tower";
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
	towerKey: string;
	from: Position;
	to: Position;
}

export interface Frame {
	entities: FrameEntity[];
	beams: FrameBeam[];
	targetLines: FrameTargetLine[];
}

function enemyGlyph(e: Enemy, maxHp: number): FrameGlyph {
	const record = enemyRecord(e.kind);
	const authored = hitboxRadius(record.hitbox);
	return {
		shape: e.kind,
		glyph: record.glyph,
		hitbox: record.hitbox,
		// The row's r is authoritative; the authored hull's own enclosing
		// radius covers a zero.
		radius: e.r > 0 ? e.r : authored,
		heading: 0,
		hp: e.hp,
		maxHp,
		elite: e.elite,
		// The carrier's pool index (027 R35); None on a plain body reads
		// null.
		boss: e.boss ?? null,
	};
}

function projectileGlyph(kind: string): FrameGlyph {
	return {
		shape: kind,
		glyph: "",
		hitbox: "",
		// Projectile dot sizes are tokens, not row values.
		radius: kind === "shell" ? GLYPH.shell : GLYPH.bolt,
		heading: 0,
		hp: 0,
		maxHp: 0,
		elite: false,
		boss: null,
	};
}

function towerGlyph(m: Tower): FrameGlyph {
	return {
		shape: "tower",
		glyph: "",
		hitbox: "",
		radius: GLYPH.towerHalf,
		heading: m.heading,
		hp: 0,
		maxHp: 0,
		elite: false,
		boss: null,
	};
}

/** Mirror of world.rs `TowerReader::select` — strongest = max hp;
 *  advanced = closest to the core; nearest = closest to the tower; ties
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

export function renderFrame(db: GameStore, nowMs: FrameMs): Frame {
	const positions = advance(db, nowMs);
	const enemies = readEnemies(db);
	const projectiles = readProjectiles(db);
	const towers = readTowers(db);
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
	for (const m of towers) {
		const key = towerKey(m.id);
		const pos = positions.get(key) ?? { x: m.x, y: m.y };
		entities.push({
			key,
			kind: "tower",
			x: pos.x,
			y: pos.y,
			glyph: towerGlyph(m),
		});
	}
	const targetLines: FrameTargetLine[] = [];
	for (const m of towers) {
		const target = selectTarget(m.targetMode, enemies, m.x, m.y);
		if (target === null) continue;
		const towerPos = positions.get(towerKey(m.id)) ?? { x: m.x, y: m.y };
		const targetPos = positions.get(enemyKey(target.id)) ?? {
			x: target.x,
			y: target.y,
		};
		targetLines.push({
			towerKey: towerKey(m.id),
			from: towerPos,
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
