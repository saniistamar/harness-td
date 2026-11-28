// The world behind the door: one SDK connection, one row cache, one feed
// cursor. The cache outlives a connection rebuild (024 D8): every
// world-scoped row keys on the tower's database identity, so a fresh
// anonymous connection sees the same world.

import { Effect } from "effect";
import { DbConnection, tables } from "./module_bindings/index.js";
import type {
	Beam,
	DecideAnswer,
	Enemy,
	FeedRow,
	Player,
	Projectile,
	Run,
	Tower,
	WaveSpawn,
	WaveSplit,
	WaveState,
	World,
} from "./module_bindings/types.js";
import type { Origin } from "./origin.js";

const ALL_TABLES = [
	tables.worlds,
	tables.players,
	tables.waveStates,
	tables.runs,
	tables.waveSplits,
	tables.feed,
	tables.towers,
	tables.enemies,
	tables.catalogEconomy,
	tables.catalogEnemies,
	tables.catalogBosses,
	tables.catalogManifest,
	tables.catalogNodes,
	tables.catalogScorecard,
	tables.catalogSquads,
	tables.catalogTechTree,
	tables.catalogWaves,
	tables.catalogWeapons,
	tables.waveSpawns,
	tables.decideAnswers,
];

export const CATALOG_NAMES = [
	"manifest",
	"enemies",
	"bosses",
	"squads",
	"weapons",
	"nodes",
	"tech",
	"waves",
	"economy",
	"scorecard",
] as const;

export type CatalogName = (typeof CATALOG_NAMES)[number];

interface CatalogRow {
	readonly id: string;
	readonly json: string;
}

interface CatalogTable {
	onInsert(cb: (ctx: unknown, row: CatalogRow) => void): void;
	onUpdate(cb: (ctx: unknown, old: CatalogRow, row: CatalogRow) => void): void;
	onDelete(cb: (ctx: unknown, row: CatalogRow) => void): void;
}

export class SessionCache {
	world: World | null = null;
	/** The roster (027 D6): every seat's id, name, colour, purse, caps. */
	readonly players = new Map<number, Player>();
	waveState: WaveState | null = null;
	run: Run | null = null;
	readonly splits = new Map<number, WaveSplit>();
	readonly towers = new Map<number, Tower>();
	readonly enemies = new Map<bigint, Enemy>();
	readonly projectiles = new Map<bigint, Projectile>();
	readonly beams = new Map<bigint, Beam>();
	readonly feed = new Map<bigint, FeedRow>();
	readonly waveSpawns = new Map<bigint, WaveSpawn>();
	readonly answers = new Map<bigint, DecideAnswer>();
	readonly catalogs = new Map<CatalogName, Map<string, string>>();

	applied = false;
	lastWorldAt = 0;
	lastTickChangeAt = 0;
	reconnects = 0;
	/** When the last rebuild connected (ms); the stamp's tone is recent. */
	reconnectedAt = 0;
	/** The feed listener binds once per cache, across rebuilds. */
	feedBound = false;

	/** Feed row observers (the daemon's tape and live watch streams). */
	readonly feedListeners = new Set<(row: FeedRow, fresh: boolean) => void>();
	/** World row observers (the daemon's income window). */
	readonly worldListeners = new Set<(row: World, now: number) => void>();

	private lastTick: bigint | undefined = undefined;

	markReconnected(now: number): void {
		this.reconnects += 1;
		this.reconnectedAt = now;
	}

	touchWorld(now: number): void {
		const tick = this.world?.tickNo;
		if (tick !== undefined && tick !== this.lastTick) {
			this.lastTick = tick;
			this.lastTickChangeAt = now;
		}
		this.lastWorldAt = now;
		if (this.world !== null) {
			for (const listener of this.worldListeners) listener(this.world, now);
		}
	}

	/** Rows in arrival order: the id is the clock across a reset (the tick
	 *  restarts at zero, the id never does). */
	feedRows(): Array<FeedRow> {
		return [...this.feed.values()].sort((a, b) => Number(a.id - b.id));
	}

	latestRow(kind: string): FeedRow | undefined {
		let best: FeedRow | undefined;
		for (const row of this.feed.values()) {
			if (row.kind !== kind) continue;
			if (best === undefined || row.id > best.id) best = row;
		}
		return best;
	}

	catalog(name: CatalogName): ReadonlyMap<string, string> {
		let rows = this.catalogs.get(name);
		if (rows === undefined) {
			rows = new Map<string, string>();
			this.catalogs.set(name, rows);
		}
		return rows;
	}

	setCatalog(name: CatalogName, row: CatalogRow): void {
		let rows = this.catalogs.get(name);
		if (rows === undefined) {
			rows = new Map<string, string>();
			this.catalogs.set(name, rows);
		}
		rows.set(row.id, row.json);
	}

	removeCatalog(name: CatalogName, id: string): void {
		this.catalogs.get(name)?.delete(id);
	}
}

function bindRows(conn: DbConnection, cache: SessionCache): void {
	const now = (): number => Date.now();
	const world = (row: World): void => {
		cache.world = row;
		cache.touchWorld(now());
	};
	conn.db.worlds.onInsert((_c, row) => world(row));
	conn.db.worlds.onUpdate((_c, _old, row) => world(row));
	conn.db.players.onInsert((_c, row) => {
		cache.players.set(row.id, row);
	});
	conn.db.players.onUpdate((_c, _old, row) => {
		cache.players.set(row.id, row);
	});
	conn.db.players.onDelete((_c, row) => {
		cache.players.delete(row.id);
	});
	conn.db.waveStates.onInsert((_c, row) => {
		cache.waveState = row;
	});
	conn.db.waveStates.onUpdate((_c, _old, row) => {
		cache.waveState = row;
	});
	conn.db.runs.onInsert((_c, row) => {
		cache.run = row;
	});
	conn.db.runs.onUpdate((_c, _old, row) => {
		cache.run = row;
	});
	conn.db.waveSplits.onInsert((_c, row) => {
		cache.splits.set(Number(row.id), row);
	});
	conn.db.waveSplits.onUpdate((_c, _old, row) => {
		cache.splits.set(Number(row.id), row);
	});
	conn.db.towers.onInsert((_c, row) => {
		cache.towers.set(row.id, row);
	});
	conn.db.towers.onUpdate((_c, _old, row) => {
		cache.towers.set(row.id, row);
	});
	conn.db.towers.onDelete((_c, row) => {
		cache.towers.delete(row.id);
	});
	conn.db.enemies.onInsert((_c, row) => {
		cache.enemies.set(row.id, row);
	});
	conn.db.enemies.onUpdate((_c, _old, row) => {
		cache.enemies.set(row.id, row);
	});
	conn.db.enemies.onDelete((_c, row) => {
		cache.enemies.delete(row.id);
	});
	conn.db.projectiles.onInsert((_c, row) => {
		cache.projectiles.set(row.id, row);
	});
	conn.db.projectiles.onUpdate((_c, _old, row) => {
		cache.projectiles.set(row.id, row);
	});
	conn.db.projectiles.onDelete((_c, row) => {
		cache.projectiles.delete(row.id);
	});
	conn.db.beams.onInsert((_c, row) => {
		cache.beams.set(row.id, row);
	});
	conn.db.beams.onDelete((_c, row) => {
		cache.beams.delete(row.id);
	});
	conn.db.waveSpawns.onInsert((_c, row) => {
		cache.waveSpawns.set(row.id, row);
	});
	conn.db.decideAnswers.onInsert((_c, row) => {
		cache.answers.set(row.id, row);
	});

	const emitFeed = (row: FeedRow, fresh: boolean): void => {
		cache.feed.set(row.id, row);
		for (const listener of cache.feedListeners) listener(row, fresh);
	};
	conn.db.feed.onInsert((_c, row) => emitFeed(row, true));
	conn.db.feed.onUpdate((_c, _old, row) => emitFeed(row, false));

	const manifest = conn.db.catalogManifest as unknown as CatalogTable;
	manifest.onInsert((_c, row) => cache.setCatalog("manifest", row));
	manifest.onUpdate((_c, _old, row) => cache.setCatalog("manifest", row));
	manifest.onDelete((_c, row) => cache.removeCatalog("manifest", row.id));
	const enemies = conn.db.catalogEnemies as unknown as CatalogTable;
	enemies.onInsert((_c, row) => cache.setCatalog("enemies", row));
	enemies.onUpdate((_c, _old, row) => cache.setCatalog("enemies", row));
	enemies.onDelete((_c, row) => cache.removeCatalog("enemies", row.id));
	const bosses = conn.db.catalogBosses as unknown as CatalogTable;
	bosses.onInsert((_c, row) => cache.setCatalog("bosses", row));
	bosses.onUpdate((_c, _old, row) => cache.setCatalog("bosses", row));
	bosses.onDelete((_c, row) => cache.removeCatalog("bosses", row.id));
	const squads = conn.db.catalogSquads as unknown as CatalogTable;
	squads.onInsert((_c, row) => cache.setCatalog("squads", row));
	squads.onUpdate((_c, _old, row) => cache.setCatalog("squads", row));
	squads.onDelete((_c, row) => cache.removeCatalog("squads", row.id));
	const weapons = conn.db.catalogWeapons as unknown as CatalogTable;
	weapons.onInsert((_c, row) => cache.setCatalog("weapons", row));
	weapons.onUpdate((_c, _old, row) => cache.setCatalog("weapons", row));
	weapons.onDelete((_c, row) => cache.removeCatalog("weapons", row.id));
	const nodes = conn.db.catalogNodes as unknown as CatalogTable;
	nodes.onInsert((_c, row) => cache.setCatalog("nodes", row));
	nodes.onUpdate((_c, _old, row) => cache.setCatalog("nodes", row));
	nodes.onDelete((_c, row) => cache.removeCatalog("nodes", row.id));
	const tech = conn.db.catalogTechTree as unknown as CatalogTable;
	tech.onInsert((_c, row) => cache.setCatalog("tech", row));
	tech.onUpdate((_c, _old, row) => cache.setCatalog("tech", row));
	tech.onDelete((_c, row) => cache.removeCatalog("tech", row.id));
	const waves = conn.db.catalogWaves as unknown as CatalogTable;
	waves.onInsert((_c, row) => cache.setCatalog("waves", row));
	waves.onUpdate((_c, _old, row) => cache.setCatalog("waves", row));
	waves.onDelete((_c, row) => cache.removeCatalog("waves", row.id));
	const economy = conn.db.catalogEconomy as unknown as CatalogTable;
	economy.onInsert((_c, row) => cache.setCatalog("economy", row));
	economy.onUpdate((_c, _old, row) => cache.setCatalog("economy", row));
	economy.onDelete((_c, row) => cache.removeCatalog("economy", row.id));
	const scorecard = conn.db.catalogScorecard as unknown as CatalogTable;
	scorecard.onInsert((_c, row) => cache.setCatalog("scorecard", row));
	scorecard.onUpdate((_c, _old, row) => cache.setCatalog("scorecard", row));
	scorecard.onDelete((_c, row) => cache.removeCatalog("scorecard", row.id));
}

export class Session {
	readonly origin: Origin;
	readonly cache: SessionCache;
	readonly conn: DbConnection;
	readonly identity: string;
	/** Resolves when the first subscription applies. */
	readonly applied: Promise<void>;
	private readonly appliedResolve: () => void;
	/** Resolves with the reason when the SDK gives up for good. */
	readonly ended: Promise<string>;
	private readonly endedResolve: (reason: string) => void;

	constructor(
		origin: Origin,
		cache: SessionCache,
		conn: DbConnection,
		identity: string,
	) {
		this.origin = origin;
		this.cache = cache;
		this.conn = conn;
		this.identity = identity;
		const applied = Promise.withResolvers<void>();
		this.applied = applied.promise;
		this.appliedResolve = applied.resolve;
		const ended = Promise.withResolvers<string>();
		this.ended = ended.promise;
		this.endedResolve = ended.resolve;
	}

	markApplied(): void {
		this.cache.applied = true;
		this.appliedResolve();
	}

	end(reason: string): void {
		this.endedResolve(reason);
	}

	disconnect(): void {
		this.conn.disconnect();
	}
}

/** Connect anonymously (024 D8). The retry policy is the daemon's. */
export function openSession(
	origin: Origin,
	cache = new SessionCache(),
): Effect.Effect<Session, Error> {
	return Effect.callback<Session, Error>((resume) => {
		let settled = false;
		let session: Session | undefined;
		const conn = DbConnection.builder()
			.withUri(origin.url)
			.withDatabaseName(origin.db)
			.withAutomaticReconnect()
			.onConnect((connection, identity) => {
				session = new Session(
					origin,
					cache,
					connection,
					identity.toHexString(),
				);
				conn
					.subscriptionBuilder()
					.onApplied(() => session?.markApplied())
					.subscribe(ALL_TABLES);
				if (settled) return;
				settled = true;
				resume(Effect.succeed(session));
			})
			.onConnectError((_connection, error, nextAttempt) => {
				if (settled || nextAttempt !== undefined) return;
				settled = true;
				resume(
					Effect.fail(
						new Error(`cannot reach ${origin.url}: ${error.message}`),
					),
				);
			})
			.onAutomaticReconnect(() => {
				cache.markReconnected(Date.now());
			})
			.onDisconnect((_connection, error, nextAttempt) => {
				if (nextAttempt !== undefined) return;
				session?.end(error?.message ?? "connection closed");
			})
			.build();
		bindRows(conn, cache);
	});
}
