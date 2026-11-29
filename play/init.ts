// htd init — the register (027 D13, R4, R14). Asks for the URL and the join
// code, shows the roster, then either creates a player (`join(code, name)`
// — creating closes at start) or adopts an existing one (works at any time).
// Writes `player.json` — exactly the field names the door reads, mode 600 —
// a workspace .gitignore naming it, and the agent skills from the clone's
// play/skills. Ends with "start your agent".
//
// Mechanism (the repo's sanctioned script path): the generated bindings in
// scripts/module_bindings, whose imports are patched to `.ts` suffixes so a
// plain `node` (type stripping) loads them; `spacetimedb` resolves through
// the clone's node_modules link that play/setup.sh lays down.
//
// Exit codes: 0 done · 1 refused or unmet · 2 usage or transport.

import {
	appendFileSync,
	chmodSync,
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { DbConnection, tables } from "../scripts/module_bindings/index.ts";
import type { Player, World } from "../scripts/module_bindings/types.ts";

const EXIT_DONE = 0;
const EXIT_REFUSED = 1;
const EXIT_USAGE = 2;

const DEFAULT_URL = "http://127.0.0.1:8080/stdb/";
const DEFAULT_DB = "htd";
const CONNECT_TIMEOUT_MS = 15_000;
/** The applied snapshot's inserts drain just after the applied callback. */
const APPLY_SETTLE_MS = 25;
const JOIN_POLL_MS = 100;
const JOIN_SETTLE_TIMEOUT_MS = 5_000;

const USAGE = `htd init — the register: join the world, or resume an existing player.

Usage: htd init [--url <base>] [--code <code>] [--db <name>]
                (--name <name> | --player <name>)

  --url <base>      the world's door URL (default ${DEFAULT_URL})
  --code <code>     the join code the host printed at boot
  --db <name>       the database name (default ${DEFAULT_DB})
  --name <name>     create a new player (creating closes at start)
  --player <name>   adopt an existing player (works at any time)

With no flags, init asks. Writes player.json (mode 600) and .gitignore in
the working directory, installs the agent skills. Every player reducer
carries (code, playerId); keep player.json private.
Exit codes: 0 done · 1 refused or unmet · 2 usage or transport.`;

interface Flags {
	url?: string;
	code?: string;
	db?: string;
	name?: string;
	player?: string;
}

interface Register {
	roster(): Array<Player>;
	phase(): string | undefined;
	join(code: string, name: string): Promise<void>;
	waitFor(name: string): Promise<Player>;
	close(): void;
}

/** Refusals and unmet preconditions (R4's shape: the sim's word wins).
 * Thrown, so control flow keeps the `never` narrowing. */
class Refused extends Error {}

function fail(message: string): never {
	throw new Refused(message);
}

function parse(argv: ReadonlyArray<string>): Flags {
	const flags: Flags = {};
	for (let i = 0; i < argv.length; i += 1) {
		const token = argv[i];
		const value = argv[i + 1];
		switch (token) {
			case "--url":
				flags.url = value;
				i += 1;
				break;
			case "--code":
				flags.code = value;
				i += 1;
				break;
			case "--db":
				flags.db = value;
				i += 1;
				break;
			case "--name":
				flags.name = value;
				i += 1;
				break;
			case "--player":
				flags.player = value;
				i += 1;
				break;
			case "--help":
			case "-h":
				process.stdout.write(`${USAGE}\n`);
				process.exit(EXIT_DONE);
				break;
			default:
				usage(`unknown argument: ${String(token)}`);
		}
	}
	return flags;
}

function usage(message: string): never {
	process.stderr.write(`htd init: ${message}\n\n${USAGE}\n`);
	process.exit(EXIT_USAGE);
}

const out = (text: string): void => {
	process.stdout.write(`${text}\n`);
};

async function ask(question: string, fallback?: string): Promise<string> {
	if (!process.stdin.isTTY) {
		usage(`nothing to ask "${question}" — pass a flag instead`);
	}
	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout,
	});
	try {
		const suffix = fallback === undefined ? "" : ` [${fallback}]`;
		const answer = (await rl.question(`${question}${suffix} `)).trim();
		return answer.length > 0 ? answer : (fallback ?? "");
	} finally {
		rl.close();
	}
}

const sleep = (ms: number): Promise<void> => {
	const { promise, resolve } = Promise.withResolvers<void>();
	setTimeout(resolve, ms);
	return promise;
};

function phaseTag(world: World | undefined): string | undefined {
	const phase = world?.phase;
	if (typeof phase === "string") return phase;
	if (typeof phase === "object" && phase !== null && "tag" in phase) {
		const tag = phase.tag;
		return typeof tag === "string" ? tag : undefined;
	}
	return undefined;
}

/** One connection, one snapshot: the roster and the phase, then act. The
 * callbacks stay bound so a fresh join shows up for waitFor. */
async function connectWorld(url: string, db: string): Promise<Register> {
	const players = new Map<number, Player>();
	let world: World | undefined;
	const {
		promise: applied,
		resolve: appliedResolve,
		reject: appliedReject,
	} = Promise.withResolvers<void>();

	const conn = DbConnection.builder()
		.withUri(url)
		.withDatabaseName(db)
		.onConnect((connection) => {
			connection.db.players.onInsert((_ctx, row) => players.set(row.id, row));
			connection.db.players.onUpdate((_ctx, _old, row) =>
				players.set(row.id, row),
			);
			connection.db.worlds.onInsert((_ctx, row) => {
				world = row;
			});
			connection.db.worlds.onUpdate((_ctx, _old, row) => {
				world = row;
			});
			connection
				.subscriptionBuilder()
				.onApplied(() => appliedResolve())
				.subscribe([tables.players, tables.worlds]);
		})
		.onConnectError((_connection, error) => {
			appliedReject(
				new Error(`the door refused the connection: ${error.message}`),
			);
		})
		.build();

	const deadline = setTimeout(
		() =>
			appliedReject(
				new Error(
					`the world did not answer at ${url} within 15s — check the URL`,
				),
			),
		CONNECT_TIMEOUT_MS,
	);
	try {
		await applied;
	} finally {
		clearTimeout(deadline);
	}
	await sleep(APPLY_SETTLE_MS);

	const roster = (): Array<Player> =>
		[...players.values()].sort((a, b) => a.id - b.id);
	return {
		roster,
		phase: () => phaseTag(world),
		join: async (code, name) => {
			await conn.reducers.join({ code, name });
		},
		waitFor: async (name) => {
			for (
				let waited = 0;
				waited < JOIN_SETTLE_TIMEOUT_MS;
				waited += JOIN_POLL_MS
			) {
				const row = roster().find((r) => r.name === name);
				if (row !== undefined) return row;
				await sleep(JOIN_POLL_MS);
			}
			fail(`the roster never showed ${name} — the join may not have landed`);
		},
		close: () => {
			conn.disconnect();
		},
	};
}

const running = (phase: string | undefined): boolean => phase === "Running";

function printRoster(register: Register): void {
	const rows = register.roster();
	if (rows.length === 0) {
		out("roster · empty — the first name creates the first player");
	} else {
		out("roster · a number resumes that player, a new name creates one");
		for (const row of rows) {
			out(`  ${row.id} · ${row.name} · ${row.colour}`);
		}
	}
	out(
		running(register.phase())
			? "phase · running — creating is closed; --player <name> resumes"
			: "phase · pregame — creating closes at start",
	);
}

async function createOrAdopt(
	register: Register,
	code: string,
	flags: Flags,
): Promise<{ row: Player; how: "created" | "resumed" }> {
	if (flags.player !== undefined) {
		const row = register.roster().find((r) => r.name === flags.player);
		if (row === undefined)
			fail(`no player named ${flags.player} on the roster`);
		return { row, how: "resumed" };
	}

	let name = flags.name;
	if (name === undefined) {
		if (register.roster().length === 0) {
			name = await ask("name for a new player:");
		} else {
			const answer = await ask("number to resume, or a new name:");
			if (/^\d+$/.test(answer)) {
				const picked = register.roster().find((r) => r.id === Number(answer));
				if (picked === undefined)
					fail(`no player number ${answer} on the roster`);
				name = picked.name;
			} else {
				name = answer;
			}
		}
	}
	if (name.length === 0) usage("a name is required");

	const existing = register.roster().find((r) => r.name === name);
	if (existing !== undefined) return { row: existing, how: "resumed" };
	try {
		await register.join(code, name);
	} catch (error) {
		fail(`refused · ${error instanceof Error ? error.message : String(error)}`);
	}
	return { row: await register.waitFor(name), how: "created" };
}

function writePlayerJson(
	ws: string,
	player: {
		url: string;
		code: string;
		playerId: number;
		name: string;
		colour: string;
	},
): void {
	const file = join(ws, "player.json");
	writeFileSync(file, `${JSON.stringify(player, null, "\t")}\n`, {
		mode: 0o600,
	});
	chmodSync(file, 0o600);

	// R14: the code's containment — the workspace never commits the code.
	const gitignore = join(ws, ".gitignore");
	if (!existsSync(gitignore)) {
		writeFileSync(gitignore, "player.json\n");
	} else if (
		!readFileSync(gitignore, "utf8").split(/\r?\n/).includes("player.json")
	) {
		appendFileSync(gitignore, "player.json\n");
	}
}

function installSkills(clone: string): string {
	const from = join(clone, "play", "skills");
	if (!existsSync(from)) fail(`the clone has no skills at ${from}`);
	const agentDir =
		process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
	const to = join(agentDir, "skills");
	mkdirSync(to, { recursive: true });
	for (const entry of readdirSync(from)) {
		cpSync(join(from, entry), join(to, entry), { recursive: true });
	}
	return to;
}

async function main(argv: ReadonlyArray<string>): Promise<number> {
	const flags = parse(argv);
	if (flags.name !== undefined && flags.player !== undefined) {
		usage("--name and --player are exclusive");
	}
	const clone = join(dirname(fileURLToPath(import.meta.url)), "..");
	const ws = process.cwd();

	const rawUrl =
		flags.url ?? process.env.HTD_URL ?? (await ask("world URL:", DEFAULT_URL));
	const url = rawUrl.endsWith("/") ? rawUrl : `${rawUrl}/`;
	const db = flags.db ?? process.env.HTD_DB ?? DEFAULT_DB;
	const code = flags.code ?? (await ask("join code:"));
	if (code.length === 0)
		usage("the join code is required — the host prints it at boot");

	const register = await connectWorld(url, db);
	try {
		printRoster(register);
		const { row, how } = await createOrAdopt(register, code, flags);

		writePlayerJson(ws, {
			url,
			code,
			playerId: row.id,
			name: row.name,
			colour: row.colour,
		});
		const skills = installSkills(clone);

		out(
			`${how} · ${row.name} · id ${row.id} · colour ${row.colour} · at ${url}`,
		);
		out(`player.json written (mode 600, gitignored) · skills at ${skills}`);
		out("start your agent");
		return EXIT_DONE;
	} finally {
		register.close();
	}
}

main(process.argv.slice(2)).then(
	(code) => process.exit(code),
	(error: unknown) => {
		const code = error instanceof Refused ? EXIT_REFUSED : EXIT_USAGE;
		process.stderr.write(
			`htd init: ${error instanceof Error ? error.message : String(error)}\n`,
		);
		process.exit(code);
	},
);
