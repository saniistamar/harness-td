import { run } from "./shell.ts";

export interface Sprite {
	readonly name: string;
	readonly url: string;
	readonly status: string;
	readonly auth: string;
}

export interface Snapshot {
	readonly org: string;
	readonly sprites: Sprite[];
	/** Organization-wide active sprite limit, when the API reports it. */
	readonly runningLimit?: number;
	/** Organization-wide warm sprite limit, when the API reports it. */
	readonly warmLimit?: number;
	readonly running: number;
	readonly warm: number;
	readonly cold: number;
}

export interface SpriteOptions {
	readonly org?: string;
	readonly labels?: readonly string[];
}

export const SPRITE_NAMES: string[] = [
	"htd-game-server",
	...Array.from({ length: 6 }, (_, index) => `htd-game-player${index + 1}`),
];

function withOrg(args: string[], org?: string): string[] {
	return org ? ["-o", org, ...args] : args;
}

interface RawSprite {
	readonly name?: string;
	readonly url?: string;
	readonly status?: string;
	readonly url_settings?: { readonly auth?: string };
}

interface RawList {
	readonly org?: { readonly name?: string } | string;
	readonly sprites?: RawSprite[] | null;
}

interface RawApi {
	readonly data?: RawSprite[] | null;
	readonly org?: {
		readonly name?: string;
		readonly running_limit?: number;
		readonly warm_limit?: number;
	};
	readonly running_limit?: number;
	readonly warm_limit?: number;
	readonly running?: number;
	readonly warm?: number;
	readonly cold?: number;
}

function toSprite(sprite: RawSprite): Sprite | null {
	if (!sprite.name) return null;
	return {
		name: sprite.name,
		url: sprite.url ?? "",
		status: sprite.status ?? "",
		auth: sprite.url_settings?.auth ?? "",
	};
}

function counts(sprites: readonly Sprite[]): {
	running: number;
	warm: number;
	cold: number;
} {
	return {
		running: sprites.filter((sprite) => sprite.status === "running").length,
		warm: sprites.filter((sprite) => sprite.status === "warm").length,
		cold: sprites.filter((sprite) => sprite.status === "cold").length,
	};
}

export async function listSnapshot(
	opts: SpriteOptions = {},
): Promise<Snapshot> {
	const out = await run("sprite", withOrg(["list", "--json"], opts.org));
	const data = JSON.parse(out) as RawList;
	const org = typeof data.org === "string" ? data.org : (data.org?.name ?? "");
	const sprites = (data.sprites ?? []).flatMap((sprite) => {
		const mapped = toSprite(sprite);
		return mapped ? [mapped] : [];
	});
	return { org, sprites, ...counts(sprites) };
}

/**
 * The org snapshot with its active and warm limits. `sprite list --json`
 * carries the sprites but not the limits; the raw list endpoint carries
 * both. Fall back to the JSON list on an older CLI or a transient API
 * failure, leaving the limits unknown.
 */
export async function orgSnapshot(opts: SpriteOptions = {}): Promise<Snapshot> {
	try {
		const out = await run(
			"sprite",
			withOrg(["api", "/v1/sprites", "--", "-s"], opts.org),
		);
		const data = JSON.parse(out) as RawApi;
		const sprites = (data.data ?? []).flatMap((sprite) => {
			const mapped = toSprite(sprite);
			return mapped ? [mapped] : [];
		});
		const tally = counts(sprites);
		return {
			org: data.org?.name ?? "",
			sprites,
			runningLimit: data.running_limit ?? data.org?.running_limit,
			warmLimit: data.warm_limit ?? data.org?.warm_limit,
			running: data.running ?? tally.running,
			warm: data.warm ?? tally.warm,
			cold: data.cold ?? tally.cold,
		};
	} catch {
		return listSnapshot(opts);
	}
}

export async function createSprite(
	name: string,
	opts: SpriteOptions = {},
): Promise<void> {
	const args = ["create", name, "--skip-console"];
	for (const label of opts.labels ?? []) args.push("--label", label);
	await run("sprite", withOrg(args, opts.org));
}

const pause = (ms: number): Promise<void> =>
	new Promise((resolve) => setTimeout(resolve, ms));

/** Publishing is idempotent, but the control plane intermittently times out
 * after the sprite is already running. Retry the update rather than tearing
 * down a complete party. */
export async function setPublic(
	name: string,
	opts: SpriteOptions = {},
): Promise<void> {
	const args = withOrg(
		["config", "update", "--url-auth", "public", name],
		opts.org,
	);
	let last: unknown;
	for (let attempt = 1; attempt <= 5; attempt += 1) {
		try {
			await run("sprite", args);
			return;
		} catch (error) {
			last = error;
			if (attempt < 5) await pause(attempt * 2_000);
		}
	}
	throw new Error(
		`could not publish ${name} after 5 attempts: ${
			last instanceof Error ? last.message : String(last)
		}`,
	);
}

export async function destroySprite(
	name: string,
	opts: SpriteOptions = {},
): Promise<void> {
	await run("sprite", withOrg(["destroy", "--force", name], opts.org));
}

export interface ExecOptions extends SpriteOptions {
	readonly env?: Readonly<Record<string, string>>;
	readonly inherit?: boolean;
}

export async function execSprite(
	name: string,
	command: string,
	opts: ExecOptions = {},
): Promise<string> {
	const args = ["exec", "-s", name, "--no-stdin"];
	if (opts.env) {
		const pairs = Object.entries(opts.env).map(
			([key, value]) => `${key}=${value}`,
		);
		if (pairs.length > 0) args.push("--env", pairs.join(","));
	}
	args.push("--", "bash", "-lc", command);
	return run("sprite", withOrg(args, opts.org), { inherit: opts.inherit });
}

export async function spriteVersion(): Promise<string> {
	return (await run("sprite", ["--version"])).trim();
}
