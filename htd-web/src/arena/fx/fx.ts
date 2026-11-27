// The FX composer (008 P8.1–P8.3): one object owning every arena-side FX
// state — the event classification (the kill / leak / neutral synthesis),
// the occupancy heat (D7 cadence), the beam appearance map (tracer fades),
// and the trail histories (D6 rendered positions only). The mount drives
// it; the painter reads it. The classification is the R10 line: the arena
// says what it sees — positions and timing only.

import {
	enemyRecord,
	hitboxRadius,
	hullEdges,
	LARGEST_HITBOX_RADIUS,
} from "../../game/enemies";
import type { Frame, FrameEntity } from "../../game/projections/frame";
import type { EventRow } from "../../game/schema";
import { moduleKey } from "../../game/schema";
import type { Module } from "../../module_bindings/types";
import { GLYPH, FX as Tokens } from "../../tokens";
import { createLights, type Lights } from "./light";
import { createMarks, type Marks } from "./marks";
import {
	createParticles,
	type ParticleKind,
	type Particles,
} from "./particles";

/** Per-module occupancy state: pending new-beam count between samples.
 *  The decayed heat lives in its own number map — the pip and the dash
 *  read it directly. */
interface OccupancyEntry {
	pending: number;
}

/** Which FX systems a profile carries (008 P9): a false system holds
 *  EMPTY state and no-ops its ingest/step — a pooled emitter never
 *  allocates. Occupancy and beamSeen are never flag-gated (the pip and
 *  the dash read them in both profiles). Marks are not flag-gated either:
 *  the leak beat, the swap collapse, and the spawn pulses are ruled keeps
 *  (008 R15a) and live there; the kill marks and the vignette kick drop
 *  at the paint layer instead. */
export interface FxFlags {
	readonly particles: boolean;
	readonly lights: boolean;
	readonly trails: boolean;
}

/** The stage carries every system; the compact miniature drops the
 *  pooled ones (008 P9). */
export const FX_PROFILES: Record<"stage" | "compact", FxFlags> = {
	stage: { particles: true, lights: true, trails: true },
	compact: { particles: false, lights: false, trails: false },
};

/** The dropped system: empty state, every entry point a no-op — nothing
 *  here allocates. */
const noParticles = (): Particles => ({
	emit: () => {},
	alive: () => 0,
	step: () => {},
	draw: () => {},
	clear: () => {},
});

const noLights = (): Lights => ({
	add: () => {},
	live: () => 0,
	step: () => {},
	draw: () => {},
	clear: () => {},
});

export interface Fx {
	/** Diff one frame: beam appearances (tracer fades + occupancy
	 *  attribution) and trail histories. */
	readonly observeFrame: (frame: Frame, now: number) => void;
	/** Consume the ring events since the cursor. Events older than the
	 *  catch-up token are discarded (the resume beat: the gap is never
	 *  replayed). */
	readonly ingestEvents: (
		events: ReadonlyArray<EventRow>,
		frame: Frame,
		projectiles: ReadonlyMap<string, { vx: number; vy: number }>,
		now: number,
	) => void;
	/** The occupancy pass: decay runs continuously against the frame delta
	 *  (the clamp bounds what a stall may decay — paused time doesn't
	 *  count); the pending beam counts fold at the sample boundary (D7:
	 *  200 ms, never per tick). */
	readonly sampleOccupancy: (now: number, deltaMs: number) => void;
	readonly step: (now: number) => void;
	readonly lights: Lights;
	readonly particles: Particles;
	readonly marks: Marks;
	readonly occupancy: () => ReadonlyMap<string, number>;
	readonly beamSeen: () => ReadonlyMap<string, number>;
	readonly ribbons: () => ReadonlyMap<string, TrailHistory>;
	readonly trails: () => ReadonlyMap<string, TrailHistory>;
	readonly clear: () => void;
}

/** One trail's recent rendered positions, oldest first, with stamps so a
 *  speed gate can read motion, not history age. */
export interface TrailHistory {
	readonly points: ReadonlyArray<{ x: number; y: number; at: number }>;
}

/** Which modules a beam is attributed to: start-point geometry within the
 *  occupancy snap (world units) of the module's position. */
const beamModuleKey = (
	beam: { x1: number; y1: number },
	modules: ReadonlyArray<Module>,
): string | null => {
	let best: string | null = null;
	let bestDist: number = Tokens.occupancy.snap;
	for (const m of modules) {
		const d = Math.hypot(beam.x1 - m.x, beam.y1 - m.y);
		if (d <= bestDist) {
			best = moduleKey(m.id);
			bestDist = d;
		}
	}
	return best;
};

/** A projectile at or closing on the gone point (the ambiguity rule's
 *  converging-projectile test): inside the snap radius it IS the impact —
 *  evidence whatever its velocity says; inside the converge radius it
 *  counts when its velocity has a component toward the gone point. */
const projectileConverging = (
	frame: Frame,
	gx: number,
	gy: number,
	projectiles: ReadonlyMap<string, { vx: number; vy: number }>,
): boolean => {
	for (const entity of frame.entities) {
		if (entity.kind !== "projectile") continue;
		const d = Math.hypot(entity.x - gx, entity.y - gy);
		if (d <= Tokens.kill.projectileSnap) return true;
		if (d > Tokens.kill.converge) continue;
		const v = projectiles.get(entity.key);
		if (v === undefined) return true;
		// Closing: the velocity has a component toward the gone point.
		const toward = (gx - entity.x) * v.vx + (gy - entity.y) * v.vy;
		if (toward > 0) return true;
	}
	return false;
};

export const createFx = (
	modulesReader: () => Module[],
	reduced: () => boolean,
	flags: FxFlags = FX_PROFILES.stage,
): Fx => {
	const lights = flags.lights ? createLights() : noLights();
	const particles = flags.particles ? createParticles(reduced) : noParticles();
	const marks = createMarks();
	const heat = new Map<string, number>();
	const pendingBeams = new Map<string, OccupancyEntry>();
	const seen = new Map<string, number>();
	const ribbonHistories = new Map<string, TrailHistory>();
	const trailHistories = new Map<string, TrailHistory>();
	let lastSampleAt = -Tokens.occupancy.sampleMs;

	const pushTrail = (
		into: Map<string, TrailHistory>,
		key: string,
		entity: FrameEntity,
		now: number,
		max: number,
	): void => {
		const history = into.get(key);
		const points = history?.points ?? [];
		const next = [...points, { x: entity.x, y: entity.y, at: now }];
		while (next.length > max) next.shift();
		into.set(key, { points: next });
	};

	const pruneHistories = (
		into: Map<string, TrailHistory>,
		liveKeys: ReadonlySet<string>,
	): void => {
		for (const key of into.keys()) {
			if (!liveKeys.has(key)) into.delete(key);
		}
	};

	return {
		observeFrame: (frame, now): void => {
			const modules = modulesReader();
			const liveBeams = new Set<string>();
			for (const beam of frame.beams) {
				liveBeams.add(beam.key);
				if (!seen.has(beam.key)) {
					seen.set(beam.key, now);
					const owner = beamModuleKey(beam, modules);
					if (owner !== null) {
						const entry = pendingBeams.get(owner) ?? { pending: 0 };
						entry.pending += 1;
						pendingBeams.set(owner, entry);
					}
				}
			}
			for (const key of seen.keys()) {
				if (!liveBeams.has(key)) seen.delete(key);
			}
			// The trail histories (D6 rendered positions): a dropped system
			// never collects — no history maps fill, no pruning sets build.
			if (flags.trails) {
				const liveProjectiles = new Set<string>();
				const liveEnemies = new Set<string>();
				for (const entity of frame.entities) {
					if (entity.kind === "projectile") {
						liveProjectiles.add(entity.key);
						pushTrail(
							ribbonHistories,
							entity.key,
							entity,
							now,
							Tokens.ribbon.length,
						);
					} else if (entity.kind === "enemy") {
						liveEnemies.add(entity.key);
						// The approach trail: only inside the final-approach ring.
						if (
							entity.x * entity.x + entity.y * entity.y <=
							Tokens.enemyTrail.ring * Tokens.enemyTrail.ring
						) {
							pushTrail(
								trailHistories,
								entity.key,
								entity,
								now,
								Tokens.enemyTrail.length,
							);
						}
					}
				}
				pruneHistories(ribbonHistories, liveProjectiles);
				pruneHistories(trailHistories, liveEnemies);
			}
		},

		ingestEvents: (events, frame, velocities, now): void => {
			const kills: Array<{ x: number; y: number; neutral: boolean }> = [];
			const spawns: Array<{ x: number; y: number }> = [];
			const swaps: Array<{ key: string }> = [];
			// The tower-hit beat fires on the integrity delta alone, folded
			// across the batch's bursts (008 P8.6 retune 8, Inigo R2): the
			// stage answer (dim, pulse, kick) never waits on a near-tower
			// gone; only the danger flash and the leak sparks stay bound to
			// the rim contact.
			let fell = false;
			for (const event of events) {
				// The resume beat: events older than the catch-up token are
				// discarded, never replayed (008 P8.1, W8).
				if (now - event.at > Tokens.resume.catchUpMs) continue;
				if (event.integrityDelta < 0) fell = true;
				if (event.kind === "spawned") {
					spawns.push({ x: event.x, y: event.y });
					particles.emit({
						kind: "rim" as ParticleKind,
						x: event.x,
						y: event.y,
						angle: Math.atan2(-event.y, -event.x),
						count: Tokens.particles.rimDust.count,
						now,
					});
				} else if (event.kind === "swapped") {
					const key = moduleKey(Number(event.id));
					swaps.push({ key });
					const entity = frame.entities.find((e) => e.key === key);
					if (entity !== undefined) {
						lights.add({
							key: "bloom",
							x: entity.x,
							y: entity.y,
							radius: GLYPH.moduleHalf * Tokens.light.swapBloom.radiusMult,
							alpha: Tokens.light.swapBloom.alpha,
							born: event.at,
							ttl: Tokens.light.swapBloom.ms,
						});
					}
				} else if (event.kind === "gone") {
					// R10: the classification reads positions and timing only.
					const nearTower = Math.hypot(event.x, event.y) <= Tokens.leak.contact;
					if (nearTower && event.integrityDelta < 0) {
						// The leak's visible anchor: no kill mark — a danger
						// flash at the rim contact.
						lights.add({
							key: "leak",
							x: event.x,
							y: event.y,
							radius: Tokens.light.leakFlash.radiusWorld,
							alpha: Tokens.light.leakFlash.alpha,
							born: event.at,
							ttl: Tokens.light.leakFlash.ms,
						});
						particles.emit({
							kind: "leak" as ParticleKind,
							x: event.x,
							y: event.y,
							angle: Math.atan2(-event.y, -event.x),
							count: Tokens.particles.leakSpark.count,
							now,
						});
						continue;
					}
					// The kill's beam vector: a beam whose far end died here.
					let beamAngle: number | null = null;
					for (const beam of frame.beams) {
						if (
							Math.hypot(beam.x2 - event.x, beam.y2 - event.y) <=
							Tokens.kill.beamSnap
						) {
							beamAngle = Math.atan2(beam.y2 - beam.y1, beam.x2 - beam.x1);
							break;
						}
					}
					const evidence =
						beamAngle !== null ||
						projectileConverging(frame, event.x, event.y, velocities);
					kills.push({ x: event.x, y: event.y, neutral: !evidence });
					if (evidence) {
						const direction = beamAngle ?? Math.atan2(event.y, event.x);
						// The archetype reads its authored record (018 P6.6): the
						// shatter carries the hull's edge count, the spray scales
						// with the hull's enclosing radius.
						const record = enemyRecord(event.enemyKind);
						const radius = hitboxRadius(record.hitbox);
						const sides = hullEdges(record.hitbox);
						lights.add({
							key: "kill",
							x: event.x,
							y: event.y,
							radius: Math.max(
								Tokens.light.killFlash.radiusFloor,
								radius * Tokens.light.killFlash.radiusPerR,
							),
							alpha: Tokens.light.killFlash.alpha,
							born: event.at,
							ttl: Tokens.light.killFlash.ms,
						});
						// Death tells you the archetype twice: the ivory spray
						// scales with the row's r, the shatter carries the hull's
						// edge count, both fly along the kill's beam vector.
						particles.emit({
							kind: "spray" as ParticleKind,
							x: event.x,
							y: event.y,
							angle: direction,
							count:
								Tokens.particles.spray.base +
								Math.round(radius * Tokens.particles.spray.perR),
							now,
							speedMult: 0.7 + radius / LARGEST_HITBOX_RADIUS,
						});
						particles.emit({
							kind: "shard" as ParticleKind,
							x: event.x,
							y: event.y,
							angle: direction,
							count: sides,
							now,
						});
					}
				}
			}
			marks.ingest({ now, kills, spawns, swaps, leak: fell });
		},

		sampleOccupancy: (now: number, deltaMs: number): void => {
			// The continuous decay: what a stall may decay is bounded by the
			// frame delta clamp — a hidden tab's gap does not drain the heat.
			const decay =
				Tokens.occupancy.decay ** (deltaMs / Tokens.occupancy.sampleMs);
			for (const [key, value] of heat) {
				heat.set(key, value * decay);
			}
			// The sample boundary: the pending beam counts fold here, never
			// per tick (D7). The fold adds; the decay already ran above.
			if (now - lastSampleAt >= Tokens.occupancy.sampleMs) {
				lastSampleAt = now;
				for (const [key, entry] of pendingBeams) {
					if (entry.pending === 0) continue;
					heat.set(
						key,
						Math.min(
							1,
							(heat.get(key) ?? 0) + entry.pending * Tokens.occupancy.step,
						),
					);
					entry.pending = 0;
				}
			}
		},

		step: (now: number): void => {
			lights.step(now);
			particles.step(now);
			marks.step(now);
		},

		lights,
		particles,
		marks,
		occupancy: () => heat,
		beamSeen: () => seen,
		ribbons: () => ribbonHistories,
		trails: () => trailHistories,
		clear: (): void => {
			lights.clear();
			particles.clear();
			marks.clear();
			heat.clear();
			pendingBeams.clear();
			seen.clear();
			ribbonHistories.clear();
			trailHistories.clear();
		},
	};
};
