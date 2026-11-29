// The watch (024 D13's cursor, 027 D13's wait): it blocks while the world
// is in pregame — one line says so — and streams once the game runs. The
// daemon's feed cursor and tape semantics are untouched: the poll is the
// same `/feed` read every verb makes; only the stream's start moves.

import { callJson, watchStream } from "./client.js";
import type { StatePaths } from "./memory.js";
import type { Origin } from "./origin.js";
import { feedLine, WATCH_WAIT_LINE } from "./render.js";
import { stampLine } from "./stamp.js";
import type { FeedData, FeedRowData, StateData } from "./types.js";

export interface WatchOptions {
	readonly origin: Origin;
	readonly paths: StatePaths;
	readonly until?: string;
	readonly durationMs: number | null;
	/** The reader's own id, for the feed lines' voices. */
	readonly me?: number;
	readonly print: (text: string) => void;
	readonly stderr: (text: string) => void;
	/** The process exit (injected: the tests record instead). */
	readonly exit: (code: number) => void;
}

interface FeedEnvelope {
	readonly feed: FeedData & { cursor?: number };
	readonly stamp: string;
	readonly names?: Record<string, string>;
	readonly phase?: "pregame" | "running" | null;
}

const POLL_MS = 500;
/** The rows the pregame wait keeps in hand. The wait consumes them and
 *  the stream opens after them, so an `--until` row that arrives during
 *  the wait -- the start row, say -- is still seen. */
const SEEN_WINDOW = 200;

const sleep = (ms: number): Promise<void> => {
	const { promise, resolve } = Promise.withResolvers<void>();
	setTimeout(resolve, ms);
	return promise;
};

export async function runWatch(options: WatchOptions): Promise<number> {
	const { origin, paths, print, stderr } = options;
	const call = <T>(route: string, body?: unknown): Promise<T> =>
		callJson<T>({ origin, paths, route, body });

	// The pregame wait: the same read answers the cursor and the phase, so
	// the stream opens at the first row the run itself emits. A `--for`
	// bounds the whole watch, the wait included.
	//
	// The wait asks for the recent rows rather than none: it consumes
	// them, and the stream it opens afterwards starts after them. So an
	// `--until` row that arrived while we waited -- the start row, say --
	// has to be honored here, or the wait never ends.
	let envelope = await call<FeedEnvelope>("/feed", { n: SEEN_WINDOW });
	let waitPrinted = false;
	const deadline =
		options.durationMs === null ? null : Date.now() + options.durationMs;
	while ((envelope.phase ?? null) !== "running") {
		if (deadline !== null && Date.now() >= deadline) {
			if (options.until !== undefined) {
				print(`--until ${options.until} not seen in the watch window`);
			}
			return options.until === undefined ? 0 : 1;
		}
		if (!waitPrinted) {
			print(WATCH_WAIT_LINE);
			waitPrinted = true;
		}
		await sleep(POLL_MS);
		envelope = await call<FeedEnvelope>("/feed", { n: SEEN_WINDOW });
	}

	const until = options.until;
	const startTick = envelope.feed.runStartTick;
	const names = envelope.names;
	const me = options.me;

	// The watch's last read carries the stamp like every other verb: the
	// tick and age the agent resumes from.
	const exitWithStamp = (code: number): void => {
		void (async () => {
			try {
				const data = await call<StateData>("/state");
				print(stampLine(data.stamp));
			} catch {
				// The read failed; the exit code carries it.
			}
			// Drain stdout: process.exit would drop the rows in flight.
			process.stdout.write("", () => options.exit(code));
		})();
	};

	// The rows the wait consumed: the stream opens after them, so the
	// `--until` row that arrived while we waited fires here. Without it the
	// seat's agent waits for a start row the stream can never carry -- the
	// live defect this fixes: the agent hung in the watch and never played.
	if (until !== undefined) {
		for (const row of envelope.feed.rows) {
			if (row.kind !== until) continue;
			print(feedLine(row, startTick, me, names));
			exitWithStamp(0);
			return 0;
		}
	}

	let timer: NodeJS.Timeout | undefined;
	let closing = false;
	const finish = (code: number): void => {
		if (closing) return;
		closing = true;
		clearTimeout(timer);
		stream.close();
		exitWithStamp(code);
	};
	const stream = await watchStream(
		{ origin, paths, since: envelope.feed.cursor ?? 0 },
		(line) => {
			try {
				const row = JSON.parse(line) as FeedRowData;
				print(feedLine(row, startTick, me, names));
				if (until !== undefined && row.kind === until) finish(0);
			} catch (error) {
				stderr(
					`watch row skipped: ${error instanceof Error ? error.message : String(error)}\n`,
				);
			}
		},
		(error) => {
			if (error instanceof Error) print(`stream lost: ${error.message}`);
			finish(error === undefined ? 0 : 3);
		},
	);
	if (deadline !== null) {
		const remaining = Math.max(0, deadline - Date.now());
		timer = setTimeout(() => {
			if (until !== undefined) {
				print(`--until ${until} not seen in the watch window`);
			}
			finish(until === undefined ? 0 : 1);
		}, remaining);
	}
	const stop = (): void => finish(0);
	process.on("SIGINT", stop);
	process.on("SIGTERM", stop);
	await new Promise<void>(() => undefined);
	return 0;
}
