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
import {
	availableSlots,
	FREE_PLAN_SPRITES,
	fitProblem,
	freePlanLine,
	MAX_PLAYERS,
	maxPlayersFor,
	seatNames as namesFor,
} from "./plan.ts";
import { cloneCommand, isSha, REPO_URL, resolveRef } from "./ref.ts";
import { q } from "./shell.ts";
import type { Snapshot, Sprite } from "./sprites.ts";
import {
	createSprite,
	destroySprite,
	execSprite,
	orgSnapshot,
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
  --verbose         stream the install logs
  -h, --help        this text
  --version         print the host version

The free Sprites plan holds ${FREE_PLAN_SPRITES} sprites: one world and two
players. The host checks the organization's limits before it creates or
deletes anything.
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
	verbose: boolean;
}

interface Prepared {
	readonly snapshot: Snapshot;
	readonly existing: Sprite[];
	readonly players: number;
	readonly names: string[];
	readonly needed: number;
	readonly limit?: number;
	readonly available?: number;
	readonly others: Sprite[];
	readonly ref: string;
}

function parse(argv: string[]): Options {
	const opts: Options = {
		command: "create",
		yes: false,
		repoUrl: REPO_URL,
		verbose: false,
	};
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
			case "--verbose":
				opts.verbose = true;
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
		(!Number.isInteger(opts.players) ||
			opts.players < 1 ||
			opts.players > MAX_PLAYERS)
	) {
		throw new Error(`--players must be an integer from 1 to ${MAX_PLAYERS}`);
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

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function tail(text: string, lines = 36): string {
	const all = text.trimEnd().split("\n");
	return all.slice(-lines).join("\n");
}

async function loadSnapshot(opts: Options): Promise<Snapshot> {
	try {
		return await orgSnapshot({ org: opts.org });
	} catch (error) {
		const message = messageOf(error);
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
		throw new Error(
			`${message}\nThe Sprites CLI did not answer. Run \`sprite login\` and try again.`,
		);
	}
}

function gameSprites(snapshot: Snapshot): Sprite[] {
	return snapshot.sprites.filter((sprite) =>
		SPRITE_NAMES.includes(sprite.name),
	);
}

async function askPlayers(limit?: number): Promise<number> {
	const max = maxPlayersFor(limit);
	if (max < 1) {
		throw new Error(
			`Your Sprites organization allows ${limit} active/warm sprites; even one player needs 2.`,
		);
	}
	const fallback = String(Math.min(2, max));
	const answer = await ask(
		`Players (1-${max}${limit !== undefined && limit <= FREE_PLAN_SPRITES ? "; free plan" : ""})`,
		fallback,
	);
	const players = Number(answer);
	if (!Number.isInteger(players) || players < 1 || players > MAX_PLAYERS) {
		throw new Error(`players must be an integer from 1 to ${MAX_PLAYERS}`);
	}
	return players;
}

/** The plan, the limits, and the ref, before anything is destroyed. */
async function prepare(opts: Options): Promise<Prepared> {
	const snapshot = await loadSnapshot(opts);
	const existing = gameSprites(snapshot);
	const limits = [snapshot.runningLimit, snapshot.warmLimit].filter(
		(value): value is number => value !== undefined,
	);
	const limit = limits.length === 0 ? undefined : Math.min(...limits);
	if (opts.players === undefined) console.log(freePlanLine());
	const players = opts.players ?? (await askPlayers(limit));
	const names = namesFor(players, opts.names);
	const needed = players + 1;
	const others = snapshot.sprites.filter(
		(sprite) => !SPRITE_NAMES.includes(sprite.name),
	);
	const available = availableSlots(
		limit,
		snapshot.sprites.length,
		existing.length,
	);
	const problem = fitProblem({
		players,
		needed,
		limit,
		available,
		others: others.map((sprite) => sprite.name),
	});
	if (problem) throw new Error(problem);

	const ref = opts.ref ?? resolveRef(REPO);
	if (!(await refExists(ref, opts.repoUrl))) {
		throw new Error(
			`the repo has no ref ${ref}; check --ref or the release tag`,
		);
	}
	return {
		snapshot,
		existing,
		players,
		names,
		needed,
		limit,
		available,
		others,
		ref,
	};
}

function printPlan(p: Prepared, opts: Options): void {
	console.log("");
	console.log(`harness-td ${VERSION} · ${p.snapshot.org || "sprites"}`);
	console.log(
		`Plan: ${p.players} player${p.players === 1 ? "" : "s"} · ${p.needed} sprites (1 world + ${p.players} seat${p.players === 1 ? "" : "s"})`,
	);
	if (p.limit === undefined) {
		console.log(`Slots: plan limit unavailable · ${freePlanLine()}`);
	} else {
		const free = Math.max(0, p.available ?? 0);
		console.log(
			`Slots: ${free} available of ${p.limit} active/warm${p.existing.length > 0 ? " after replacing the current game" : ""}${p.others.length > 0 ? ` · ${p.others.length} other sprite${p.others.length === 1 ? "" : "s"} not touched` : ""}`,
		);
		console.log(freePlanLine());
	}
	if (p.existing.length > 0) {
		console.log(
			`Replace: ${p.existing.map((sprite) => sprite.name).join(", ")}`,
		);
	}
	console.log(`Seat model: ${opts.model ?? "free tier (auto)"}`);
	console.log(`Ref: ${p.ref}${isSha(p.ref) ? " (commit)" : ""}`);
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

async function waitHealth(url: string, attempts = 60): Promise<void> {
	for (let index = 0; index < attempts; index += 1) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
			if (res.ok) return;
		} catch {
			// retry
		}
		await sleep(2000);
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

async function gate(
	url: string,
	code: string,
	verbose: boolean,
): Promise<void> {
	let last = "";
	for (let attempt = 1; attempt <= 8; attempt += 1) {
		const noauth = await httpStatus(`${url}/agent/api/session`);
		const wrong = await httpStatus(
			`${url}/agent/api/session`,
			`opencode:wrong-${Date.now()}`,
		);
		const right = await httpStatus(
			`${url}/agent/api/session`,
			`opencode:${code}`,
		);
		last = `no-auth=${noauth} wrong=${wrong} right=${right}`;
		if (noauth === 401 && wrong === 401 && right === 200) {
			console.log(`   gate ${url}: ${last}`);
			return;
		}
		if (verbose) console.log(`   gate retry ${attempt}/8: ${last}`);
		if (attempt < 8) await sleep(5000);
	}
	throw new Error(`the seat gate at ${url} is not 401/401/200 (${last})`);
}

async function readSeatName(
	name: string,
	opts: Options,
): Promise<string | null> {
	try {
		const out = await execSprite(
			name,
			`node -e "const fs=require('fs'); const p=JSON.parse(fs.readFileSync(process.env.HOME + '/.htd/player.json', 'utf8')); process.stdout.write(p.name)"`,
			{ org: opts.org },
		);
		return out.trim() || null;
	} catch {
		return null;
	}
}

async function readSeatModel(
	name: string,
	opts: Options,
): Promise<string | null> {
	try {
		const out = await execSprite(
			name,
			`node -e "const fs=require('fs'); const p=JSON.parse(fs.readFileSync(process.env.HOME + '/.config/opencode/opencode.jsonc', 'utf8')); process.stdout.write(p.model || '')"`,
			{ org: opts.org },
		);
		return out.trim() || null;
	} catch {
		return null;
	}
}

async function printCard(
	opts: Options,
	players: number,
	names: readonly string[],
	seats: readonly Sprite[],
	code: string,
	worldUrl: string,
	model?: string | null,
): Promise<void> {
	console.log("");
	console.log("  Harness TD is ready.");
	console.log("");
	console.log("  World (shared screen)");
	console.log(`    ${worldUrl}`);
	console.log("  Join code");
	console.log(`    ${code}`);
	console.log("  Seats");
	for (let index = 0; index < players; index += 1) {
		const name = names[index] ?? seats[index]?.name ?? `Player ${index + 1}`;
		const url = seats[index]?.url ?? "";
		console.log(
			`    ${name.padEnd(12)} ${url === "" ? "(missing)" : `${url}/agent`}`,
		);
	}
	console.log("  Names in the roster link to each player's public site.");
	console.log("");
	console.log("  Next");
	console.log(
		"    1. Open the world URL on the shared screen and press START.",
	);
	console.log(
		"    2. Each player opens their seat URL at /agent, enters the join code as the password.",
	);
	console.log("    3. Ask your agent to play.");
	console.log("");
	console.log(`  Seat model: ${model ?? opts.model ?? "auto"}`);
	console.log("  Manage: host.sh status · host.sh destroy");
}

async function create(opts: Options): Promise<number> {
	let prepared: Prepared;
	try {
		prepared = await prepare(opts);
	} catch (error) {
		console.error(`error: ${messageOf(error)}`);
		return 1;
	}

	printPlan(prepared, opts);
	if (prepared.existing.length > 0 && !opts.yes) {
		if (!interactive()) {
			console.error(
				"Refusing to reset without a terminal. Run from a terminal or pass --yes.",
			);
			return 1;
		}
		if (
			!(await confirm(
				`Delete these ${prepared.existing.length} sprites and create ${prepared.needed} new ones?`,
			))
		) {
			console.log("Nothing changed.");
			return 0;
		}
	}

	const code = makeCode(HOST);
	if (!codeOk(code)) {
		console.error("error: the generated join code is malformed");
		return 1;
	}

	const created: string[] = [];
	let stage = "preflight";
	let interrupted = false;
	const onInterrupt = (): void => {
		interrupted = true;
	};
	process.on("SIGINT", onInterrupt);

	try {
		const total = 5 + (prepared.existing.length > 0 ? 1 : 0);
		let step = 1;
		if (prepared.existing.length > 0) {
			stage = "removing the old set";
			console.log(
				`\n[${step}/${total}] removing ${prepared.existing.length} old sprites ...`,
			);
			step += 1;
			for (const sprite of prepared.existing)
				await destroySprite(sprite.name, { org: opts.org });
		}

		if (interrupted) throw new Error("interrupted");

		stage = "provisioning";
		console.log(
			`\n[${step}/${total}] provisioning ${prepared.needed} sprites ...`,
		);
		step += 1;
		for (const name of [
			"htd-game-server",
			...prepared.names.map((_, index) => `htd-game-player${index + 1}`),
		]) {
			await createSprite(name, {
				org: opts.org,
				...(name.startsWith("htd-game-player") ? { labels: ["app:htd"] } : {}),
			});
			created.push(name);
		}

		const provisioned = await loadSnapshot(opts);
		const world = provisioned.sprites.find(
			(sprite) => sprite.name === "htd-game-server",
		);
		if (!world?.url) throw new Error("the world sprite has no URL");
		const seats = prepared.names.map((_, index) =>
			provisioned.sprites.find(
				(sprite) => sprite.name === `htd-game-player${index + 1}`,
			),
		);
		if (seats.some((seat) => seat === undefined)) {
			throw new Error("a seat sprite is missing from the org after creation");
		}
		const seatSprites = seats as Sprite[];
		const worldUrl = world.url;

		stage = "installing the world";
		console.log(
			`\n[${step}/${total}] installing the world (the long step) ...`,
		);
		step += 1;
		await execSprite(
			"htd-game-server",
			`${cloneCommand(prepared.ref, opts.repoUrl)} && cd ~/repo && sh server.sh`,
			{
				org: opts.org,
				env: { HTD_JOIN_CODE: code },
				inherit: opts.verbose,
			},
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

		stage = "publishing the world";
		console.log(`\n[${step}/${total}] publishing the world ...`);
		step += 1;
		await setPublic("htd-game-server", { org: opts.org });
		await waitHealth(`${worldUrl}/health`);

		for (let index = 0; index < prepared.players; index += 1) {
			const name = prepared.names[index] ?? `Player ${index + 1}`;
			const seat = seatSprites[index];
			if (!seat) throw new Error(`seat ${index + 1} is missing`);
			stage = `installing ${seat.name}`;
			console.log(
				`\n[${step}/${total}] installing seat ${index + 1}/${prepared.players} · ${name} ...`,
			);
			await execSprite(
				seat.name,
				`${cloneCommand(prepared.ref, opts.repoUrl, "$HOME/.htd/runtime")} && bash "$HOME/.htd/runtime/play/opencode/install.sh" --repo "$HOME/.htd/runtime" --world-url ${q(
					`${worldUrl}/stdb/`,
				)} --name ${q(name)} --public-url ${q(seat.url)}`,
				{
					org: opts.org,
					env: {
						HTD_JOIN_CODE: code,
						...(opts.model ? { HTD_MODEL: opts.model } : {}),
					},
					inherit: opts.verbose,
				},
			);
			await setPublic(seat.name, { org: opts.org });
			await gate(seat.url, code, opts.verbose);
		}
		step += 1;

		stage = "checking the roster";
		console.log(`\n[${step}/${total}] checking the roster ...`);
		const state = await execSprite(
			"htd-game-player1",
			"cd ~ && ./htd daemon stop >/dev/null 2>&1; ./htd state",
			{ org: opts.org },
		);
		if (!new RegExp(`roster ${prepared.players}\\b`).test(state)) {
			throw new Error(
				`the roster did not reach ${prepared.players} players: ${state.trim()}`,
			);
		}

		await printCard(
			opts,
			prepared.players,
			prepared.names,
			seatSprites,
			code,
			worldUrl,
		);
		return 0;
	} catch (error) {
		const detail = messageOf(error);
		console.error("");
		console.error(`error: ${stage} failed.`);
		console.error(tail(detail));
		if (created.length === 0) {
			console.error("Nothing was created.");
		} else {
			console.error(
				`Removing ${created.length} sprite${created.length === 1 ? "" : "s"} ...`,
			);
			const left: string[] = [];
			for (const name of [...created].reverse()) {
				try {
					await destroySprite(name, { org: opts.org });
					console.error(`  removed ${name}`);
				} catch (cleanupError) {
					left.push(name);
					console.error(
						`  could not remove ${name}: ${messageOf(cleanupError)}`,
					);
				}
			}
			if (left.length > 0) {
				console.error(`Left behind: ${left.join(", ")}. Run host.sh destroy.`);
			} else {
				console.error("Nothing is left running.");
			}
		}
		return 1;
	} finally {
		process.removeListener("SIGINT", onInterrupt);
	}
}

async function status(opts: Options): Promise<number> {
	const snapshot = await loadSnapshot(opts);
	const present = gameSprites(snapshot);
	if (present.length === 0) {
		console.log("No game. Run host.sh to create one.");
		return 0;
	}
	const world = present.find((sprite) => sprite.name === "htd-game-server");
	const seats = present
		.filter((sprite) => sprite.name.startsWith("htd-game-player"))
		.sort((a, b) => a.name.localeCompare(b.name));
	console.log(`harness-td ${VERSION} · ${snapshot.org || "sprites"}`);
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

	const actual = await Promise.all(
		seats.map((seat) => readSeatName(seat.name, opts)),
	);
	const names = actual.map((name, index) => name ?? `Player ${index + 1}`);
	const model = seats[0] ? await readSeatModel(seats[0].name, opts) : null;
	if (world) {
		await printCard(opts, seats.length, names, seats, code, world.url, model);
	} else {
		console.log("\nWorld: (missing)");
	}
	return 0;
}

async function destroy(opts: Options): Promise<number> {
	const snapshot = await loadSnapshot(opts);
	const present = gameSprites(snapshot);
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
	const after = gameSprites(await loadSnapshot(opts));
	if (after.length > 0) {
		throw new Error(
			`destroy left ${after.map((sprite) => sprite.name).join(", ")}`,
		);
	}
	console.log("No game left.");
	return 0;
}

async function check(opts: Options): Promise<number> {
	const snapshot = await loadSnapshot(opts);
	const existing = gameSprites(snapshot);
	const others = snapshot.sprites.filter(
		(sprite) => !SPRITE_NAMES.includes(sprite.name),
	);
	const limits = [snapshot.runningLimit, snapshot.warmLimit].filter(
		(value): value is number => value !== undefined,
	);
	const limit = limits.length === 0 ? undefined : Math.min(...limits);
	const players = opts.players ?? 2;
	const names = namesFor(players, opts.names);
	const needed = players + 1;
	const available = availableSlots(
		limit,
		snapshot.sprites.length,
		existing.length,
	);
	const problem = fitProblem({
		players,
		needed,
		limit,
		available,
		others: others.map((sprite) => sprite.name),
	});
	const ref = opts.ref ?? resolveRef(REPO);
	let ok = true;
	const report = (good: boolean, label: string, detail = ""): void => {
		if (!good) ok = false;
		console.log(`${good ? "✓" : "✗"} ${label}${detail ? ` · ${detail}` : ""}`);
	};

	console.log(`harness-td ${VERSION}`);
	console.log(`node ${process.version}`);
	try {
		console.log(await spriteVersion());
	} catch (error) {
		report(false, "sprite CLI", messageOf(error));
	}
	console.log(`org ${snapshot.org || "(unknown)"}`);
	console.log(
		`sprites ${snapshot.sprites.length} · ${existing.length} game · ${others.length} other`,
	);
	if (limit === undefined) {
		console.log(`slots unknown · ${freePlanLine()}`);
	} else {
		console.log(
			`slots ${Math.max(0, available ?? 0)} available of ${limit} active/warm`,
		);
		console.log(freePlanLine());
	}
	report(problem === null, `players ${players} · needs ${needed} sprites`);
	if (problem) console.log(problem);
	report(
		names.length === players,
		"names",
		`${names.length} for ${players} players`,
	);
	try {
		report(
			await refExists(ref, opts.repoUrl),
			"ref",
			`${ref}${isSha(ref) ? " (commit)" : ""}`,
		);
	} catch {
		console.log(`? ref ${ref} · network unknown`);
	}
	if (existing.length > 0) {
		console.log(
			`! an existing game will be replaced: ${existing.map((sprite) => sprite.name).join(", ")}`,
		);
	}
	if (others.length > 0) {
		console.log(
			`! other sprites stay: ${others.map((sprite) => sprite.name).join(", ")}`,
		);
	}
	console.log(ok ? "\nready to create." : "\nnot ready; fix the ✗ lines.");
	return ok ? 0 : 1;
}

async function main(argv: string[]): Promise<number> {
	let opts: Options;
	try {
		opts = parse(argv);
	} catch (error) {
		console.error(`error: ${messageOf(error)}`);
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
		console.error(`error: ${messageOf(error)}`);
		process.exitCode = 1;
	});
