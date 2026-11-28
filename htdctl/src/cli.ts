#!/usr/bin/env node
// htdctl — the player's door (024 D1). Ten verbs plus the daemon, one
// output contract: every
// output ends with the stamp; exit 0 done, 1 refused or unmet, 2 usage or
// transport, 3 daemon lost.

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import {
	callJson,
	DoorError,
	readState,
	stopDaemon,
	watchStream,
} from "./client.js";
import { statePaths } from "./memory.js";
import { stampLine } from "./stamp.js";
import { resolveOrigin } from "./origin.js";
import {
	journalLine,
	renderBoard,
	renderCatalog,
	renderJournal,
	renderPrograms,
	renderState,
} from "./render.js";
import type {
	BoardData,
	CatalogData,
	JournalData,
	JournalRowData,
	LoadResult,
	StateData,
	WriteResult,
} from "./types.js";

const HELP = `htdctl — play harness-td through its public /stdb door.

Usage: htdctl <verb> [args] [--url <base>] [--db <name>]

Verbs:
  state [--board] [--programs]
                            counters, roster, tree, splits, modifier, last
                            rows (and the arena, or the module programs)
  catalog [<name> [<id>]]   the authored catalogs: manifest, enemies, squads,
                            weapons, nodes, tech, waves, economy, scorecard
  journal [<n>] [--since <tick>]
  load <module> <file>      stage a program; the outcome is a journal row
  place <x> <y>
  remove <module>
  buy <node>
  post <text>
  reset confirm             restore the boot state (the bare verb refuses)
  watch [--for <dur>] [--until <kind>]
  daemon status|stop

Env: HTD_URL (default http://127.0.0.1:8080/stdb/), HTD_DB (default htd),
     XDG_STATE_HOME (the daemon's state, log and journal tape live there).

Every output ends with: tick N · mm:ss · age ago[ · tone]
Exit codes: 0 done · 1 refused or unmet · 2 usage or transport · 3 daemon lost`;

interface Parsed {
	readonly verb: string;
	readonly args: ReadonlyArray<string>;
	readonly flags: ReadonlyMap<string, string | true>;
}

function parse(argv: ReadonlyArray<string>): Parsed {
	if (argv.length === 0) return { verb: "", args: [], flags: new Map() };
	const verb = argv[0] ?? "";
	const args: Array<string> = [];
	const flags = new Map<string, string | true>();
	for (let i = 1; i < argv.length; i += 1) {
		const token = argv[i];
		if (token === undefined) continue;
		if (
			token === "--board" ||
			token === "--programs" ||
			token === "--help" ||
			token === "--version"
		) {
			flags.set(token, true);
			continue;
		}
		if (token.startsWith("--")) {
			const next = argv[i + 1];
			if (next !== undefined && !next.startsWith("--")) {
				flags.set(token, next);
				i += 1;
			} else {
				flags.set(token, true);
			}
			continue;
		}
		args.push(token);
	}
	return { verb, args, flags };
}

const flagText = (flags: Parsed["flags"], name: string): string | undefined => {
	const value = flags.get(name);
	return typeof value === "string" ? value : undefined;
};

function parseDuration(text: string): number | null {
	const m = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(text);
	if (m === null || m[1] === undefined) return null;
	const value = Number(m[1]);
	const unit = m[2] ?? "s";
	if (unit === "ms") return value;
	if (unit === "s") return value * 1000;
	if (unit === "m") return value * 60_000;
	return value * 3_600_000;
}

const print = (text: string): void => {
	process.stdout.write(`${text}\n`);
};

const requireArgs = (
	args: ReadonlyArray<string>,
	count: number,
	usage: string,
): void => {
	if (args.length < count) {
		throw new DoorError(`usage: ${usage}`, 2);
	}
};

const parseNumber = (text: string | undefined, usage: string): number => {
	if (text === undefined) throw new DoorError(`usage: ${usage}`, 2);
	const value = Number(text);
	if (!Number.isFinite(value)) throw new DoorError(`not a number: ${text}`, 2);
	return value;
};

async function main(argv: ReadonlyArray<string>): Promise<number> {
	const parsed = parse(argv);
	if (
		argv.length === 0 ||
		parsed.flags.has("--help") ||
		parsed.verb === "help"
	) {
		print(HELP);
		return 0;
	}
	if (parsed.flags.has("--version")) {
		print("htdctl 0.1.0");
		return 0;
	}
	const origin = resolveOrigin(process.env, {
		url: flagText(parsed.flags, "--url"),
		db: flagText(parsed.flags, "--db"),
	});
	const paths = statePaths(origin, process.env);
	const call = <T>(route: string, body?: unknown): Promise<T> =>
		callJson<T>({ origin, paths, route, body });

	switch (parsed.verb) {
		case "state": {
			if (parsed.flags.has("--programs")) {
				const response = await call<{
					programs: ReadonlyArray<{
						id: number;
						live: boolean;
						staged: boolean;
						program: string;
						pending: string;
					}>;
					stamp: string;
				}>("/programs");
				print(renderPrograms(response.programs, response.stamp));
				return 0;
			}
			const data = await call<StateData>("/state");
			print(renderState(data));
			if (parsed.flags.has("--board")) {
				const board = await call<{ board: BoardData; stamp: string }>("/board");
				print("");
				print(renderBoard(board.board));
				print(board.stamp);
			}
			return 0;
		}
		case "catalog": {
			const response = await call<{ catalog: CatalogData; stamp: string }>(
				"/catalog",
				{ name: parsed.args[0], id: parsed.args[1] },
			);
			print(renderCatalog(response.catalog));
			print(response.stamp);
			return response.catalog.rows.length === 0 ? 1 : 0;
		}
		case "journal": {
			const response = await call<{ journal: JournalData; stamp: string }>(
				"/journal",
				{
					n: parsed.args[0] === undefined ? undefined : Number(parsed.args[0]),
					since: flagText(parsed.flags, "--since"),
				},
			);
			print(renderJournal(response.journal, response.stamp));
			return 0;
		}
		case "load": {
			requireArgs(parsed.args, 2, "htdctl load <module> <file>");
			const moduleId = parseNumber(
				parsed.args[0],
				"htdctl load <module> <file>",
			);
			const file = parsed.args[1] ?? "";
			const programJson = readFileSync(file, "utf8");
			const response = await call<{ load: LoadResult; stamp: string }>(
				"/load",
				{
					module: moduleId,
					program: programJson,
					label: basename(file),
				},
			);
			const row = response.load.row;
			print(
				`${response.load.ok ? "accepted" : "refused"} · ${row === null ? `module ${moduleId}` : row.text}`,
			);
			print(response.stamp);
			return response.load.ok ? 0 : 1;
		}
		case "place": {
			requireArgs(parsed.args, 2, "htdctl place <x> <y>");
			const x = parseNumber(parsed.args[0], "htdctl place <x> <y>");
			const y = parseNumber(parsed.args[1], "htdctl place <x> <y>");
			const response = await call<{ write: WriteResult; stamp: string }>(
				"/place",
				{
					x,
					y,
				},
			);
			return reportWrite(response.write, response.stamp);
		}
		case "remove": {
			requireArgs(parsed.args, 1, "htdctl remove <module>");
			const moduleId = parseNumber(parsed.args[0], "htdctl remove <module>");
			const response = await call<{ write: WriteResult; stamp: string }>(
				"/remove",
				{
					module: moduleId,
				},
			);
			return reportWrite(response.write, response.stamp);
		}
		case "buy": {
			requireArgs(parsed.args, 1, "htdctl buy <node>");
			const response = await call<{ write: WriteResult; stamp: string }>(
				"/buy",
				{
					node: parsed.args[0],
				},
			);
			return reportWrite(response.write, response.stamp);
		}
		case "post": {
			requireArgs(parsed.args, 1, "htdctl post <text>");
			const response = await call<{ write: WriteResult; stamp: string }>(
				"/post",
				{
					text: parsed.args.join(" "),
				},
			);
			return reportWrite(response.write, response.stamp);
		}
		case "reset": {
			if (parsed.args[0] !== "confirm") {
				throw new DoorError(
					"reset restores the boot state: say `htdctl reset confirm`",
					2,
				);
			}
			const response = await call<{ write: WriteResult; stamp: string }>(
				"/reset",
				{},
			);
			return reportWrite(response.write, response.stamp);
		}
		case "watch": {
			const until = flagText(parsed.flags, "--until");
			const forText = flagText(parsed.flags, "--for");
			const duration = forText === undefined ? null : parseDuration(forText);
			if (forText !== undefined && duration === null) {
				throw new DoorError(`not a duration: ${forText}`, 2);
			}
			const info = await call<{
				journal: JournalData & { cursor?: number };
				stamp: string;
			}>("/journal", { n: 0 });
			const startTick = info.journal.runStartTick;
			let timer: NodeJS.Timeout | undefined;
			let closing = false;
			const finish = (code: number): void => {
				if (closing) return;
				closing = true;
				clearTimeout(timer);
				stream.close();
				// The watch's last read carries the stamp like every other
				// verb: the tick and age the agent resumes from.
				void (async () => {
					try {
						const data = await call<StateData>("/state");
						print(stampLine(data.stamp));
					} catch {
						// The stream is gone; the exit code carries it.
					}
					// Drain stdout: process.exit would drop the rows in flight.
					process.stdout.write("", () => process.exit(code));
				})();
			};
			const stream = await watchStream(
				{ origin, paths, since: info.journal.cursor ?? 0 },
				(line) => {
					try {
						const row = JSON.parse(line) as JournalRowData;
						print(journalLine(row, startTick));
						if (until !== undefined && row.kind === until) finish(0);
					} catch (error) {
						process.stderr.write(
							`watch row skipped: ${error instanceof Error ? error.message : String(error)}\n`,
						);
					}
				},
				(error) => {
					if (error instanceof Error) print(`stream lost: ${error.message}`);
					finish(error === undefined ? 0 : 3);
				},
			);
			if (duration !== null) {
				timer = setTimeout(() => {
						if (until !== undefined) {
							print(`--until ${until} not seen in ${forText ?? ""}`);
						}
						finish(until === undefined ? 0 : 1);
					}, duration);
			}
			const stop = (): void => finish(0);
			process.on("SIGINT", stop);
			process.on("SIGTERM", stop);
			await new Promise<void>(() => undefined);
			return 0;
		}
		case "daemon": {
			const sub = parsed.args[0];
			if (sub === "status") {
				const state = readState(paths);
				if (state === null) {
					print("dead · no daemon for this origin");
					return 0;
				}
				try {
					const health = await call<{
						ok: boolean;
						origin: string;
						db: string;
						rebuilds: number;
					}>("/health");
					print(
						`alive · pid ${state.pid} · port ${state.port} · ${health.origin} · db ${health.db} · ${
							health.ok ? "applied" : "connecting"
						} · ${health.rebuilds} rebuilds`,
					);
				} catch (error) {
					print(
						`dead · ${error instanceof Error ? error.message : String(error)}`,
					);
				}
				return 0;
			}
			if (sub === "stop") {
				const stopped = await stopDaemon(paths);
				print(stopped ? "stopped" : "no daemon for this origin");
				return 0;
			}
			throw new DoorError("usage: htdctl daemon status|stop", 2);
		}
		default:
			print(HELP);
			return 2;
	}
}

function reportWrite(write: WriteResult, stamp: string): number {
	if (write.ok) {
		print(write.row === null ? "ok" : `ok · ${write.row.text}`);
	} else {
		print(
			`refused · ${write.code ?? "E_REFUSED"} · ${write.message ?? ""}`.trim(),
		);
	}
	print(stamp);
	return write.ok ? 0 : 1;
}

main(process.argv.slice(2)).then(
	(code) => process.exit(code),
	(error: unknown) => {
		if (error instanceof DoorError) {
			process.stderr.write(`${error.message}\n`);
			process.exit(error.exitCode);
		}
		process.stderr.write(
			`${error instanceof Error ? error.message : String(error)}\n`,
		);
		process.exit(2);
	},
);
