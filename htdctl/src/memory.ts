// The daemon's memory (024 D12): the feed tape, the load epochs, and the
// counters of the previous state read. The tape is reach past the sim's
// 256-row ring, never a second feed.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type Origin, originKey } from "./origin.js";
import type { Counters, Epoch, FeedRowData } from "./types.js";

export interface StatePaths {
	readonly dir: string;
	readonly stateFile: string;
	readonly logFile: string;
	readonly tapeFile: string;
	readonly lockFile: string;
}

export function statePaths(
	origin: Origin,
	env: Readonly<Record<string, string | undefined>>,
): StatePaths {
	const base =
		env.XDG_STATE_HOME ?? join(env.HOME ?? homedir(), ".local", "state");
	const dir = join(base, "htdctl");
	const key = originKey(origin);
	return {
		dir,
		stateFile: join(dir, `${key}.json`),
		logFile: join(dir, `${key}.log`),
		tapeFile: join(dir, `${key}.feed.jsonl`),
		lockFile: join(dir, `${key}.lock`),
	};
}

export interface DaemonState {
	readonly port: number;
	readonly token: string;
	readonly origin: string;
	readonly db: string;
	readonly pid: number;
}

export function ensureDir(dir: string): void {
	mkdirSync(dir, { recursive: true, mode: 0o700 });
}

export class Memory {
	readonly epochs: Array<Epoch> = [];
	lastRead: Counters | null = null;
	private readonly tapePath: string;
	private readonly rows = new Map<number, FeedRowData>();

	constructor(tapePath: string) {
		this.tapePath = tapePath;
		if (existsSync(tapePath)) {
			for (const line of readFileSync(tapePath, "utf8").split("\n")) {
				if (line.trim().length === 0) continue;
				try {
					const row = JSON.parse(line) as FeedRowData;
					this.rows.set(row.id, row);
				} catch {
					// A torn line is a torn line; the next append rewrites one.
				}
			}
		}
	}

	noteRow(row: FeedRowData): void {
		this.rows.set(row.id, row);
		ensureDir(dirname(this.tapePath));
		appendFileSync(this.tapePath, `${JSON.stringify(row)}\n`);
	}

	tapeRows(): ReadonlyArray<FeedRowData> {
		return [...this.rows.values()].sort((a, b) => a.id - b.id);
	}

	/** A reset starts the run boundary: the epochs and the last read belong
	 *  to the old run. */
	resetRun(): void {
		this.epochs.length = 0;
		this.lastRead = null;
	}

	noteLoad(tick: number, counters: Counters): void {
		this.epochs.push({ tick, counters });
		while (this.epochs.length > 8) this.epochs.shift();
	}

	noteRead(counters: Counters | null): void {
		this.lastRead = counters;
	}
}
