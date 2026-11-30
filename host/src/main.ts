#!/usr/bin/env node
// htd-host — the host orchestrator for harness-td.
//
// create is the default: preflight, the exact sprite set, the world, one
// opencode seat per player, the gates, and the card. status reprints the
// card; destroy removes the exact set; check changes nothing.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { cloneCommand, isSha, REPO_URL, resolveRef } from "./ref.ts";
import { q } from "./shell.ts";
import type { Snapshot, Sprite } from "./sprites.ts";
import {
	createSprite,
	destroySprite,
	execSprite,
	listSnapshot,
	SPRITE_NAMES,
	setPublic,
	spriteVersion,
} from "./sprites.ts";
import { codeOk, makeCode } from "./words.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const HOST = dirname(HERE);
const REPO = dirname(HOST);
const VERSION = (() => {
	try {
		return readFileSync(resolve(REPO, "VERSION"), "utf8").trim();
	} catch {
		return "unreleased";
	}
})();

const HELP = `htd-host — create and remove a harness-td party.

Usage: host.sh [command] [options]

Commands:
  create    create the world and one seat per player (default)
  status    print the URLs, the code and the gates
  destroy   delete the exact sprite set
  check     read-only preflight; no sprites change

Options:
  --players N       seats to create, 1-6 (default 2)
  --names A,B       display names in seat order (default "Player 1", ...)
  --org NAME        Sprites organization (default: the CLI's current one)
  --yes             skip the reset and destroy confirmations
  --ref REF         repo tag, branch or commit the sprites clone
  --repo-url URL    repository the sprites clone
  --model ID        opencode model id (default: the free tier)
  -h, --help        this text
  --version         print the host version
`;

interface Options {
	command: string;
	players?: number;
	names?: string;
	org?: string;
	yes: boolean;
	ref?: string;
	repoUrl: string;
	model?: string;
}

function parse(argv: string[]): Options {
	const opts: Options = { command: "create", yes: false, repoUrl: REPO_URL };
	const positional: string[] = [];
	for (let index = 0; index < argv.length; index += 1) {
		const token = argv[index];
		if (token === undefined) continue;
		const next = (): string => {
			const value = argv[index + 1];
			if (value === undefined) throw new Error(`${token} needs a value`);
			index += 1;
			return value;
		};
		switch (token) {
			case "create":
			case "status":
			case "destroy":
			case "check":
				positional.push(token);
				break;
			case "--players":
				opts.players = Number(next());
				break;
			case "--names":
				opts.names = next();
				break;
			case "--org":
				opts.org = next();
				break;
			case "--yes":
				opts.yes = true;
				break;
			case "--ref":
				opts.ref = next();
				break;
			case "--repo-url":
				opts.repoUrl = next();
				break;
			case "--model":
				opts.model = next();
				break;
			case "-h":
			case "--help":
				opts.command = "help";
				break;
			case "--version":
				opts.command = "version";
				break;
			default:
				throw new Error(`unknown argument: ${token}`);
		}
	}
	if (positional.length > 1) throw new Error("one command at a time");
	if (positional[0] !== undefined) opts.command = positional[0];
	if (
		opts.players !== undefined &&
		(!Number.isInteger(opts.players) || opts.players < 1 || opts.players > 6)
	) {
		throw new Error("--players must be an integer from 1 to 6");
	}
	return opts;
}

function interactive(): boolean {
	return process.stdin.isTTY === true;
}

async function ask(question: string, fallback: string): Promise<string> {
	if (!interactive()) return fallback;
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const answer = (await rl.question(`${question} [${fallback}]: `)).trim();
		return answer || fallback;
	} finally {
		rl.close();
	}
}

async function confirm(question: string): Promise<boolean> {
	if (!interactive()) return false;
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const answer = (await rl.question(`${question} [y/N] `)).trim();
		return /^y(es)?$/i.test(answer);
	} finally {
		rl.close();
	}
}

async function listOrExplain(opts: Options): Promise<Snapshot> {
	try {
		return await listSnapshot({ org: opts.org });
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (/ENOENT|not found/i.test(message)) {
			throw new Error(
				[
					"the `sprite` CLI is not on PATH.",
					"  macOS/Linux: curl https://sprites.dev/install.sh | bash",
					"  Windows:     iwr https://sprites.dev/install.ps1 -useb | iex",
					"then run `sprite login`.",
				].join("\n"),
			);
		}
		throw new Error(`${message}\nrun \`sprite login\` and try again.`);
	}
}

async function findSprite(name: string, opts: Options): Promise<Sprite> {
	const snapshot = await listOrExplain(opts);
	const sprite = snapshot.sprites.find((entry) => entry.name === name);
	if (!sprite) throw new Error(`sprite ${name} is not in the org`);
	return sprite;
}

function githubRepo(repoUrl: string): string | null {
	const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/.exec(
		repoUrl,
	);
	return match ? `${match[1]}/${match[2]}` : null;
}

async function refExists(ref: string, repoUrl: string): Promise<boolean> {
	const repo = githubRepo(repoUrl);
	if (!repo) return true;
	const paths = isSha(ref)
		? [`commits/${ref}`]
		: [
				`git/ref/tags/${encodeURIComponent(ref)}`,
				`git/ref/heads/${encodeURIComponent(ref)}`,
			];
	for (const path of paths) {
		const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
			headers: {
				"User-Agent": "htd-host",
				Accept: "application/vnd.github+json",
			},
		});
		if (res.ok) return true;
		if (res.status !== 404) return true; // rate limit or offline: the clone decides
	}
	return false;
}

async function waitHealth(url: string, attempts = 30): Promise<void> {
	for (let index = 0; index < attempts; index += 1) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
			if (res.ok) return;
		} catch {
			// retry
		}
		await sleep(1000);
	}
	throw new Error(`health did not answer 200 at ${url}`);
}

async function httpStatus(url: string, user?: string): Promise<number> {
	const headers: Record<string, string> = {};
	if (user)
		headers.Authorization = `Basic ${Buffer.from(user).toString("base64")}`;
	try {
		const res = await fetch(url, {
			headers,
			signal: AbortSignal.timeout(5000),
		});
		return res.status;
	} catch {
		return 0;
	}
}

async function gate(url: string, code: string): Promise<void> {
	const noauth = await httpStatus(`${url}/agent/api/session`);
	const wrong = await httpStatus(
		`${url}/agent/api/session`,
		`opencode:wrong-${Date.now()}`,
	);
	const right = await httpStatus(`${url}/agent/api/session`, `opencode:${code}`);
	console.log(
		`   gate ${url}: no-auth=${noauth} wrong=${wrong} right=${right}`,
	);
	if (noauth !== 401 || wrong !== 401 || right !== 200) {
		throw new Error(`the seat gate at ${url} is not 401/401/200`);
	}
}

async function pool<T>(
	items: T[],
	limit: number,
	worker: (item: T) => Promise<void>,
): Promise<void> {
	const queue = [...items];
	const workers = Array.from(
		{ length: Math.min(limit, queue.length) },
		async () => {
			while (queue.length > 0) {
				const item = queue.shift();
				if (item === undefined) return;
				await worker(item);
			}
		},
	);
	await Promise.all(workers);
}

async function printCard(
	opts: Options,
	players: number,
	names: string[],
	code: string,
	worldUrl: string,
): Promise<void> {
	const snapshot = await listOrExplain(opts);
	console.log("");
	console.log("World / watch:");
	console.log(`  ${worldUrl}`);
	console.log("Seats:");
	for (let index = 0; index < players; index += 1) {
		const sprite = snapshot.sprites.find(
			(entry) => entry.name === `htd-game-player${index + 1}`,
		);
		console.log(
			`  ${names[index]?.padEnd(10) ?? "?"} ${sprite?.url === undefined ? "(missing)" : `${sprite.url}/agent`}`,
		);
	}
	console.log(`Join code: ${code}`);
	console.log("");
	console.log("Open the world URL on the shared screen and press START.");
	console.log(
		"Each player opens their seat URL at /agent, enters the join code as the password, and continues the conversation.",
	);
	console.log("Run host.sh status to print this again.");
}

async function create(opts: Options): Promise<number> {
	const snapshot = await listOrExplain(opts);
	const present = snapshot.sprites.filter((sprite) =>
		SPRITE_NAMES.includes(sprite.name),
	);

	if (present.length > 0) {
		console.log("A game already exists:");
		for (const sprite of present) {
			console.log(
				`  ${sprite.name.padEnd(18)} ${sprite.url}  ${sprite.status}`,
			);
		}
		if (!opts.yes) {
			if (!interactive()) {
				console.error(
					"Refusing to reset without a terminal. Run from a terminal or pass --yes.",
				);
				return 1;
			}
			if (
				!(await confirm(`Delete all ${present.length} and create a new game?`))
			) {
				console.log("Nothing changed.");
				return 1;
			}
		}
		for (const sprite of present)
			await destroySprite(sprite.name, { org: opts.org });
		const after = (await listOrExplain(opts)).sprites.filter((sprite) =>
			SPRITE_NAMES.includes(sprite.name),
		);
		if (after.length > 0) {
			throw new Error(
				`destroy left ${after.map((sprite) => sprite.name).join(", ")}`,
			);
		}
	}

	let players = opts.players;
	if (players === undefined) {
		players = Number(await ask("Players (1-6)", "2"));
	}
	if (!Number.isInteger(players) || players < 1 || players > 6) {
		throw new Error("players must be an integer from 1 to 6");
	}

	const names = opts.names
		? opts.names
				.split(",")
				.map((name) => name.trim())
				.filter((name) => name.length > 0)
		: Array.from({ length: players }, (_, index) => `Player ${index + 1}`);
	if (names.length !== players) {
		throw new Error(`--names has ${names.length} names for ${players} players`);
	}
	if (new Set(names).size !== names.length)
		throw new Error("player names must be unique");

	const code = makeCode(HOST);
	if (!codeOk(code)) throw new Error("the generated join code is malformed");
	const ref = opts.ref ?? resolveRef(REPO);
	if (!(await refExists(ref, opts.repoUrl))) {
		throw new Error(
			`the repo has no ref ${ref}; check --ref or the release tag`,
		);
	}

	console.log(`harness-td ${VERSION} · ${ref} · ${snapshot.org}`);
	console.log(`join code: ${code}`);

	console.log("== htd-game-server");
	await createSprite("htd-game-server", { org: opts.org });
	const worldUrl = (await findSprite("htd-game-server", opts)).url;
	if (!worldUrl) throw new Error("the world sprite has no URL");

	console.log("== installing the world (the long step)");
	await execSprite(
		"htd-game-server",
		`${cloneCommand(ref, opts.repoUrl)} && cd ~/repo && sh server.sh`,
		{ org: opts.org, env: { HTD_JOIN_CODE: code }, inherit: true },
	);
	const stored = (
		await execSprite(
			"htd-game-server",
			"grep '^HTD_JOIN_CODE=' /srv/htd/secrets.env | cut -d= -f2-",
			{ org: opts.org },
		)
	).trim();
	if (stored !== code) {
		throw new Error("the world did not store the join code this host minted");
	}
	await setPublic("htd-game-server", { org: opts.org });
	await waitHealth(`${worldUrl}/health`);

	const seats = Array.from({ length: players }, (_, index) => ({
		sprite: `htd-game-player${index + 1}`,
		name: names[index] ?? `Player ${index + 1}`,
	}));
	console.log(`== creating ${players} seat${players === 1 ? "" : "s"}`);
	for (const seat of seats)
		await createSprite(seat.sprite, { org: opts.org, labels: ["app:htd"] });

	await pool(seats, 3, async (seat) => {
		const seatUrl = (await findSprite(seat.sprite, opts)).url;
		console.log(`== ${seat.sprite} · ${seat.name}`);
		await execSprite(
			seat.sprite,
			`${cloneCommand(ref, opts.repoUrl)} && bash ~/repo/play/opencode/install.sh --world-url ${q(
				`${worldUrl}/stdb/`,
			)} --name ${q(seat.name)}`,
			{
				org: opts.org,
				env: {
					HTD_JOIN_CODE: code,
					...(opts.model ? { HTD_MODEL: opts.model } : {}),
				},
				inherit: true,
			},
		);
		await setPublic(seat.sprite, { org: opts.org });
		await gate(seatUrl, code);
	});

	const state = await execSprite("htd-game-player1", "cd ~ && ./htd state", {
		org: opts.org,
	});
	console.log(state.trimEnd());
	if (!new RegExp(`roster ${players}\\b`).test(state)) {
		throw new Error(`the roster did not reach ${players} players`);
	}

	await printCard(opts, players, names, code, worldUrl);
	return 0;
}

async function status(opts: Options): Promise<number> {
	const snapshot = await listOrExplain(opts);
	const present = snapshot.sprites.filter((sprite) =>
		SPRITE_NAMES.includes(sprite.name),
	);
	if (present.length === 0) {
		console.log("No game. Run host.sh to create one.");
		return 0;
	}
	const world = present.find((sprite) => sprite.name === "htd-game-server");
	const seats = present.filter((sprite) =>
		sprite.name.startsWith("htd-game-player"),
	);

	console.log(`harness-td ${VERSION} · ${snapshot.org}`);
	for (const sprite of present) {
		console.log(
			`  ${sprite.name.padEnd(18)} ${sprite.status.padEnd(8)} ${sprite.auth.padEnd(8)} ${sprite.url}`,
		);
	}

	let code = "";
	if (world) {
		try {
			code = (
				await execSprite(
					world.name,
					"grep '^HTD_JOIN_CODE=' /srv/htd/secrets.env | cut -d= -f2-",
					{ org: opts.org },
				)
			).trim();
			console.log(`join code: ${code}`);
			console.log(`health: ${await httpStatus(`${world.url}/health`)}`);
		} catch {
			console.log("join code: unreadable (is the world running?)");
		}
		for (const seat of seats) {
			const right = code
				? await httpStatus(`${seat.url}/agent/api/session`, `opencode:${code}`)
				: 0;
			console.log(
				`gate ${seat.name}: ${await httpStatus(`${seat.url}/agent/api/session`)} / ${await httpStatus(
					`${seat.url}/agent/api/session`,
					"opencode:wrong",
				)} / ${right}`,
			);
		}
	}

	if (world) {
		console.log("");
		console.log(`World: ${world.url}`);
	} else {
		console.log("");
		console.log("World: (missing)");
	}
	console.log("Seats:");
	for (const seat of seats) console.log(`  ${seat.name}  ${seat.url}/agent`);
	if (code) console.log(`Join code: ${code}`);
	console.log("");
	console.log("Open the world URL on the shared screen and press START.");
	console.log(
		"Each player opens their seat URL at /agent, enters the join code as the password, and continues the conversation.",
	);
	return 0;
}

async function destroy(opts: Options): Promise<number> {
	const snapshot = await listOrExplain(opts);
	const present = snapshot.sprites.filter((sprite) =>
		SPRITE_NAMES.includes(sprite.name),
	);
	if (present.length === 0) {
		console.log("No game to destroy.");
		return 0;
	}
	console.log("Destroying:");
	for (const sprite of present) console.log(`  ${sprite.name}  ${sprite.url}`);
	if (!opts.yes) {
		if (!interactive()) {
			console.error(
				"Refusing to destroy without a terminal. Run from a terminal or pass --yes.",
			);
			return 1;
		}
		if (!(await confirm(`Destroy these ${present.length} sprites?`))) {
			console.log("Nothing changed.");
			return 1;
		}
	}
	for (const sprite of present)
		await destroySprite(sprite.name, { org: opts.org });
	const after = (await listOrExplain(opts)).sprites.filter((sprite) =>
		SPRITE_NAMES.includes(sprite.name),
	);
	if (after.length > 0) {
		throw new Error(
			`destroy left ${after.map((sprite) => sprite.name).join(", ")}`,
		);
	}
	console.log("No game left.");
	return 0;
}

async function check(opts: Options): Promise<number> {
	const snapshot = await listOrExplain(opts);
	const ref = opts.ref ?? resolveRef(REPO);
	console.log(`htd-host ${VERSION}`);
	console.log(`node ${process.version}`);
	console.log(`${await spriteVersion()} · org ${snapshot.org}`);
	console.log(
		`repo ${opts.repoUrl} · ref ${ref}${isSha(ref) ? " (commit)" : ""}`,
	);
	try {
		console.log(`ref reachable: ${await refExists(ref, opts.repoUrl)}`);
	} catch {
		console.log("ref reachable: unknown (network)");
	}
	const present = snapshot.sprites.filter((sprite) =>
		SPRITE_NAMES.includes(sprite.name),
	);
	if (present.length === 0) {
		console.log("game: none");
	} else {
		console.log("game:");
		for (const sprite of present) {
			console.log(
				`  ${sprite.name.padEnd(18)} ${sprite.status.padEnd(8)} ${sprite.auth.padEnd(8)} ${sprite.url}`,
			);
		}
	}
	const legacy = snapshot.sprites.filter((sprite) =>
		/^htd-game-primary$|^htd-seat-player-\d+$/.test(sprite.name),
	);
	if (legacy.length > 0) {
		console.log(
			`legacy sprites (not touched): ${legacy.map((sprite) => sprite.name).join(", ")}`,
		);
	}
	return 0;
}

async function main(argv: string[]): Promise<number> {
	let opts: Options;
	try {
		opts = parse(argv);
	} catch (error) {
		console.error(`error: ${(error as Error).message}`);
		console.error(HELP);
		return 2;
	}
	switch (opts.command) {
		case "help":
			console.log(HELP);
			return 0;
		case "version":
			console.log(`htd-host ${VERSION}`);
			return 0;
		case "create":
			return create(opts);
		case "status":
			return status(opts);
		case "destroy":
			return destroy(opts);
		case "check":
			return check(opts);
		default:
			console.error(`error: unknown command ${opts.command}`);
			console.error(HELP);
			return 2;
	}
}

main(process.argv.slice(2))
	.then((code) => {
		process.exitCode = code;
	})
	.catch((error) => {
		console.error(`error: ${(error as Error).message}`);
		process.exitCode = 1;
	});
