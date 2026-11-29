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

export async function listSnapshot(
	opts: SpriteOptions = {},
): Promise<Snapshot> {
	const out = await run("sprite", withOrg(["list", "--json"], opts.org));
	const data = JSON.parse(out) as RawList;
	const org = typeof data.org === "string" ? data.org : (data.org?.name ?? "");
	const sprites = (data.sprites ?? []).flatMap((sprite) =>
		sprite.name
			? [
					{
						name: sprite.name,
						url: sprite.url ?? "",
						status: sprite.status ?? "",
						auth: sprite.url_settings?.auth ?? "",
					},
				]
			: [],
	);
	return { org, sprites };
}

export async function createSprite(
	name: string,
	opts: SpriteOptions = {},
): Promise<void> {
	const args = ["create", name, "--skip-console"];
	for (const label of opts.labels ?? []) args.push("--label", label);
	await run("sprite", withOrg(args, opts.org), {
		inherit: true,
	});
}

export async function setPublic(
	name: string,
	opts: SpriteOptions = {},
): Promise<void> {
	await run(
		"sprite",
		withOrg(["config", "update", "--url-auth", "public", name], opts.org),
	);
}

export async function destroySprite(
	name: string,
	opts: SpriteOptions = {},
): Promise<void> {
	await run("sprite", withOrg(["destroy", "--force", name], opts.org), {
		inherit: true,
	});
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
