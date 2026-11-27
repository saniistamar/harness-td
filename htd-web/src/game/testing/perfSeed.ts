// The perf seed (008 P8.4): a production-excluded module — entry.ts
// imports it dynamically under `import.meta.env.DEV`, so production
// builds neither bundle nor fetch it. `?perf=200` gates it. It seeds a
// synthetic world THROUGH the handlers' apply path (D2's one exception —
// the handlers are the only writers, R8): a first pair of bursts (tick T,
// then T + the travel token, so every row carries a capture-span motion
// segment), then re-issued bursts on the sim cadence so the field keeps
// gliding through the whole capture window (P8.6 retune 11).
//
// The seed also ships the three dramas through the same apply path,
// staggered across the window on their own timer schedule (P8.6 retune
// 12; the re-sit retune moves them off the reissue grid so one 24-frame
// sequence covers all three): ~0.6s the kill — a beam ends at the gone
// point AND the Board moves with the mark (kills +1, resource +20, the
// W14 pay); ~0.85s the leak — the tower takes 8 and a hostile dies at
// the rim contact; ~1.05s the hot swap (a staged module going live).
// The dramas are honest client-visible facts; scenario 1's live loopback
// boot stays P10.3's.
//
// The closers (re-sit retune 2): eight dedicated rows at ~ring 400 with
// speed 120 — their reissued segments yield 120 world/s inbound, so they
// cross the final-approach ring inside the window and the closing band's
// onset forms on camera. They skip the long travel segment (whose 6s
// span would queue their motion behind it) and chain short segments from
// their first reissue.
//
// The world it seeds serves the captures too: a mid-Surge wave 9 with one
// prior restart (the arrival scenario's state), live modules with beams
// fanning from their own placed angles (retune 13) and projectiles
// inbound (occupancy, tracers), and one shield (the W10 debut — the
// composite capture's banner fold).

import { Identity, Timestamp } from "spacetimedb";
import { EXAMPLES } from "../../editor/programs";
import type {
	Beam,
	Enemy,
	JournalRow,
	Module,
	Projectile,
	Run,
	WaveSplit,
	WaveState,
	World,
} from "../../module_bindings/types";
import { borrowGameDb } from "../../shell/db";
import { MOTION, RUST, FX as Tokens } from "../../tokens";
import { enemyRecord, hitboxRadius } from "../enemies";

/** The seed's deterministic source — the perf field must be reproducible
 *  (the frame sequence compares frames, not weather). */
const mulberry32 = (seed: number): (() => number) => {
	let a = seed >>> 0;
	return (): number => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

/** Synthetic rows carry the zero identity — no invented connection. */
const IDENTITY = Identity.zero();

const world = (
	tick: number,
	integrity: number,
	overrides: Partial<World> = {},
): World => ({
	identity: IDENTITY,
	integrity,
	resource: 240,
	wave: 9,
	highestWave: 9,
	tickNo: BigInt(Math.round(tick)),
	nextId: BigInt(Tokens.perfEntities + 10),
	nextModuleId: 5,
	lastTickAt: Timestamp.UNIX_EPOCH,
	pauseSkips: 0n,
	restarts: 1n,
	kills: 1387n,
	leaks: 96,
	waveKills: 214,
	waveBountyPaid: 41.5,
	ownedTechs: ["energy1", "mod1", "beam", "grenade", "energyTier"],
	oracleDegraded: false,
	runStartTick: 0n,
	runOrdinal: 1n,
	...overrides,
});

const run = (ordinal: bigint, runStartTick: bigint): Run => ({
	id: ordinal,
	identity: IDENTITY,
	runStartTick,
	restarts: 1n,
});

const split = (wave: number, clearTick: number): WaveSplit => ({
	id: BigInt(wave),
	identity: IDENTITY,
	run: 1n,
	wave,
	clearTick: BigInt(clearTick),
	restarts: wave >= 5 ? 1n : 0n,
});

const journal = (
	id: number,
	tick: number,
	kind: string,
	text: string,
): JournalRow => ({
	id: BigInt(id),
	identity: IDENTITY,
	tick: BigInt(tick),
	kind,
	text,
});

/** The seeded wave: mid-arrival marks — slot 1 spent (it fires on the
 *  plan's tick-0 spawn), the rest counting down to their wave-relative
 *  ready ticks (018 P6.2's marks read from this row). */
const waveState = (): WaveState => ({
	identity: IDENTITY,
	modifier: {
		event: { tag: "Surge" },
		spawnIntervalMult: 1,
		hpMult: 1,
		speedMult: 1,
		mixShift: [0, 0, 0],
		elites: true,
	},
	elitesSpawned: 2,
	budget: 84,
	slots: 5,
	slotReady: [0, 24, 12, 28, 36],
});

const MODULE_SLOTS = 4;

const moduleAt = (id: number, angle: number, radius: number): Module => ({
	id,
	identity: IDENTITY,
	x: Math.cos(angle) * radius,
	y: Math.sin(angle) * radius,
	heading: (angle * 180) / Math.PI,
	targetMode: "nearest",
	// The seeded modules carry the BOOT SWEEPER as their live program (the
	// shipped example the module boots with — reducers.rs's boot preload):
	// the workspace opens on the selected module's row, so the rig's bench
	// photographs the ruled first content (the dressed bench), not a stub
	// the editor would refuse.
	programJson: JSON.stringify(EXAMPLES.sweeper),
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

/** The perf field's mix: the archetype token shares. */
const MIX: ReadonlyArray<{ kind: string; share: number }> = [
	{ kind: "chaser", share: 0.55 },
	{ kind: "swarm", share: 0.25 },
	{ kind: "tank", share: 0.12 },
	{ kind: "shield", share: 0.08 },
];

const kindAt = (roll: number): string => {
	let acc = 0;
	for (const entry of MIX) {
		acc += entry.share;
		if (roll < acc) return entry.kind;
	}
	return "chaser";
};

/** `?perf=N` — the count of synthetic enemies to seed, 0 when absent. */
export const perfSeedCount = (href: string): number => {
	const match = /[?&]perf=(\d+)/.exec(href);
	if (match === null) return 0;
	const requested = Number(match[1]);
	if (!Number.isFinite(requested) || requested <= 0) return 0;
	return Math.min(requested, Tokens.perfEntities);
};

export interface ArenaSeed {
	/** Seed when the page carries `?perf=N`; one call per boot, idempotent
	 *  against the registered handlers' one-writer rule. */
	readonly maybeSeed: () => Promise<void>;
}

export const ArenaSeed: ArenaSeed = {
	// The lib target is ES2022 (no Promise.withResolvers), so the executor
	// form it is.
	maybeSeed: (): Promise<void> =>
		new Promise<void>((resolve) => {
			queueMicrotask(() => {
				const count = perfSeedCount(window.location.href);
				if (count <= 0) {
					resolve();
					return;
				}
				const { db, handlers } = borrowGameDb();
				// An empty store is the seedable world; a live one never is.
				if (db.store.getRowIds("enemies").length > 0) {
					resolve();
					return;
				}
				const rng = mulberry32(Tokens.perfEntities);
				const tick = 9_000;
				const travel = Tokens.perfTravelTicks;
				// The modules' placed angles: the beams fan from their OWN
				// module, not one shared point (P8.6 retune 13).
				const moduleAngles = Array.from(
					{ length: MODULE_SLOTS },
					(_, i) => (i / MODULE_SLOTS) * Math.PI * 2,
				);
				// The counters carried forward: the leak's integrity hit stays
				// hit, the kill's pay stays paid — the reissue writes carry
				// the latest values (the counter cannot lie, W10).
				let integrity = RUST.integrityMax * 0.64;
				let kills = 1387n;
				let resource = 240;

				// The applied batch lands silent (W8, R5). The seed's own first
				// burst must queue BEHIND markApplied's silence-clear microtask,
				// so the synthetic traffic is live and the ring carries it.
				handlers.markApplied();
				queueMicrotask(() => {
					// Burst 1 — the world at tick T, entities at their first
					// sample. One synchronous run is one burst (the close is a
					// microtask away), so the second burst queues behind it.
					handlers.world(world(tick, integrity));
					handlers.runUpserted(run(1n, 0n));
					handlers.waveState(waveState());
					// The run's splits and the journal's two voices (018 P6.3's
					// preview fixtures): eight cleared waves, a death on wave 5,
					// and the rows a live run writes.
					for (let w = 1; w <= 8; w += 1) {
						handlers.waveSplitInserted(split(w, w * 780));
					}
					handlers.journalInserted(
						journal(
							1,
							1_560,
							"wave_clear",
							"wave 2 cleared · tick 1560 · swarm-line ×3 · fast ×1",
						),
					);
					handlers.journalInserted(
						journal(
							2,
							2_100,
							"load_refused",
							"module 1 load refused · E_ENERGY: program draws 20 over a cap of 18",
						),
					);
					handlers.journalInserted(
						journal(
							3,
							2_105,
							"agent",
							"The front arc eats the beam. A grenade branch goes in on the next load.",
						),
					);
					handlers.journalInserted(
						journal(
							4,
							3_900,
							"tower_death",
							"tower died · integrity depleted — the wave restarts, the clock keeps running",
						),
					);
					handlers.journalInserted(
						journal(
							5,
							3_901,
							"wave_restart",
							"wave 5 re-planned · nonce fresh · slots all ready",
						),
					);
					for (let i = 0; i < MODULE_SLOTS; i += 1) {
						handlers.moduleUpserted(moduleAt(i + 1, moduleAngles[i] ?? 0, 400));
					}
					// The dramas' actors: 201 dies under a beam (the kill's
					// evidence), 202 dies at the rim contact (the leak). Stats
					// read the authored record (018 P6.1: no scaled seed hp).
					const chaser = enemyRecord("chaser");
					const chaserR = hitboxRadius(chaser.hitbox);
					const killVictim: Enemy = {
						id: BigInt(Tokens.perfEntities + 1),
						identity: IDENTITY,
						kind: "chaser",
						spawnWave: 9,
						x: 300,
						y: 40,
						hp: 3,
						r: chaserR,
						speed: 42,
						elite: false,
					};
					const leakVictim: Enemy = {
						id: BigInt(Tokens.perfEntities + 2),
						identity: IDENTITY,
						kind: "chaser",
						spawnWave: 9,
						x: 70,
						y: -20,
						hp: 3,
						r: chaserR,
						speed: 42,
						elite: false,
					};
					/** The closers: uniform on ~ring 340, fast enough that
					 *  their segments cross the final-approach ring mid-window
					 *  and leave in-ring frames to read (re-sit round 5). */
					const closers = new Set<string>();
					/** The whole field: the dramas' actors first, then the
					 *  synthetic rows. */
					const enemies: Enemy[] = [killVictim, leakVictim];
					/** The rows' pristine twins: the field arrives DAMAGED, so
					 *  the intake burst upserts each row full first (the mirror
					 *  prices the spawn-time full health, 018 P6.1), then
					 *  re-delivers it hurt — damage landed, the price holds. */
					const pristine: Enemy[] = [];
					for (let i = 0; i < count; i += 1) {
						const kind = kindAt(rng());
						const angle = rng() * Math.PI * 2;
						const closer = i < 8;
						const radius = closer ? 335 + rng() * 10 : 160 + rng() * 600;
						const elite = kind === "shield" ? rng() < 0.3 : rng() < 0.04;
						const record = enemyRecord(kind);
						const row: Enemy = {
							id: BigInt(i + 1),
							identity: IDENTITY,
							kind,
							spawnWave: 9,
							x: Math.cos(angle) * radius,
							y: Math.sin(angle) * radius,
							hp: 0,
							r: hitboxRadius(record.hitbox),
							speed: closer ? 120 : 42,
							elite,
						};
						if (closer) closers.add(row.id.toString());
						// A mostly-healthy field with a dying rung: the glance is
						// hostile against ours, and the health arc's danger band
						// shows (P8.6 retune 14).
						row.hp = Math.max(1, record.hp * (0.12 + rng() * 0.7));
						pristine.push({ ...row, hp: record.hp });
						enemies.push(row);
					}
					for (const row of [...pristine, ...enemies]) {
						handlers.enemyUpserted(row);
					}
					// Projectiles inbound and live beams: tracers and occupancy.
					// The ttl spans the capture; the rows re-issue on the
					// cadence so the tracers travel (re-sit retune 3).
					const projectiles: Projectile[] = [];
					for (let i = 0; i < Tokens.perfProjectiles; i += 1) {
						const shell = i % 4 === 0;
						const angle = rng() * Math.PI * 2;
						const radius = 260 + rng() * 460;
						const x = Math.cos(angle) * radius;
						const y = Math.sin(angle) * radius;
						const speed = shell ? 130 : 190;
						const projectile: Projectile = {
							id: BigInt(i + 1),
							identity: IDENTITY,
							kind: shell ? "shell" : "bolt",
							x,
							y,
							vx: (-x / radius) * speed,
							vy: (-y / radius) * speed,
							dmg: shell ? 6 : 2,
							splash: shell ? 40 : 0,
							r: shell ? 5.5 : 3.5,
							ttl: 200,
						};
						projectiles.push(projectile);
						handlers.projectileUpserted(projectile);
					}
					for (let i = 0; i < Tokens.perfBeams; i += 1) {
						const target = enemies[Math.floor(rng() * enemies.length)];
						const own = i % MODULE_SLOTS;
						const module = moduleAt(own + 1, moduleAngles[own] ?? 0, 400);
						const beam: Beam = {
							id: BigInt(i + 1),
							identity: IDENTITY,
							x1: module.x,
							y1: module.y,
							x2: target?.x ?? 0,
							y2: target?.y ?? 0,
							ttl: 12 + Math.floor(rng() * 10),
						};
						handlers.beamInserted(beam);
					}
					// The kill drama's evidence, staged in advance: a beam whose
					// far end is the victim's exact position.
					const killBeam: Beam = {
						id: BigInt(Tokens.perfBeams + 1),
						identity: IDENTITY,
						x1: Math.cos(moduleAngles[0] ?? 0) * 400,
						y1: Math.sin(moduleAngles[0] ?? 0) * 400,
						x2: killVictim.x,
						y2: killVictim.y,
						ttl: 40,
					};
					handlers.beamInserted(killBeam);
					// Module 1 stages its swap: the breathing pulse, then the
					// drama's hot swap goes live (W11).
					handlers.moduleUpserted({
						...moduleAt(1, moduleAngles[0] ?? 0, 400),
						pendingJson: '{"version":1}',
					});

					// Burst 2 — the same rows at tick T + travel: the motion
					// records gain a segment whose span is the travel span
					// and whose STEP is the row's own speed over that span,
					// so the windows land in the rendered clock's domain and
					// every row plays at its own speed on camera (re-sit
					// round 5: the tick-derived 6s span pinned the field).
					queueMicrotask(() => {
						handlers.world(world(tick + travel, integrity));
						handlers.waveState(waveState());
						const burstSeconds = (travel * MOTION.tickMs) / 1000;
						for (const enemy of enemies) {
							// The closers walk in; the field rows HOLD their ring —
							// an endless inward walk converges the whole field onto
							// the tower inside a minute and the arena reads empty
							// (the P6 preview regression). A holding row re-issues
							// at its own position, so its segment chain — and its
							// motion on camera — keeps running.
							const radius = Math.hypot(enemy.x, enemy.y) || 1;
							const walks = closers.has(enemy.id.toString());
							const d = walks ? enemy.speed * burstSeconds : 0;
							handlers.enemyUpserted({
								...enemy,
								x: enemy.x - (enemy.x / radius) * d,
								y: enemy.y - (enemy.y / radius) * d,
							});
						}
						window.__htdPerfSeed = count;

						// The sim cadence: re-issued bursts advance the world so
						// the field moves through the whole capture window
						// (retune 11). Every step MUTATES the carried rows
						// (re-sit retune 1 — a spread over a closure wrote the
						// identical position every time) and feeds the field
						// its own speed: each CLOSER advances
						// `speed × cadence` world units per reissue; the field
						// rows hold their ring (an endless inward walk converged
						// the whole field onto the tower — the P6 preview
						// regression) and re-issue at their position so their
						// segments keep playing.
						const cadenceSeconds = Tokens.perfReissueMs / 1000;
						const holdRadius = 55;
						let simTick = tick + travel;
						const cadence = window.setInterval(() => {
							simTick += Tokens.perfReissueTicks;
							handlers.world(world(simTick, integrity, { kills, resource }));
							handlers.waveState(waveState());
							for (const enemy of enemies) {
								if (enemy === killVictim || enemy === leakVictim) continue;
								const walks = closers.has(enemy.id.toString());
								if (!walks) {
									handlers.enemyUpserted({ ...enemy });
									continue;
								}
								const radius = Math.hypot(enemy.x, enemy.y) || 1;
								// At the tower the row holds (a stationary
								// sample, not a pass-through).
								if (radius <= holdRadius) continue;
								const d = enemy.speed * cadenceSeconds;
								enemy.x -= (enemy.x / radius) * d;
								enemy.y -= (enemy.y / radius) * d;
								handlers.enemyUpserted({ ...enemy });
							}
							// The tracers travel: advanced positions,
							// decremented ttl, impact at the tower (re-sit
							// retune 3).
							for (let i = projectiles.length - 1; i >= 0; i -= 1) {
								const p = projectiles[i] as Projectile;
								const next: Projectile = {
									...p,
									x: p.x + p.vx * cadenceSeconds,
									y: p.y + p.vy * cadenceSeconds,
									ttl: p.ttl - Tokens.perfReissueTicks,
								};
								if (next.ttl <= 0 || Math.hypot(next.x, next.y) <= holdRadius) {
									handlers.projectileDeleted(p);
									projectiles.splice(i, 1);
									continue;
								}
								projectiles[i] = next;
								handlers.projectileUpserted(next);
							}
						}, Tokens.perfReissueMs);

						// The dramas ride their own timer schedule so one
						// 24-frame sequence covers all three (re-sit retune 6's
						// anchoring). The kill's payoff moves the Board WITH the
						// mark: kills +1, resource +20 through the same
						// apply-path write (re-sit retune 5, W14).
						window.setTimeout(() => {
							handlers.beamInserted(killBeam);
							handlers.enemyDeleted(killVictim);
							kills += 1n;
							resource += 20;
							handlers.world(world(simTick, integrity, { kills, resource }));
						}, 600);
						window.setTimeout(() => {
							// The tower takes 8 — the hit stays hit and the
							// counters carry (a bare write would un-pay the
							// kill on camera; re-sit round 5, item 2) — and a
							// hostile dies at the rim contact.
							integrity -= 8;
							handlers.world(world(simTick, integrity, { kills, resource }));
							handlers.enemyDeleted(leakVictim);
						}, 850);
						window.setTimeout(() => {
							// Module 1's staged program goes live (the collapse
							// beat, the bloom). The swapped row carries a real
							// program — the server would never store an invalid
							// one, and the workspace re-reads this row on open.
							handlers.moduleUpserted({
								...moduleAt(1, moduleAngles[0] ?? 0, 400),
								programJson: JSON.stringify(EXAMPLES.spinner),
								pendingJson: "",
							});
						}, 1050);
						void cadence; // dies with the page; dev-only
						resolve();
					});
				});
			});
		}),
};
