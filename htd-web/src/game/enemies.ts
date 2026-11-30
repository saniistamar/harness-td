// The enemy records, read from data/game/enemies.json (019 D7/P6.6): the
// authored hitbox path and glyph per archetype id. The row's `kind` IS the
// record id — the constructor binds every sim archetype to a record, so the
// lookup cannot miss; an unknown kind falls back to the first record rather
// than inventing geometry.
//
// The enclosing-circle radius mirrors world.rs `hitbox_radius` exactly (the
// farthest M/L/A endpoint from the path origin): the sim prices the row's
// `r` from the same number, so the renderer can scale the authored path to
// the row without a second shape authority.

import enemiesJson from "../../../data/game/enemies.json";

/** One authored enemy record — the schema shape (the draw fields the
 *  client reads; the sim stats stay the sim's read). */
export interface EnemyRecord {
	id: string;
	name: string;
	glyph: string;
	/** The authored SVG path — the sim tests it, the renderer draws it. */
	hitbox: string;
	/** The authored hp — the spawn-time full health (019 P6.1). */
	hp: number;
	points: number;
	speed: number;
	leak: number;
	bounty: number;
	tags: ReadonlyArray<string>;
	/** The bestiary entry the inspector reads. */
	description: string;
}

export const ENEMIES: ReadonlyArray<EnemyRecord> = enemiesJson;

/** The enclosing-circle radius of an authored hitbox path: the farthest
 *  M/L/A endpoint from the path origin (the shield's arc bulge stays inside
 *  its chord's circle in these hulls, so endpoints price them all — the
 *  mirror of world.rs::hitbox_radius). */
export function hitboxRadius(path: string): number {
	let max = 0;
	let coords: number[] = [];
	let skip = 0; // an A command's rx ry rot laf sf before its endpoint
	let token = "";
	for (const c of `${path} `) {
		if (/[a-zA-Z]/.test(c)) {
			token = "";
			skip = c === "A" ? 5 : 0;
		} else if (c === " " || c === ",") {
			if (token.length > 0) {
				const v = Number.parseFloat(token) || 0;
				token = "";
				if (skip > 0) {
					skip -= 1;
				} else {
					coords.push(v);
					if (coords.length === 2) {
						max = Math.max(max, Math.hypot(coords[0] ?? 0, coords[1] ?? 0));
						coords = [];
					}
				}
			}
		} else {
			token += c;
		}
	}
	return max;
}

const BY_ID = new Map<string, EnemyRecord>(ENEMIES.map((r) => [r.id, r]));

/** The record behind a row's kind (P6.6): the drawn shape and its authored
 *  scale. An unknown kind reads the first record — a shape to draw, never
 *  an invented one. */
export function enemyRecord(kind: string): EnemyRecord {
	return BY_ID.get(kind) ?? ENEMIES[0]!;
}

/** The authored enclosing radii, smallest first — the renderer's glyph-size
 *  floor scales with the row radius against the smallest archetype, so a
 *  floored tank still out-sizes a floored swarm (008 D8 never-move 9, now
 *  off the authored data). */
export const SMALLEST_HITBOX_RADIUS: number = Math.min(
	...ENEMIES.map((r) => hitboxRadius(r.hitbox)),
);

/** The largest authored enclosing radius — the FX spray's speed scale
 *  reference (the old GLYPH.shield.r seat). */
export const LARGEST_HITBOX_RADIUS: number = Math.max(
	...ENEMIES.map((r) => hitboxRadius(r.hitbox)),
);

/** The hull's edge count — the shatter particle's shard count, the data
 *  descendant of the old vertex-count encoding (008 D8: the polygon
 *  archetypes keep their 3/4/6 counts; the shield's arc hull is its own
 *  shape). Each M/L/A draw command is one hull edge. */
export function hullEdges(path: string): number {
	return (path.match(/[MLA]/gi) ?? []).length;
}
