// The world as the door shows it: cache rows in, plain data out. Every
// number here is a row value or a projection over authored data — nothing is
// invented. The stamp is the daemon's, computed at the read. Purses,
// caps, and ladders belong to the reading player (027 D6); the field is
// shared.

import { energyPool, ladderOf, placeCost } from "./energy.js";
import type { Income } from "./income.js";
import type { CatalogName, SessionCache } from "./session.js";
import { clockText, stampOf } from "./stamp.js";
import type {
	BoardData,
	CatalogData,
	Counters,
	Epoch,
	FeedRowData,
	LadderView,
	MindView,
	ModifierView,
	PlayerView,
	SplitView,
	StateData,
	TowerProgram,
	TowerView,
	WorldView,
} from "./types.js";

export interface MemoryView {
	readonly epochs: ReadonlyArray<Epoch>;
	readonly lastRead: Counters | null;
}

const num = (value: bigint | number): number => Number(value);

/** The reading player's id, when the verb carried a credential. */
export type Viewer = { readonly playerId: number } | undefined;

export function countersOf(
	cache: SessionCache,
	viewer: Viewer,
): Counters | null {
	const w = cache.world;
	if (w === null) return null;
	const me =
		viewer === undefined ? undefined : cache.players.get(viewer.playerId);
	return {
		wave: w.wave,
		kills: num(w.kills),
		leaks: w.leaks,
		health: w.health,
		credits: me?.credits ?? 0,
	};
}

/** The tower's program label from its latest load row, if any. R47: the
 *  headline is `tower N program live` — the label lives in the row's
 *  `module:` detail. */
function labelOf(cache: SessionCache, towerId: number): string | null {
	let best: { id: bigint; details: string } | undefined;
	for (const row of cache.feed.values()) {
		if (row.kind !== "load_accepted" && row.kind !== "load_refused") continue;
		if (!row.details.startsWith(`tower: ${towerId} `)) continue;
		if (best === undefined || row.id > best.id) {
			best = { id: row.id, details: row.details };
		}
	}
	if (best === undefined) return null;
	const match = /module: ([^·]*)/.exec(best.details);
	return match === null ? null : (match[1]?.trim() ?? null);
}

/** The two cap ladders as the viewer's row and the authored tree carry
 *  them (027 D8/R29); null without a credential. */
function laddersOf(
	cache: SessionCache,
	playerId: number,
): Array<LadderView> | null {
	const me = cache.players.get(playerId);
	if (me === undefined) return null;
	const views: Array<LadderView> = [];
	for (const [node, tier, cap] of [
		["energyTier", me.energyTier, me.energyCap],
		["towerTier", me.towerTier, me.towerCap],
	] as const) {
		const next = ladderOf(node, tier);
		views.push({
			node,
			label: next?.label ?? node,
			tier,
			cap,
			cost:
				next === null || (next.bound !== null && tier >= next.bound)
					? null
					: next.cost,
			bound: next?.bound ?? null,
		});
	}
	return views;
}

export function stateData(
	cache: SessionCache,
	memory: MemoryView,
	income: Income,
	now: number,
	viewer: Viewer,
): StateData {
	const w = cache.world;
	const me =
		viewer === undefined ? undefined : cache.players.get(viewer.playerId);
	const myTowers = me
		? [...cache.towers.values()].filter((t) => t.owner === me.id)
		: [];
	const towers = [...cache.towers.values()].sort((a, b) => a.id - b.id);
	// The pool is the ACTOR's (027 D6/R16): the live draw and the staged
	// reservation sum over the viewer's own towers; the cap is the row's.
	const myPool = energyPool(
		myTowers.map((m) => ({
			programJson: m.programJson,
			pendingJson: m.pendingJson,
		})),
	);
	// The pool's draws list runs in myTowers order; the shared tower list
	// needs the draw keyed by id (other players' towers draw 0 here — their
	// owners' caps price them, not the viewer's).
	const drawsByTower = new Map<number, number>(
		myTowers.map((m, i) => [m.id, myPool.draws[i]?.live ?? 0]),
	);

	const roster: Array<PlayerView> = [...cache.players.values()]
		.sort((a, b) => a.id - b.id)
		.map((p) => ({
			id: p.id,
			name: p.name,
			colour: p.colour,
			credits: p.credits,
			energyCap: p.energyCap,
			energyUsed: p.energyUsed,
			towerCap: p.towerCap,
			energyTier: p.energyTier,
			towerTier: p.towerTier,
		}));

	const towerViews: Array<TowerView> = towers.map((m) => {
		const owner = cache.players.get(m.owner);
		return {
			id: m.id,
			x: m.x,
			y: m.y,
			owner: m.owner,
			ownerName: owner?.name ?? `player ${m.owner}`,
			ownerColour: owner?.colour ?? "",
			mine: me !== undefined && m.owner === me.id,
			kills: m.kills,
			damage: m.damage,
			live: m.programJson.length > 0,
			staged: m.pendingJson.length > 0,
			draw: drawsByTower.get(m.id) ?? 0,
			label: labelOf(cache, m.id),
			node: m.currentNode,
		};
	});

	const nearest =
		cache.enemies.size === 0
			? null
			: Math.min(
					...[...cache.enemies.values()].map((e) => Math.hypot(e.x, e.y)),
				);

	let world: WorldView | null = null;
	if (w !== null) {
		world = {
			tick: num(w.tickNo),
			runStartTick: num(w.runStartTick),
			clock: clockText(num(w.tickNo), num(w.runStartTick)),
			phase: w.phase.tag === "Pregame" ? "pregame" : "running",
			wave: w.wave,
			highest: w.highestWave,
			run: num(w.runOrdinal),
			health: w.health,
			boss: cache.waveState?.boss ?? false,
			credits: me?.credits ?? null,
			incomePerMin: me ? income.perMinute(me.id) : null,
			energyLive: myPool.live,
			energyReserved: myPool.reserved,
			energyCap: me?.energyCap ?? 0,
			towers: myTowers.length,
			towerCap: me?.towerCap ?? 0,
			nextPlace: placeCost(myTowers.length),
			kills: num(w.kills),
			waveKills: w.waveKills,
			bountyLeft:
				me === undefined || cache.waveState === null
					? 0
					: Math.max(0, (cache.waveState.budget / 2) * w.rate - me.wavePaid),
			leaks: w.leaks,
			restarts: num(w.restarts),
			approach: nearest === null ? null : Math.round(nearest),
			budget: cache.waveState === null ? null : cache.waveState.budget,
			slots: cache.waveState === null ? 0 : cache.waveState.slots,
		};
	}

	const mind: MindView | null =
		w === null
			? null
			: {
					degraded: w.oracleDegraded,
					answers: [...cache.answers.values()]
						.sort((a, b) =>
							Number(
								b.createdAt.microsSinceUnixEpoch -
									a.createdAt.microsSinceUnixEpoch,
							),
						)
						.slice(0, 3)
						.map((a) => ({
							source: a.source,
							model: a.model,
							ageMs: Math.max(
								0,
								now - Number(a.createdAt.microsSinceUnixEpoch / 1000n),
							),
						})),
				};

	const tail = cache.feedRows().slice(-3).map(toRowData);

	const run = w === null ? 0 : num(w.runOrdinal);
	const splits: Array<SplitView> = [...cache.splits.values()]
		.filter((split) => num(split.run) === run)
		.sort((a, b) => a.wave - b.wave)
		.map((split) => ({
			wave: split.wave,
			clearTick: num(split.clearTick),
			restarts: num(split.restarts),
		}));

	const modifier: ModifierView | null =
		cache.waveState === null
			? null
			: {
					event: cache.waveState.modifier.event.tag,
					hpMult: cache.waveState.modifier.hpMult,
					speedMult: cache.waveState.modifier.speedMult,
					spawnMult: cache.waveState.modifier.spawnIntervalMult,
					elites: cache.waveState.modifier.elites,
				};

	return {
		world,
		splits,
		modifier,
		epochs: memory.epochs,
		sinceLastRead: memory.lastRead,
		mind,
		towers: towerViews,
		roster,
		you:
			me === undefined ? null : { id: me.id, name: me.name, colour: me.colour },
		ladders: viewer === undefined ? null : laddersOf(cache, viewer.playerId),
		feedTail: tail,
		stamp: stampOf({
			tick: w === null ? 0 : num(w.tickNo),
			runStartTick: w === null ? 0 : num(w.runStartTick),
			now,
			lastWorldAt: cache.lastWorldAt,
			lastTickChangeAt: cache.lastTickChangeAt,
			tickAgeMs:
				w === null
					? -1
					: now - Number(w.lastTickAt.microsSinceUnixEpoch / 1000n),
			reconnected: now - cache.reconnectedAt < 5000,
		}),
	};
}

export function toRowData(row: {
	id: bigint;
	tick: bigint;
	kind: string;
	actor?: number | bigint;
	text: string;
	details?: string;
}): FeedRowData {
	return {
		id: num(row.id),
		tick: num(row.tick),
		kind: row.kind,
		actor: row.actor === undefined ? 0 : num(row.actor),
		text: row.text,
		details: row.details ?? "",
	};
}

export function catalogData(
	cache: SessionCache,
	name: CatalogName,
	id: string | undefined,
): CatalogData {
	const rows = cache.catalog(name);
	const all = [...rows.entries()]
		.map(([key, json]) => ({ id: key, json }))
		.sort((a, b) => a.id.localeCompare(b.id));
	const filtered = id === undefined ? all : all.filter((row) => row.id === id);
	return {
		name,
		count: all.length,
		single: id !== undefined && filtered.length === 1,
		rows: filtered,
	};
}

/** The live and staged programs, per tower. The only read of a program
 *  the door offers; a harness taking over a world needs it (024 R3). */
export function programsData(cache: SessionCache): ReadonlyArray<TowerProgram> {
	return [...cache.towers.values()]
		.sort((a, b) => a.id - b.id)
		.map((m) => ({
			id: m.id,
			live: m.programJson.length > 0,
			staged: m.pendingJson.length > 0,
			program: m.programJson,
			pending: m.pendingJson,
		}));
}

export function boardData(cache: SessionCache): BoardData {
	const w = cache.world;
	return {
		tick: w === null ? 0 : num(w.tickNo),
		towers: [...cache.towers.values()]
			.sort((a, b) => a.id - b.id)
			.map((m) => ({
				id: m.id,
				x: m.x,
				y: m.y,
				staged: m.pendingJson.length > 0,
			})),
		enemies: [...cache.enemies.values()].map((e) => ({
			kind: e.kind,
			x: e.x,
			y: e.y,
		})),
		spawns: [...cache.waveSpawns.values()].map((s) => ({
			tick: s.tick,
			bearing: s.bearing,
		})),
		wave: w?.wave ?? 0,
		health: w?.health ?? 0,
	};
}
