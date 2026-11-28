// The supervisor (024 D9): any verb spawns the daemon when it is absent,
// under a per-origin lock so two callers never spawn two. The state file is
// the handshake; the token gates every route.

import { spawn } from "node:child_process";
import {
	closeSync,
	existsSync,
	openSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { request } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type DaemonState, ensureDir, type StatePaths } from "./memory.js";
import type { Origin } from "./origin.js";

export class DoorError extends Error {
	readonly exitCode: number;
	constructor(message: string, exitCode: number) {
		super(message);
		this.exitCode = exitCode;
	}
}

const HERE = dirname(fileURLToPath(import.meta.url));

export function readState(paths: StatePaths): DaemonState | null {
	if (!existsSync(paths.stateFile)) return null;
	try {
		const raw = readFileSync(paths.stateFile, "utf8").trim();
		if (raw.length === 0) return null;
		const parsed = JSON.parse(raw) as DaemonState;
		if (
			typeof parsed.port !== "number" ||
			typeof parsed.token !== "string" ||
			typeof parsed.pid !== "number"
		) {
			return null;
		}
		process.kill(parsed.pid, 0);
		return parsed;
	} catch {
		return null;
	}
}

function spawnDaemon(origin: Origin, paths: StatePaths): void {
	ensureDir(paths.dir);
	const log = openSync(paths.logFile, "a", 0o600);
	const child = spawn(process.execPath, [join(HERE, "daemon-main.js")], {
		detached: true,
		stdio: ["ignore", log, log],
		env: {
			...process.env,
			HTD_URL: origin.url,
			HTD_DB: origin.db,
		},
	});
	child.unref();
	closeSync(log);
}

const sleep = (ms: number): Promise<void> =>
	new Promise((resolve) => setTimeout(resolve, ms));

/** A spawner that was killed mid-spawn leaves the lock; a dead pid or a
 *  lock older than a minute is stale and removed. */
function clearStaleLock(paths: StatePaths): void {
	try {
		const pid = Number(readFileSync(paths.lockFile, "utf8"));
		process.kill(pid, 0);
	} catch (error) {
		const missing = (error as NodeJS.ErrnoException).code === "ESRCH";
		const malformed = (error as NodeJS.ErrnoException).code === "ENOENT";
		if (missing || malformed) {
			rmSync(paths.lockFile, { force: true });
			return;
		}
	}
	try {
		const age = Date.now() - statSync(paths.lockFile).mtimeMs;
		if (age > 60_000) rmSync(paths.lockFile, { force: true });
	} catch {
		// The lock vanished; the next open wins.
	}
}

async function withLock<T>(
	paths: StatePaths,
	fn: () => Promise<T>,
): Promise<T> {
	ensureDir(paths.dir);
	const deadline = Date.now() + 10_000;
	for (;;) {
		try {
			const fd = openSync(paths.lockFile, "wx", 0o600);
			writeFileSync(fd, String(process.pid));
			closeSync(fd);
			try {
				return await fn();
			} finally {
				rmSync(paths.lockFile, { force: true });
			}
		} catch (error) {
			clearStaleLock(paths);
			if (Date.now() >= deadline) throw error;
			await sleep(50);
		}
	}
}

/** The daemon state, spawning one when absent. */
export async function ensureDaemon(
	origin: Origin,
	paths: StatePaths,
): Promise<DaemonState> {
	const existing = readState(paths);
	if (existing !== null) return existing;
	return withLock(paths, async () => {
		const again = readState(paths);
		if (again !== null) return again;
		spawnDaemon(origin, paths);
		const deadline = Date.now() + 15_000;
		while (Date.now() < deadline) {
			const state = readState(paths);
			if (state !== null) return state;
			await sleep(50);
		}
		throw new DoorError(`the daemon did not come up; see ${paths.logFile}`, 2);
	});
}

export interface CallOptions {
	readonly origin: Origin;
	readonly paths: StatePaths;
	readonly route: string;
	readonly body?: unknown;
	readonly timeoutMs?: number;
}

export async function callJson<T>(options: CallOptions): Promise<T> {
	const state = await ensureDaemon(options.origin, options.paths);
	return new Promise<T>((resolve, reject) => {
		const payload =
			options.body === undefined ? "" : JSON.stringify(options.body);
		const req = request(
			{
				host: "127.0.0.1",
				port: state.port,
				path: options.route,
				method: "POST",
				headers: {
					authorization: `Bearer ${state.token}`,
					"content-type": "application/json",
					"content-length": Buffer.byteLength(payload),
				},
			},
			(res) => {
				const chunks: Array<Buffer> = [];
				res.on("data", (chunk: Buffer) => chunks.push(chunk));
				res.on("end", () => {
					const text = Buffer.concat(chunks).toString("utf8");
					if (res.statusCode !== 200) {
						let message = text;
						try {
							const parsed = JSON.parse(text) as { error?: string };
							message = parsed.error ?? text;
						} catch {
							// Keep the raw body.
						}
						reject(new DoorError(message, res.statusCode === 401 ? 3 : 2));
						return;
					}
					try {
						resolve(JSON.parse(text) as T);
					} catch (error) {
						reject(new DoorError(String(error), 2));
					}
				});
			},
		);
		req.on("error", (error) =>
			reject(new DoorError(`transport: ${error.message}`, 2)),
		);
		req.setTimeout(options.timeoutMs ?? 30_000, () => {
			req.destroy(new Error("request timed out"));
		});
		if (payload.length > 0) req.write(payload);
		req.end();
	});
}

/** The live watch stream: NDJSON rows, in arrival order. */
export async function watchStream(
	options: {
		readonly origin: Origin;
		readonly paths: StatePaths;
		readonly since: number;
	},
	onRow: (line: string) => void,
	onEnd: (error?: Error) => void,
): Promise<{ close: () => void }> {
	const state = await ensureDaemon(options.origin, options.paths);
	const req = request(
		{
			host: "127.0.0.1",
			port: state.port,
			path: `/watch?since=${options.since}`,
			method: "GET",
			headers: { authorization: `Bearer ${state.token}` },
		},
		(res) => {
			if (res.statusCode !== 200) {
				onEnd(new DoorError(`watch refused: ${res.statusCode}`, 2));
				return;
			}
			let buffer = "";
			res.setEncoding("utf8");
			res.on("data", (chunk: string) => {
				buffer += chunk;
				for (;;) {
					const nl = buffer.indexOf("\n");
					if (nl < 0) break;
					const line = buffer.slice(0, nl);
					buffer = buffer.slice(nl + 1);
					if (line.trim().length > 0) onRow(line);
				}
			});
			res.on("end", () => onEnd());
			res.on("error", (error) => onEnd(error));
		},
	);
	req.on("error", (error) => onEnd(error));
	req.end();
	return { close: () => req.destroy() };
}

export async function stopDaemon(paths: StatePaths): Promise<boolean> {
	const state = readState(paths);
	if (state === null) return false;
	try {
		process.kill(state.pid, "SIGTERM");
	} catch {
		return false;
	}
	const deadline = Date.now() + 5000;
	while (Date.now() < deadline) {
		if (readState(paths) === null) return true;
		await sleep(50);
	}
	return false;
}
