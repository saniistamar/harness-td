// The world as the door shows it: cache rows in, plain data out. Every
// number here is a row value or a projection over authored data — nothing is
// invented. The stamp is the daemon's, computed at the read.

import { energyPool, moduleCapOf, placeCost } from "./energy.js";
import type { IncomeTracker } from "./income.js";
import type { CatalogName, SessionCache } from "./session.js";
import { clockText, stampOf } from "./stamp.js";
import type {
	BoardData,
	CatalogData,
	Counters,
	Epoch,
	JournalRowData,
	MindView,
	ModifierView,
	ModuleProgram,
	ModuleView,
	SplitView,
	StateData,
	WorldView,
} from "./types.js";

export interface MemoryView {
	readonly epochs: ReadonlyArray<Epoch>;
	readonly lastRead: Counters | null;
}

const num = (value: bigint | number): number => Number(value);

export function countersOf(cache: SessionCache): Counters | null {
	const w = cache.world;
	if (w === null) return null;
	return {
		wave: w.wave,
		kills: num(w.kills),
		leaks: w.leaks,
		integrity: w.integrity,
		resource: w.resource,
	};
}

/** The module's program label from its latest load row, if any. */
function labelOf(cache: SessionCache, moduleId: number): string | null {
	let best: { id: bigint; text: string; kind: string } | undefined;
	for (const row of cache.journal.values()) {
		if (row.kind !== "load_accepted" && row.kind !== "load_refused") continue;
		if (!row.text.startsWith(`module ${moduleId} · `)) continue;
		if (best === undefined || row.id > best.id) {
			best = { id: row.id, text: row.text, kind: row.kind };
		}
	}
	if (best === undefined) return null;
	const parts = best.text.split(" · ");
	return parts[1] ?? null;
}

export function stateData(
	cache: SessionCache,
	memory: MemoryView,
	income: IncomeTracker,
	now: number,
): StateData {
	const w = cache.world;
	const modules = [...cache.modules.values()].sort((a, b) => a.id - b.id);
	const pool = energyPool(
		modules.map((m) => ({
			programJson: m.programJson,
			pendingJson: m.pendingJson,
		})),
		w?.ownedTechs ?? [],
	);
	const moduleViews: Array<ModuleView> = modules.map((m, i) => ({
		id: m.id,
		x: m.x,
		y: m.y,
		live: m.programJson.length > 0,
		staged: m.pendingJson.length > 0,
		draw: pool.draws[i]?.live ?? 0,
		label: labelOf(cache, m.id),
		node: m.currentNode,
	}));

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
			wave: w.wave,
			highest: w.highestWave,
			run: num(w.runOrdinal),
			integrity: w.integrity,
			resource: w.resource,
			incomePerMin: income.perMinute(),
			energyLive: pool.live,
			energyReserved: pool.reserved,
			energyCap: pool.cap,
			modules: modules.length,
			moduleCap: moduleCapOf(w.ownedTechs),
			nextPlace: placeCost(modules.length),
			kills: num(w.kills),
			waveKills: w.waveKills,
			bountyLeft:
				cache.waveState === null
					? 0
					: Math.max(0, cache.waveState.budget / 2 - w.waveBountyPaid),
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

	const tail = cache.journalRows().slice(-3).map(toRowData);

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
		epochs: memory.epochs.slice(-2),
		sinceLastRead: memory.lastRead,
		mind,
		modules: moduleViews,
		tree: {
			owned: w?.ownedTechs ?? [],
			earnedNodes: w?.ownedTechs.length ?? 0,
			totalNodes: cache.catalog("tech").size,
		},
		journalTail: tail,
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
	text: string;
}): JournalRowData {
	return {
		id: num(row.id),
		tick: num(row.tick),
		kind: row.kind,
		text: row.text,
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

/** The live and staged programs, per module. The only read of a program
 *  the door offers; a harness taking over a world needs it (024 R3). */
export function programsData(
	cache: SessionCache,
): ReadonlyArray<ModuleProgram> {
	return [...cache.modules.values()]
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
		modules: [...cache.modules.values()]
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
		integrity: w?.integrity ?? 0,
		resource: w?.resource ?? 0,
	};
}
