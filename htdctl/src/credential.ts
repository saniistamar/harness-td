// The credential (027 D13): `.htd/player.json` beside the agent, written by
// `htd init` — the join code, the minted id, the name, the colour. Every
// player verb carries (code, playerId) from it (D3); the system-shaped
// verbs (state, catalog, feed, watch) read without it. A holder of the
// code is who they say they are: there is no other secret (D2).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DoorError } from "./client.js";

export interface Credential {
	/** The workspace's own origin; the --url flag and HTD_URL still win. */
	readonly url?: string;
	readonly code: string;
	readonly playerId: number;
	readonly name: string;
	readonly colour: string;
}

const CREDENTIAL_FILE = "player.json";

/**
 * Reads the seat's credential. `HTD_PLAYER` wins; otherwise the seat's
 * `.htd/player.json`; the legacy root `player.json` remains readable for
 * an older workspace. Missing: null — the player verbs refuse and point
 * at `htd init`. A file that does not parse or lacks the fields is a
 * broken registration, refused loudly rather than silently ignored.
 */
export function readCredential(
	env: Readonly<Record<string, string | undefined>>,
	cwd = process.cwd(),
): Credential | null {
	const candidates = env.HTD_PLAYER
		? [env.HTD_PLAYER]
		: [join(cwd, ".htd", CREDENTIAL_FILE), join(cwd, CREDENTIAL_FILE)];
	const path = candidates.find((candidate) => existsSync(candidate));
	if (path === undefined) return null;
	let raw: string;
	try {
		raw = readFileSync(path, "utf8");
	} catch {
		return null;
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		throw new DoorError(`${path} does not parse — run \`htd init\` again`, 1);
	}
	if (typeof parsed !== "object" || parsed === null) {
		throw new DoorError(`${path} is not a credential — run \`htd init\``, 1);
	}
	const record = parsed as Record<string, unknown>;
	const code = record.code;
	const playerId = record.playerId;
	const name = record.name;
	if (
		typeof code !== "string" ||
		code.length === 0 ||
		typeof playerId !== "number" ||
		!Number.isInteger(playerId) ||
		typeof name !== "string" ||
		name.length === 0
	) {
		throw new DoorError(
			`${path} lacks code, playerId, or name — run \`htd init\` again`,
			1,
		);
	}
	return {
		...(typeof record.url === "string" && record.url.length > 0
			? { url: record.url }
			: {}),
		code,
		playerId,
		name,
		colour: typeof record.colour === "string" ? record.colour : "",
	};
}

/** The player verbs' refusal when no registration is beside the caller. */
export function credentialMissing(): DoorError {
	return new DoorError("no .htd/player.json here — run `htd init` first", 1);
}
