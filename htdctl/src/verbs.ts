// The verbs' bodies (024 D1's door, 027 D13's shape): each takes the door
// it speaks through — the loopback call, the credential, the printer —
// so the CLI stays a dispatcher and the tests can drive every verb
// against a fake daemon. Player verbs carry (code, playerId) from
// `player.json` (D3); without it they refuse pointing at `htd init`.
// The system-shaped verbs read without it.

import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { DoorError } from "./client.js";
import { type Credential, credentialMissing } from "./credential.js";
import {
	renderBoard,
	renderCatalog,
	renderFeed,
	renderJoin,
	renderPrograms,
	renderState,
	renderWrite,
} from "./render.js";
import type {
	BoardData,
	CatalogData,
	FeedData,
	JoinOutcome,
	LoadResult,
	StateData,
	WriteResult,
} from "./types.js";

export interface Door {
	readonly call: <T>(route: string, body?: unknown) => Promise<T>;
	readonly credential: Credential | null;
	readonly print: (text: string) => void;
}

/** The credential a player verb needs, or the `htd init` refusal. */
function needCredential(door: Door): Credential {
	if (door.credential === null) throw credentialMissing();
	return door.credential;
}

export async function stateVerb(
	door: Door,
	flags: ReadonlyMap<string, string | true>,
): Promise<number> {
	if (flags.has("--programs")) {
		const response = await door.call<{
			programs: ReadonlyArray<{
				id: number;
				live: boolean;
				staged: boolean;
				program: string;
				pending: string;
			}>;
			stamp: string;
		}>("/programs");
		door.print(renderPrograms(response.programs, response.stamp));
		return 0;
	}
	const credential = door.credential;
	const data = await door.call<StateData>("/state", {
		...(credential === null ? {} : { playerId: credential.playerId }),
	});
	door.print(renderState(data));
	if (flags.has("--board")) {
		const board = await door.call<{ board: BoardData; stamp: string }>(
			"/board",
		);
		door.print("");
		door.print(renderBoard(board.board));
		door.print(board.stamp);
	}
	return 0;
}

export async function catalogVerb(
	door: Door,
	args: ReadonlyArray<string>,
): Promise<number> {
	const response = await door.call<{ catalog: CatalogData; stamp: string }>(
		"/catalog",
		{ name: args[0], id: args[1] },
	);
	door.print(renderCatalog(response.catalog));
	door.print(response.stamp);
	return response.catalog.rows.length === 0 ? 1 : 0;
}

export async function feedVerb(
	door: Door,
	args: ReadonlyArray<string>,
	flags: ReadonlyMap<string, string | true>,
): Promise<number> {
	const credential = door.credential;
	const response = await door.call<{
		feed: FeedData;
		stamp: string;
		names?: Record<string, string>;
	}>("/feed", {
		n: args[0] === undefined ? undefined : Number(args[0]),
		since: flagText(flags, "--since"),
	});
	door.print(
		renderFeed(
			response.feed,
			response.stamp,
			credential?.playerId,
			response.names,
		),
	);
	return 0;
}

export async function joinVerb(
	door: Door,
	args: ReadonlyArray<string>,
	flags: ReadonlyMap<string, string | true> = new Map(),
): Promise<number> {
	const usage = "htdctl join <code> <name> [--site-url <url>]";
	requireArgs(args, 2, usage);
	const code = args[0] ?? "";
	const name = args.slice(1).join(" ");
	const siteUrl = flagText(flags, "--site-url") ?? "";
	const response = await door.call<{
		write: WriteResult;
		player: JoinOutcome | null;
		stamp: string;
	}>("/join", { code, name, siteUrl });
	if (!response.write.ok) {
		door.print(renderWrite(response.write, response.stamp));
		return 1;
	}
	// The minted seat is the point of the verb; its absence is a daemon
	// that never saw the players row.
	if (response.player === null) {
		throw new DoorError("the roster row never landed — try `htdctl state`", 1);
	}
	door.print(renderJoin(response.player, response.stamp));
	return 0;
}

export async function nameVerb(
	door: Door,
	args: ReadonlyArray<string>,
): Promise<number> {
	const credential = needCredential(door);
	const displayName = args.join(" ");
	const response = await door.call<{ write: WriteResult; stamp: string }>(
		"/name",
		{
			code: credential.code,
			playerId: credential.playerId,
			displayName,
		},
	);
	return reportWrite(door, response.write, response.stamp);
}

export async function startVerb(door: Door): Promise<number> {
	const response = await door.call<{ write: WriteResult; stamp: string }>(
		"/start",
		{},
	);
	door.print(renderWrite(response.write, response.stamp));
	return response.write.ok ? 0 : 1;
}

export async function loadVerb(
	door: Door,
	args: ReadonlyArray<string>,
	flags: ReadonlyMap<string, string | true>,
): Promise<number> {
	const credential = needCredential(door);
	const usage =
		"htdctl load <file> --tower <id> [--comment <text>] [--anchor <x,y>]";
	requireArgs(args, 1, usage);
	const file = args[0] ?? "";
	const towerText = flagText(flags, "--tower");
	if (towerText === undefined) {
		throw new DoorError(`usage: ${usage} (the tower is --tower now)`, 2);
	}
	const towerId = parseNumber(towerText, usage);
	const programJson = readFileSync(file, "utf8");
	// The label is the file's stem (027 D13): `boot.json` loads as `boot`.
	const label = basename(file, extname(file));
	const response = await door.call<{ load: LoadResult; stamp: string }>(
		"/load",
		{
			code: credential.code,
			playerId: credential.playerId,
			tower: towerId,
			program: programJson,
			label,
			...commentOf(flags),
		},
	);
	const row = response.load.row;
	door.print(
		`${response.load.ok ? "accepted" : "refused"} · ${row === null ? `tower ${towerId}` : row.text}`,
	);
	door.print(response.stamp);
	return response.load.ok ? 0 : 1;
}

export async function placeVerb(
	door: Door,
	args: ReadonlyArray<string>,
	flags: ReadonlyMap<string, string | true>,
): Promise<number> {
	const credential = needCredential(door);
	const usage = "htdctl place <x> <y> [--comment <text>] [--anchor <x,y>]";
	requireArgs(args, 2, usage);
	const x = parseNumber(args[0], usage);
	const y = parseNumber(args[1], usage);
	const response = await door.call<{ write: WriteResult; stamp: string }>(
		"/place",
		{
			code: credential.code,
			playerId: credential.playerId,
			x,
			y,
			...commentOf(flags),
		},
	);
	return reportWrite(door, response.write, response.stamp);
}

export async function removeVerb(
	door: Door,
	args: ReadonlyArray<string>,
	flags: ReadonlyMap<string, string | true>,
): Promise<number> {
	const credential = needCredential(door);
	const usage = "htdctl remove <tower> [--comment <text>] [--anchor <x,y>]";
	requireArgs(args, 1, usage);
	const towerId = parseNumber(args[0], usage);
	const response = await door.call<{ write: WriteResult; stamp: string }>(
		"/remove",
		{
			code: credential.code,
			playerId: credential.playerId,
			tower: towerId,
			...commentOf(flags),
		},
	);
	return reportWrite(door, response.write, response.stamp);
}

export async function postVerb(
	door: Door,
	args: ReadonlyArray<string>,
	flags: ReadonlyMap<string, string | true>,
): Promise<number> {
	const credential = needCredential(door);
	const usage = "htdctl post <text> [--anchor <x,y>]";
	requireArgs(args, 1, usage);
	const anchor = commentOf(flags);
	const response = await door.call<{ write: WriteResult; stamp: string }>(
		"/post",
		{
			code: credential.code,
			playerId: credential.playerId,
			text: args.join(" "),
			anchorX: anchor.anchorX,
			anchorY: anchor.anchorY,
			anchored: anchor.anchored,
		},
	);
	return reportWrite(door, response.write, response.stamp);
}

export async function resetVerb(
	door: Door,
	flags: ReadonlyMap<string, string | true>,
): Promise<number> {
	const credential = needCredential(door);
	const response = await door.call<{ write: WriteResult; stamp: string }>(
		"/reset",
		{
			code: credential.code,
			playerId: credential.playerId,
			...commentOf(flags),
		},
	);
	return reportWrite(door, response.write, response.stamp);
}

// ---- shared pieces ----

export function requireArgs(
	args: ReadonlyArray<string>,
	count: number,
	usage: string,
): void {
	if (args.length < count) {
		throw new DoorError(`usage: ${usage}`, 2);
	}
}

export function parseNumber(text: string | undefined, usage: string): number {
	if (text === undefined) throw new DoorError(`usage: ${usage}`, 2);
	const value = Number(text);
	if (!Number.isFinite(value)) throw new DoorError(`not a number: ${text}`, 2);
	return value;
}

const flagText = (
	flags: ReadonlyMap<string, string | true>,
	name: string,
): string | undefined => {
	const value = flags.get(name);
	return typeof value === "string" ? value : undefined;
};

/** A player action's optional note and arena anchor. `--anchor x,y` is
 *  display-only: the sim clamps it and the browser shows a short popup at
 *  that point. */
function commentOf(flags: ReadonlyMap<string, string | true>): {
	comment: string;
	anchorX: number;
	anchorY: number;
	anchored: boolean;
} {
	const comment = flagText(flags, "--comment") ?? "";
	const anchor = flagText(flags, "--anchor");
	if (anchor === undefined) {
		return { comment, anchorX: 0, anchorY: 0, anchored: false };
	}
	const parts = anchor.split(",").map((part) => Number(part.trim()));
	const [x, y] = parts;
	if (
		parts.length !== 2 ||
		x === undefined ||
		y === undefined ||
		!Number.isFinite(x) ||
		!Number.isFinite(y)
	) {
		throw new DoorError(`not an anchor: ${anchor} (use x,y)`, 2);
	}
	return { comment, anchorX: x, anchorY: y, anchored: true };
}

function reportWrite(door: Door, write: WriteResult, stamp: string): number {
	door.print(renderWrite(write, stamp));
	return write.ok ? 0 : 1;
}
