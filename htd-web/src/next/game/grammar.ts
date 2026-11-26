// The wave's roll grammar (008 P7.3): `modifierLine` moved here from the old
// `src/render/hud.ts` (its five tests came with it, adapted to the shell's
// summary shape; the old module keeps its export for the old tests, 008
// D18). 006 D2 carried over: the wave's rolled modifier in the module's
// voice. Null when the roll is the untouched default — nothing to say.

import type { HudModifierRow } from "../message";

const fmt = (value: number): string => String(Math.round(value * 100) / 100);

export const modifierLine = (
	modifier: HudModifierRow | null,
): string | null => {
	if (modifier === null) return null;
	const kind =
		modifier.event.tag === "None" ? "steady" : modifier.event.tag.toLowerCase();
	const live = (value: number): boolean => fmt(value) !== "1";
	let parts: Array<string>;
	if (kind === "surge") {
		parts = [`spawns ×${fmt(modifier.spawnIntervalMult)} slower`];
	} else if (kind === "armored") {
		parts = [
			`HP ×${fmt(modifier.hpMult)}`,
			`speed ×${fmt(modifier.speedMult)}`,
		];
	} else if (kind === "swarm") {
		parts = [
			`speed ×${fmt(modifier.speedMult)}`,
			`HP ×${fmt(modifier.hpMult)}`,
		];
	} else {
		const mults = [
			modifier.spawnIntervalMult,
			modifier.hpMult,
			modifier.speedMult,
		];
		parts = [
			`spawns ×${fmt(modifier.spawnIntervalMult)}`,
			`HP ×${fmt(modifier.hpMult)}`,
			`speed ×${fmt(modifier.speedMult)}`,
		].filter((_, index) => live(mults[index] ?? 1));
		if (parts.length === 0 && !modifier.elites) return null;
	}
	const body = parts.join(" · ");
	const elites = modifier.elites ? (body === "" ? "elites" : " · elites") : "";
	return `${kind} — ${body}${elites}`;
};
