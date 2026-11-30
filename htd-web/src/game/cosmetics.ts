// Module cosmetics: the client-side, gameplay-free read of a Module's
// `cosmetics` block. The sim stores the program verbatim and never reads
// this block; the arena and the sound kit do. Unknown keys or values fall
// back to the standard read, so a typo is a quiet default, never a refusal.

import { PALETTE } from "../tokens";

export type TowerSkin = "standard" | "ember" | "prism" | "verdant";
export type ProjectileSkin = "standard" | "spark" | "comet";
export type FireSound = "standard" | "bright" | "heavy";

export interface Cosmetics {
	readonly tower: TowerSkin;
	readonly projectile: ProjectileSkin;
	readonly sound: FireSound;
}

export const DEFAULT_COSMETICS: Cosmetics = {
	tower: "standard",
	projectile: "standard",
	sound: "standard",
};

const TOWER_SKINS: Readonly<Record<TowerSkin, string | null>> = {
	standard: null,
	ember: PALETTE.danger,
	prism: PALETTE.warn,
	verdant: PALETTE.ok,
};

const PROJECTILE_SKINS: ReadonlySet<ProjectileSkin> = new Set([
	"standard",
	"spark",
	"comet",
]);
const FIRE_SOUNDS: ReadonlySet<FireSound> = new Set([
	"standard",
	"bright",
	"heavy",
]);

const oneOf = <T extends string>(
	value: unknown,
	allowed: ReadonlySet<T>,
	fallback: T,
): T => (typeof value === "string" && allowed.has(value as T) ? (value as T) : fallback);

/** The tower skin's accent hue; null leaves the owner's fill untouched. */
export const towerSkinColour = (skin: TowerSkin): string | null =>
	TOWER_SKINS[skin];

/** The Module's cosmetics block, with defaults. */
export function cosmeticsOf(programJson: string): Cosmetics {
	let raw: unknown;
	try {
		raw = JSON.parse(programJson);
	} catch {
		return DEFAULT_COSMETICS;
	}
	if (typeof raw !== "object" || raw === null) return DEFAULT_COSMETICS;
	const block = (raw as { cosmetics?: unknown }).cosmetics;
	if (typeof block !== "object" || block === null) return DEFAULT_COSMETICS;
	const value = block as Record<string, unknown>;
	const tower = oneOf<TowerSkin>(
		value.tower,
		new Set(["standard", "ember", "prism", "verdant"]),
		"standard",
	);
	return {
		tower,
		projectile: oneOf<ProjectileSkin>(
			value.projectile,
			PROJECTILE_SKINS,
			"standard",
		),
		sound: oneOf<FireSound>(value.sound, FIRE_SOUNDS, "standard"),
	};
}

/** The node ids whose entry is a shot: the fire frame is the visible
 *  beat the arena can hear, since the sim publishes no shot rows. */
export function fireNodesOf(programJson: string): ReadonlySet<string> {
	const out = new Set<string>();
	try {
		const raw = JSON.parse(programJson) as {
			nodes?: ReadonlyArray<{ id?: unknown; type?: unknown }>;
		};
		for (const node of raw.nodes ?? []) {
			if (
				typeof node.id === "string" &&
				node.type === "flow.fire"
			) {
				out.add(node.id);
			}
		}
	} catch {
		// an unparseable program has no fire beat
	}
	return out;
}
