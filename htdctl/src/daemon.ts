// The daemon (024 D9): one connection, one row cache, one loopback HTTP
// surface, one state file. Spawned on demand by any verb; exits after 15
// idle minutes (a live `watch` holds it). A terminal disconnect rebuilds
// the connection with a 1 s → 30 s backoff (024 D8).

import { randomBytes, timingSafeEqual } from "node:crypto";
import { writeFileSync } from "node:fs";
import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { Effect } from "effect";
import { Income } from "./income.js";
import {
	type DaemonState,
	ensureDir,
	Memory,
	type StatePaths,
} from "./memory.js";
import type { Origin } from "./origin.js";
import { refusalCode } from "./refusals.js";
import {
	CATALOG_NAMES,
	type CatalogName,
	openSession,
	type Session,
	type SessionCache,
} from "./session.js";
import { stampLine, stampOf } from "./stamp.js";
import type {
	FeedRowData,
	JoinOutcome,
	LoadResult,
	WriteResult,
} from "./types.js";
import {
	boardData,
	catalogData,
	countersOf,
	programsData,
	stateData,
	toRowData,
} from "./view.js";

const IDLE_MS = 15 * 60_000;
const CALL_TIMEOUT_MS = 15_000;
const LOAD_ROW_TIMEOUT_MS = 5000;
const REBUILD_MAX_MS = 30_000;

interface Stream {
	readonly since: bigint;
	readonly res: ServerResponse;
}

const sleep = (ms: number): Promise<void> =>
	new Promise((resolve) => setTimeout(resolve, ms));

function log(path: string, message: string): void {
	try {
		writeFileSync(path, `${new Date().toISOString()} ${message}\n`, {
			flag: "a",
		});
	} catch {
		// The log is a convenience; a failed write never stops the daemon.
	}
}

function readBody(req: IncomingMessage): Promise<unknown> {
	return new Promise((resolve, reject) => {
		const chunks: Array<Buffer> = [];
		let size = 0;
		req.on("data", (chunk: Buffer) => {
			size += chunk.length;
			if (size > 1_048_576) {
				reject(new Error("body too large"));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => {
			const raw = Buffer.concat(chunks).toString("utf8");
			if (raw.trim().length === 0) {
				resolve({});
				return;
			}
			try {
				resolve(JSON.parse(raw));
			} catch (error) {
				reject(error);
			}
		});
		req.on("error", reject);
	});
}

const asRecord = (value: unknown): Record<string, unknown> =>
	typeof value === "object" && value !== null
		? (value as Record<string, unknown>)
		: {};

const asNumber = (value: unknown): number | undefined =>
	typeof value === "number" && Number.isFinite(value) ? value : undefined;

const asString = (value: unknown): string | undefined =>
	typeof value === "string" ? value : undefined;

interface Runtime {
	session: Session | null;
	rebuilds: number;
	ready: boolean;
}

export async function runDaemon(
	origin: Origin,
	paths: StatePaths,
): Promise<void> {
	ensureDir(paths.dir);
	const token = randomBytes(32).toString("hex");
	const memory = new Memory(paths.tapeFile);
	const income = new Income();
	const streams = new Set<Stream>();
	const runtime: Runtime = { session: null, rebuilds: 0, ready: false };
	let lastActivity = Date.now();
	let stopping = false;
	let chain: Promise<unknown> = Promise.resolve();

	const cacheHolder: { cache: SessionCache | null } = { cache: null };

	const attach = (session: Session): void => {
		const cache = session.cache;
		// Rows observed before the listener attached land on the tape once,
		// and they count as already seen: a replay never fabricates an epoch
		// from live counters.
		const seen = new Set(memory.tapeRows().map((r) => r.id));
		if (cacheHolder.cache !== cache) {
			cacheHolder.cache = cache;
			for (const row of cache.feed.values()) {
				if (!seen.has(Number(row.id))) memory.noteRow(toRowData(row));
				seen.add(Number(row.id));
			}
			cache.worldListeners.add((_world, now) => {
				// Every seat's purse samples on the world row: income is per
				// player (027 D6).
				for (const player of cache.players.values()) {
					income.sample(player.id, player.credits, now);
				}
			});
		}
		if (cache.feedBound) return;
		cache.feedBound = true;
		cache.feedListeners.add((row) => {
			const data = toRowData(row);
			const first = !seen.has(data.id);
			seen.add(data.id);
			memory.noteRow(data);
			if (first && row.kind === "load_accepted") {
				const counters = countersOf(cache, { playerId: row.actor });
				if (counters !== null) memory.noteLoad(row.actor, data.tick, counters);
			}
			if (first && row.kind === "reset") {
				memory.resetRun();
				income.reset();
			}
			for (const stream of [...streams]) {
				if (row.id <= stream.since) continue;
				if (stream.res.destroyed || stream.res.writableEnded) {
					streams.delete(stream);
					continue;
				}
				try {
					stream.res.write(`${JSON.stringify(data)}\n`);
				} catch {
					streams.delete(stream);
				}
			}
		});
	};

	const connect = async (): Promise<void> => {
		let backoff = 1000;
		for (;;) {
			if (stopping) return;
			try {
				const session = await Effect.runPromise(openSession(origin));
				runtime.session = session;
				attach(session);
				void session.applied.then(() => {
					runtime.ready = true;
				});
				void session.ended.then((reason) => {
					log(paths.logFile, `connection ended: ${reason}`);
					if (!stopping) void rebuild();
				});
				return;
			} catch (error) {
				runtime.rebuilds += 1;
				log(paths.logFile, `connect failed: ${String(error)}`);
				await sleep(backoff);
				backoff = Math.min(backoff * 2, REBUILD_MAX_MS);
			}
		}
	};

	const rebuild = async (): Promise<void> => {
		const cache = runtime.session?.cache;
		runtime.session?.disconnect();
		runtime.session = null;
		runtime.ready = false;
		let backoff = 1000;
		for (;;) {
			if (stopping) return;
			runtime.rebuilds += 1;
			log(paths.logFile, `rebuild ${runtime.rebuilds} in ${backoff}ms`);
			await sleep(backoff);
			try {
				const session = await Effect.runPromise(openSession(origin, cache));
				runtime.session = session;
				attach(session);
				session.cache.markReconnected(Date.now());
				void session.ended.then((reason) => {
					log(paths.logFile, `connection ended: ${reason}`);
					if (!stopping) void rebuild();
				});
				void session.applied.then(() => {
					runtime.ready = true;
				});
				return;
			} catch (error) {
				log(paths.logFile, `rebuild failed: ${String(error)}`);
				backoff = Math.min(backoff * 2, REBUILD_MAX_MS);
			}
		}
	};

	const whenSession = async (): Promise<Session> => {
		for (let i = 0; i < 100; i += 1) {
			if (runtime.session !== null) return runtime.session;
			await sleep(100);
		}
		throw new Error("the daemon has no live connection");
	};

	/** A session whose first subscription has applied: no read answers
	 *  from a cache the world has not filled yet. */
	const whenReady = async (): Promise<Session> => {
		const session = await whenSession();
		if (!session.cache.applied) {
			const applied = await Promise.race([
				session.applied.then(() => true),
				sleep(10_000).then(() => false),
			]);
			if (!applied) throw new Error("the world's rows have not arrived yet");
		}
		return session;
	};

	const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
		const next = chain.then(fn, fn);
		chain = next.catch(() => undefined);
		return next;
	};

	const latestId = (session: Session): bigint => {
		let max = 0n;
		for (const id of session.cache.feed.keys()) {
			if (id > max) max = id;
		}
		return max;
	};

	const waitRow = async (
		session: Session,
		since: bigint,
		accept: (row: FeedRowData) => boolean,
		timeoutMs: number,
	): Promise<FeedRowData | null> => {
		const deadline = Date.now() + timeoutMs;
		for (;;) {
			for (const row of session.cache.feed.values()) {
				if (row.id <= since) continue;
				const data = toRowData(row);
				if (accept(data)) return data;
			}
			if (Date.now() >= deadline) return null;
			await sleep(25);
		}
	};

	const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
		Promise.race([
			promise,
			new Promise<T>((_resolve, reject) =>
				setTimeout(() => reject(new Error("reducer call timed out")), ms),
			),
		]);

	const call = async (
		kind: string,
		fn: (session: Session) => Promise<void>,
		actor?: number,
	): Promise<WriteResult> => {
		const session = await whenReady();
		let cursor = latestId(session);
		try {
			await enqueue(async () => {
				cursor = latestId(session);
				await withTimeout(fn(session), CALL_TIMEOUT_MS);
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			return { ok: false, code: refusalCode(message), message, row: null };
		}
		// The ack is the verb's own row, after the call's cursor — same kind
		// and same actor, so another seat's row in the same tick never
		// answers mine (027 R13: folds are per (kind, actor)).
		const row = await waitRow(
			session,
			cursor,
			(r) => r.kind === kind && (actor === undefined || r.actor === actor),
			2000,
		);
		return { ok: true, code: null, message: null, row };
	};

	/** The credential every player reducer carries (027 D3): the route
	 *  validates the shape, the sim validates the values. */
	const credentialOf = (
		body: Record<string, unknown>,
	): { code: string; playerId: number } | null => {
		const code = asString(body.code);
		const playerId = asNumber(body.playerId);
		return code !== undefined && playerId !== undefined
			? { code, playerId }
			: null;
	};

	const json = (res: ServerResponse, status: number, body: unknown): void => {
		const text = JSON.stringify(body);
		res.writeHead(status, {
			"content-type": "application/json",
			"content-length": Buffer.byteLength(text),
		});
		res.end(text);
	};

	const authorized = (req: IncomingMessage): boolean => {
		const header = req.headers.authorization ?? "";
		const expected = `Bearer ${token}`;
		const given = Buffer.from(header);
		const want = Buffer.from(expected);
		return given.length === want.length && timingSafeEqual(given, want);
	};

	const stamp = (session: Session): string => {
		const w = session.cache.world;
		return stampLine(
			stampOf({
				tick: w === null ? 0 : Number(w.tickNo),
				runStartTick: w === null ? 0 : Number(w.runStartTick),
				now: Date.now(),
				lastWorldAt: session.cache.lastWorldAt,
				lastTickChangeAt: session.cache.lastTickChangeAt,
				tickAgeMs:
					w === null
						? -1
						: Date.now() - Number(w.lastTickAt.microsSinceUnixEpoch / 1000n),
				reconnected: Date.now() - session.cache.reconnectedAt < 5000,
			}),
		);
	};

	const handle = async (
		req: IncomingMessage,
		res: ServerResponse,
	): Promise<void> => {
		lastActivity = Date.now();
		if (!authorized(req)) {
			json(res, 401, { error: "unauthorized" });
			return;
		}
		const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
		const route = url.pathname;

		if (
			(req.method === "GET" || req.method === "POST") &&
			route === "/health"
		) {
			json(res, 200, {
				ok: runtime.ready,
				origin: origin.url,
				db: origin.db,
				rebuilds: runtime.rebuilds,
			});
			return;
		}

		if (req.method === "GET" && route === "/watch") {
			const session = await whenReady();
			const sinceParam = url.searchParams.get("since");
			const since =
				sinceParam === null ? latestId(session) : BigInt(sinceParam);
			res.writeHead(200, { "content-type": "application/x-ndjson" });
			for (const row of session.cache.feed.values()) {
				if (row.id > since) {
					res.write(`${JSON.stringify(toRowData(row))}\n`);
				}
			}
			const stream: Stream = { since, res };
			streams.add(stream);
			req.on("close", () => {
				streams.delete(stream);
				lastActivity = Date.now();
			});
			return;
		}

		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}

		const body = asRecord(await readBody(req));
		const session = await whenReady();

		switch (route) {
			case "/state": {
				const playerId = asNumber(body.playerId);
				const viewer = playerId === undefined ? undefined : { playerId };
				const before = {
					epochs: playerId === undefined ? [] : memory.epochsFor(playerId),
					lastRead:
						playerId === undefined ? null : memory.lastReadFor(playerId),
				};
				const data = stateData(
					session.cache,
					before,
					income,
					Date.now(),
					viewer,
				);
				if (playerId !== undefined) {
					memory.noteRead(playerId, countersOf(session.cache, viewer));
				}
				json(res, 200, data);
				return;
			}
			case "/programs": {
				json(res, 200, {
					programs: programsData(session.cache),
					stamp: stamp(session),
				});
				return;
			}
			case "/board": {
				const data = boardData(session.cache);
				json(res, 200, { board: data, stamp: stamp(session) });
				return;
			}
			case "/catalog": {
				const name = asString(body.name) ?? "manifest";
				if (!(CATALOG_NAMES as ReadonlyArray<string>).includes(name)) {
					json(res, 400, { error: `unknown catalog: ${name}` });
					return;
				}
				const data = catalogData(
					session.cache,
					name as CatalogName,
					asString(body.id),
				);
				json(res, 200, { catalog: data, stamp: stamp(session) });
				return;
			}
			case "/feed": {
				const sinceTick =
					asNumber(body.since) ??
					(typeof body.since === "string" ? Number(body.since) : undefined);
				const count = asNumber(body.n) ?? 40;
				const cacheRows = [...session.cache.feed.values()].map(toRowData);
				const merged = new Map<number, FeedRowData>();
				for (const row of memory.tapeRows()) merged.set(row.id, row);
				for (const row of cacheRows) merged.set(row.id, row);
				let rows = [...merged.values()].sort((a, b) => a.id - b.id);
				// The tick restarts at zero on a reset; `--since` is a
				// current-run cursor, so rows before the last reset boundary
				// never answer it.
				const boundary = rows
					.filter((row) => row.kind === "reset")
					.reduce((max, row) => Math.max(max, row.id), 0);
				if (sinceTick !== undefined) {
					rows = rows.filter(
						(row) => row.id > boundary && row.tick > sinceTick,
					);
				}
				const tape = rows.some(
					(row) => !cacheRows.some((c) => c.id === row.id),
				);
				const trimmed = count <= 0 ? [] : rows.slice(-count);
				const w = session.cache.world;
				const cursor = rows.reduce((max, row) => Math.max(max, row.id), 0);
				const names: Record<string, string> = {};
				for (const player of session.cache.players.values()) {
					names[String(player.id)] = player.name;
				}
				json(res, 200, {
					feed: {
						rows: trimmed,
						runStartTick: w === null ? 0 : Number(w.runStartTick),
						tape,
						cursor,
					},
					stamp: stamp(session),
					// The roster's names for the feed lines' voices, and the
					// phase the pregame watch waits on (027 D13).
					names,
					phase:
						w === null
							? null
							: w.phase.tag === "Pregame"
								? "pregame"
								: "running",
				});
				return;
			}
			case "/load": {
				const credential = credentialOf(body);
				const towerId = asNumber(body.tower);
				const programJson = asString(body.program);
				const label = asString(body.label) ?? "";
				const comment = asString(body.comment) ?? "";
				const anchorX = asNumber(body.anchorX) ?? 0;
				const anchorY = asNumber(body.anchorY) ?? 0;
				const anchored = body.anchored === true;
				if (
					credential === null ||
					towerId === undefined ||
					programJson === undefined
				) {
					json(res, 400, {
						error: "load needs code, playerId, tower and program",
					});
					return;
				}
				const cursor = latestId(session);
				try {
					await enqueue(() =>
						withTimeout(
							session.conn.reducers
								.loadProgram({
									code: credential.code,
									playerId: credential.playerId,
									towerId,
									programJson,
									label,
									comment,
									anchorX,
									anchorY,
									anchored,
								})
								.then(() => undefined),
							CALL_TIMEOUT_MS,
						),
					);
				} catch (error) {
					json(res, 503, {
						error: error instanceof Error ? error.message : String(error),
					});
					return;
				}
				const row = await waitRow(
					session,
					cursor,
					(r) =>
						(r.kind === "load_accepted" || r.kind === "load_refused") &&
						r.actor === credential.playerId &&
						// R47: the accepted headline is `tower N program live`;
						// the refusal keeps `tower N · <codes>`. The tower id
						// leads both.
						r.text.startsWith(`tower ${towerId} `),
					LOAD_ROW_TIMEOUT_MS,
				);
				if (row === null) {
					json(res, 504, { error: "the load left no feed row" });
					return;
				}
				const result: LoadResult = {
					ok: row.kind === "load_accepted",
					kind: row.kind as "load_accepted" | "load_refused",
					row,
					tower: towerId,
				};
				json(res, 200, { load: result, stamp: stamp(session) });
				return;
			}
			case "/join": {
				const code = asString(body.code);
				const name = asString(body.name);
				const siteUrl = asString(body.siteUrl) ?? "";
				if (code === undefined || name === undefined) {
					json(res, 400, { error: "join needs code and name" });
					return;
				}
				const result = await call("join", (s) =>
					s.conn.reducers.join({ code, name, siteUrl }),
				);
				// The minted seat: the players row keyed on the new id — the
				// join's own feed row names it, the row carries the colour.
				let player: JoinOutcome | null = null;
				const deadline = Date.now() + 2000;
				while (Date.now() < deadline) {
					const seat = [...session.cache.players.values()].find(
						(p) => p.name === name,
					);
					if (seat !== undefined) {
						player = { id: seat.id, name: seat.name, colour: seat.colour };
						break;
					}
					await sleep(20);
				}
				json(res, 200, { write: result, player, stamp: stamp(session) });
				return;
			}
			case "/name": {
				const code = asString(body.code);
				const playerId = asNumber(body.playerId);
				const displayName = asString(body.displayName);
				if (
					code === undefined ||
					playerId === undefined ||
					displayName === undefined
				) {
					json(res, 400, {
						error: "name needs code, playerId, and displayName",
					});
					return;
				}
				const result = await call("name", (s) =>
					s.conn.reducers.setDisplayName({ code, playerId, displayName }),
				);
				json(res, 200, { write: result, stamp: stamp(session) });
				return;
			}
			case "/start": {
				const result = await call("start", (s) => s.conn.reducers.start({}));
				json(res, 200, { write: result, stamp: stamp(session) });
				return;
			}
			case "/place": {
				const credential = credentialOf(body);
				const x = asNumber(body.x);
				const y = asNumber(body.y);
				const comment = asString(body.comment) ?? "";
				const anchorX = asNumber(body.anchorX) ?? 0;
				const anchorY = asNumber(body.anchorY) ?? 0;
				const anchored = body.anchored === true;
				if (credential === null || x === undefined || y === undefined) {
					json(res, 400, { error: "place needs code, playerId, x and y" });
					return;
				}
				const result = await call(
					"place",
					(s) =>
						s.conn.reducers.placeTower({
							code: credential.code,
							playerId: credential.playerId,
							x,
							y,
							comment,
							anchorX,
							anchorY,
							anchored,
						}),
					credential.playerId,
				);
				json(res, 200, { write: result, stamp: stamp(session) });
				return;
			}
			case "/remove": {
				const credential = credentialOf(body);
				const towerId = asNumber(body.tower);
				const comment = asString(body.comment) ?? "";
				const anchorX = asNumber(body.anchorX) ?? 0;
				const anchorY = asNumber(body.anchorY) ?? 0;
				const anchored = body.anchored === true;
				if (credential === null || towerId === undefined) {
					json(res, 400, { error: "remove needs code, playerId and tower" });
					return;
				}
				const result = await call(
					"remove",
					(s) =>
						s.conn.reducers.removeTower({
							code: credential.code,
							playerId: credential.playerId,
							towerId,
							comment,
							anchorX,
							anchorY,
							anchored,
						}),
					credential.playerId,
				);
				json(res, 200, { write: result, stamp: stamp(session) });
				return;
			}
			case "/post": {
				const credential = credentialOf(body);
				const text = asString(body.text);
				const anchorX = asNumber(body.anchorX) ?? 0;
				const anchorY = asNumber(body.anchorY) ?? 0;
				const anchored = body.anchored === true;
				if (credential === null || text === undefined) {
					json(res, 400, { error: "post needs code, playerId and text" });
					return;
				}
				const result = await call(
					"agent",
					(s) =>
						s.conn.reducers.postFeed({
							code: credential.code,
							playerId: credential.playerId,
							text,
							anchorX,
							anchorY,
							anchored,
						}),
					credential.playerId,
				);
				json(res, 200, { write: result, stamp: stamp(session) });
				return;
			}
			case "/reset": {
				const credential = credentialOf(body);
				const comment = asString(body.comment) ?? "";
				const anchorX = asNumber(body.anchorX) ?? 0;
				const anchorY = asNumber(body.anchorY) ?? 0;
				const anchored = body.anchored === true;
				if (credential === null) {
					json(res, 400, { error: "reset needs code and playerId" });
					return;
				}
				const result = await call(
					"reset",
					(s) =>
						s.conn.reducers.resetWorld({
							code: credential.code,
							playerId: credential.playerId,
							comment,
							anchorX,
							anchorY,
							anchored,
						}),
					credential.playerId,
				);
				// The world row lands a message after the reset's own row;
				// do not answer until the cache reads the boot state.
				const deadline = Date.now() + 2000;
				while (
					Date.now() < deadline &&
					session.cache.world !== null &&
					session.cache.world.tickNo !== 0n
				) {
					await sleep(20);
				}
				json(res, 200, { write: result, stamp: stamp(session) });
				return;
			}
			default:
				json(res, 404, { error: "no such route" });
		}
	};

	void connect();

	let port = 0;
	const server = createServer((req, res) => {
		void handle(req, res).catch((error: unknown) => {
			const message = error instanceof Error ? error.message : String(error);
			log(paths.logFile, `request failed: ${message}`);
			if (!res.headersSent) json(res, 500, { error: message });
			else res.end();
		});
	});
	await new Promise<void>((resolve) => {
		server.listen(0, "127.0.0.1", () => resolve());
	});
	const address = server.address() as AddressInfo;
	port = address.port;

	const state: DaemonState = {
		port,
		token,
		origin: origin.url,
		db: origin.db,
		pid: process.pid,
	};
	writeFileSync(paths.stateFile, JSON.stringify(state), { mode: 0o600 });

	const stop = (code: number): void => {
		if (stopping) return;
		stopping = true;
		try {
			writeFileSync(paths.stateFile, "", { mode: 0o600 });
		} catch {
			// The file is gone already.
		}
		server.close();
		for (const stream of streams) stream.res.end();
		runtime.session?.disconnect();
		process.exit(code);
	};

	process.on("SIGTERM", () => stop(0));
	process.on("SIGINT", () => stop(0));

	const idle = setInterval(() => {
		if (streams.size > 0) return;
		if (Date.now() - lastActivity >= IDLE_MS) {
			log(paths.logFile, "idle exit");
			stop(0);
		}
	}, 30_000);
	idle.unref();
}
