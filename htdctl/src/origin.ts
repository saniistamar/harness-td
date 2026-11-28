// The origin: where the world lives, and which database on it. The door
// speaks only `<origin>/stdb/` through the frontman (024 D1): never the
// SpacetimeDB port, never `/call`, never `/sql`.

export const DEFAULT_URL = "http://127.0.0.1:8080/stdb/";
export const DEFAULT_DB = "htd";

export interface Origin {
	/** Always trailing-slashed: the SDK joins relative segments. */
	readonly url: string;
	readonly db: string;
}

export interface OriginFlags {
	readonly url?: string | undefined;
	readonly db?: string | undefined;
}

export function normalizeOrigin(raw: string): string {
	return raw.endsWith("/") ? raw : `${raw}/`;
}

export function resolveOrigin(
	env: Readonly<Record<string, string | undefined>>,
	flags: OriginFlags,
	/** The credential's url (player.json): below the flag and the env. */
	credentialUrl?: string,
): Origin {
	return {
		url: normalizeOrigin(
			flags.url ?? env.HTD_URL ?? credentialUrl ?? DEFAULT_URL,
		),
		db: flags.db ?? env.HTD_DB ?? DEFAULT_DB,
	};
}

/** The state file's name: one daemon per origin and database. */
export function originKey(origin: Origin): string {
	let hash = 0xcbf29ce484222325n;
	const canonical = `${origin.url.replace("//localhost", "//127.0.0.1")}|${origin.db}`;
	for (const byte of new TextEncoder().encode(canonical)) {
		hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn;
	}
	return hash.toString(16).padStart(16, "0");
}
