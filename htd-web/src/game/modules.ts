// The Module read (027 D12): what a Tower's loaded program is and what it
// draws. The draw mirrors the sim's own pricing (`content/mod.rs`
// `program_energy_draw`: the nodes' energies plus each distinct weapon
// wired into a fire or a lead) off the data home — never a TS constant.

import nodesJson from "../../../data/game/nodes.json";
import weaponsJson from "../../../data/game/weapons.json";
import type { ProgramJson } from "../editor/types";

interface NodeRecord {
	readonly key: string;
	readonly energy: number;
}
interface WeaponRecord {
	readonly id: string;
	/** The family key the descriptor node suffix names. */
	readonly family: string;
	readonly energy: number;
}

const NODES = nodesJson as ReadonlyArray<NodeRecord>;
const WEAPONS = weaponsJson as ReadonlyArray<WeaponRecord>;

/** The weapon record behind a descriptor node key (`weapon.<family>`) —
 *  the mirror of `weapon_for_descriptor`. */
const weaponOfDescriptor = (key: string): WeaponRecord | null => {
	const family = key.startsWith("weapon.") ? key.slice("weapon.".length) : null;
	if (family === null) return null;
	return WEAPONS.find((weapon) => weapon.family === family) ?? null;
};

const parse = (programJson: string): ProgramJson | null => {
	if (programJson.length === 0) return null;
	try {
		const program = JSON.parse(programJson) as ProgramJson;
		if (!Array.isArray(program.nodes) || !Array.isArray(program.edges)) {
			return null;
		}
		return program;
	} catch {
		return null;
	}
};

/** The descriptor wired into a fire or a lead's weapon pin, as the node id
 *  whose record prices it — null when the pin is bare. */
const wiredWeapon = (
	program: ProgramJson,
	node: ProgramJson["nodes"][number],
): WeaponRecord | null => {
	const source = program.edges.find(
		(edge) => edge.to.node === node.id && edge.to.pin === "weapon",
	)?.from.node;
	if (source === undefined) return null;
	const descriptor = program.nodes.find((n) => n.id === source);
	return descriptor === undefined ? null : weaponOfDescriptor(descriptor.type);
};

/** The program's energy draw — the pricing the sim applies at load and
 *  the Feed's load rows carry (`draw: N`). */
export const programDraw = (programJson: string): number => {
	const program = parse(programJson);
	if (program === null) return 0;
	let draw = 0;
	const wired = new Set<string>();
	for (const node of program.nodes) {
		draw += NODES.find((def) => def.key === node.type)?.energy ?? 0;
		if (node.type !== "flow.fire" && node.type !== "value.lead") continue;
		const weapon = wiredWeapon(program, node);
		if (weapon !== null) wired.add(weapon.id);
	}
	for (const id of wired) {
		draw += WEAPONS.find((weapon) => weapon.id === id)?.energy ?? 0;
	}
	return draw;
};

/** The Module's description (the PNG list's field): the program's shape —
 *  its node count and the weapon families it fires. Empty on no program. */
export const moduleSummary = (programJson: string): string => {
	const program = parse(programJson);
	if (program === null) return "";
	const families: string[] = [];
	for (const node of program.nodes) {
		if (node.type !== "flow.fire" && node.type !== "value.lead") continue;
		const weapon = wiredWeapon(program, node);
		if (weapon !== null && !families.includes(weapon.family)) {
			families.push(weapon.family);
		}
	}
	const weapons = families.length > 0 ? ` · ${families.join(" + ")}` : "";
	return `${program.nodes.length} nodes${weapons}`;
};
