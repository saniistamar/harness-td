#!/usr/bin/env node
// htdctl — the player's door (024 D1, 027 D13). The co-op verbs plus the
// daemon, one output contract: every output ends with the stamp; exit 0
// done, 1 refused or unmet, 2 usage or transport, 3 daemon lost.

import { callJson, DoorError, readState, stopDaemon } from "./client.js";
import { readCredential } from "./credential.js";
import { statePaths } from "./memory.js";
import { resolveOrigin } from "./origin.js";
import {
	catalogVerb,
	feedVerb,
	joinVerb,
	loadVerb,
	nameVerb,
	placeVerb,
	postVerb,
	removeVerb,
	resetVerb,
	startVerb,
	stateVerb,
} from "./verbs.js";
import { runWatch } from "./watch.js";

const HELP = `htdctl — play harness-td through its public /stdb door.

Usage: htdctl <verb> [args] [--url <base>] [--db <name>]

Verbs:
  join <code> <name>        register a new seat in pregame; prints the
                            minted id and colour (closes at start)
                            --site-url <url> registers your public site
  name <display>            set your vanity name (empty clears it)
  start                     the world starts; the roster locks
  state [--board] [--programs]
                            the field, the roster, the caps, the feed tail
                            (and the arena, or the module programs)
  catalog [<name> [<id>]]   the authored catalogs: manifest, enemies,
                            bosses, squads, weapons, nodes, tech, waves,
                            economy, scorecard
  feed [<n>] [--since <tick>]
  load <file> --tower <id>  stage a program from a file; the outcome is a
                            feed row
  place <x> <y>             place a Tower
  remove <tower>            remove a Tower
  post <text>               post prose to the Feed
  reset confirm             a new run at once; the roster stays (the bare
                            verb refuses)

Action flags: --comment <text> attaches a note, --anchor <x,y> pins it to
the arena (place, load, remove, reset; post takes --anchor alone).
  watch [--for <dur>] [--until <kind>]
                            waits for start, then streams
  daemon status|stop

Player verbs (join buys the seat; name, place, remove, load, post, reset
carry it) read .htd/player.json from this folder — "htd init" writes it. The
system-shaped verbs (state, catalog, feed, watch) read without one.

Env: HTD_URL (default http://127.0.0.1:8080/stdb/), HTD_DB (default htd),
     HTD_PLAYER (an explicit player.json path),
     XDG_STATE_HOME (the daemon's state, log and feed tape live there).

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
	const credential = readCredential(process.env);
	const origin = resolveOrigin(
		process.env,
		{
			url: flagText(parsed.flags, "--url"),
			db: flagText(parsed.flags, "--db"),
		},
		credential?.url,
	);
	const paths = statePaths(origin, process.env);
	const call = <T>(route: string, body?: unknown): Promise<T> =>
		callJson<T>({ origin, paths, route, body });
	const door = { call, credential, print };

	switch (parsed.verb) {
		case "state":
			return stateVerb(door, parsed.flags);
		case "catalog":
			return catalogVerb(door, parsed.args);
		case "feed":
			return feedVerb(door, parsed.args, parsed.flags);
		case "join":
			return joinVerb(door, parsed.args, parsed.flags);
		case "name":
			return nameVerb(door, parsed.args);
		case "start":
			return startVerb(door);
		case "load":
			return loadVerb(door, parsed.args, parsed.flags);
		case "place":
			return placeVerb(door, parsed.args, parsed.flags);
		case "remove":
			return removeVerb(door, parsed.args, parsed.flags);
		case "post":
			return postVerb(door, parsed.args, parsed.flags);
		case "reset": {
			if (parsed.args[0] !== "confirm") {
				throw new DoorError(
					"reset starts a new run at once: say `htdctl reset confirm`",
					2,
				);
			}
			return resetVerb(door, parsed.flags);
		}
		case "watch": {
			const until = flagText(parsed.flags, "--until");
			const forText = flagText(parsed.flags, "--for");
			const duration = forText === undefined ? null : parseDuration(forText);
			if (forText !== undefined && duration === null) {
				throw new DoorError(`not a duration: ${forText}`, 2);
			}
			return runWatch({
				origin,
				paths,
				...(until === undefined ? {} : { until }),
				durationMs: duration,
				...(credential === null || credential === undefined
					? {}
					: { me: credential.playerId }),
				print,
				stderr: (text) => process.stderr.write(text),
				exit: (code) => process.exit(code),
			});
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
