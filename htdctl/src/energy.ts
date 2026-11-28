// The energy pool and the placement rules, ported from the web's
// projections over the authored data files (024 D11: ported, not shared;
// parity tests run both). The server's refusal stays authority.

import economyJson from "../../data/game/economy.json" with { type: "json" };
import manifestJson from "../../data/game/manifest.json" with { type: "json" };
import nodesJson from "../../data/game/nodes.json" with { type: "json" };
import techTreeJson from "../../data/game/tech-tree.json" with { type: "json" };
import weaponsJson from "../../data/game/weapons.json" with { type: "json" };

interface NodeRecord {
	readonly key: string;
	readonly energy: number;
}
interface WeaponRecord {
	readonly id: string;
	readonly family: string;
	readonly energy: number;
}
interface TechRecord {
	readonly id: string;
	readonly effect: { readonly kind: string; readonly amount?: number };
}
interface ProgramNode {
	readonly id: string;
	readonly type: string;
}
interface ProgramEdge {
	readonly from: { readonly node: string; readonly pin: string };
	readonly to: { readonly node: string; readonly pin: string };
}
interface ProgramJson {
	readonly nodes: ReadonlyArray<ProgramNode>;
	readonly edges: ReadonlyArray<ProgramEdge>;
}

const NODE_ENERGY = new Map<string, number>(
	(nodesJson as ReadonlyArray<NodeRecord>).map((n) => [n.key, n.energy]),
);
const WEAPON_ENERGY = new Map<string, number>(
	(weaponsJson as ReadonlyArray<WeaponRecord>).map((w) => [w.id, w.energy]),
);
const TREE_BY_ID = new Map<string, TechRecord>(
	(techTreeJson as ReadonlyArray<TechRecord>).map((n) => [n.id, n]),
);

export const energyCapBase: number = manifestJson.energyCapBase;

export function energyCapOf(ownedTechs: ReadonlyArray<string>): number {
	let cap = energyCapBase;
	for (const id of ownedTechs) {
		const node = TREE_BY_ID.get(id);
		if (node !== undefined && node.effect.kind === "raiseEnergyCap") {
			cap += node.effect.amount ?? 0;
		}
	}
	return cap;
}

function wiredWeapons(program: ProgramJson): Set<string> {
	const byId = new Map(program.nodes.map((n) => [n.id, n.type]));
	const weaponNodes = new Set(["flow.fire", "value.lead"]);
	const wired = new Set<string>();
	for (const node of program.nodes) {
		if (!weaponNodes.has(node.type)) continue;
		for (const edge of program.edges) {
			if (edge.to.node !== node.id || edge.to.pin !== "weapon") continue;
			const descriptor = byId.get(edge.from.node);
			if (descriptor?.startsWith("weapon.")) {
				const family = descriptor.slice("weapon.".length);
				const weapon = (weaponsJson as ReadonlyArray<WeaponRecord>).find(
					(w) => w.family === family,
				);
				if (weapon !== undefined) wired.add(weapon.id);
			}
		}
	}
	return wired;
}

/** The program's draw; an unparseable program draws 0 (a staged row
 *  mid-flight — the server's refusal stays authority). */
export function programDraw(programJson: string): number {
	let wire: ProgramJson;
	try {
		wire = JSON.parse(programJson) as ProgramJson;
	} catch {
		return 0;
	}
	if (!Array.isArray(wire.nodes)) return 0;
	let draw = 0;
	for (const node of wire.nodes) {
		draw += NODE_ENERGY.get(node.type) ?? 0;
	}
	for (const weapon of wiredWeapons(wire)) {
		draw += WEAPON_ENERGY.get(weapon) ?? 0;
	}
	return draw;
}

export interface ModuleDraw {
	readonly live: number;
	readonly reserved: number;
}

export function energyPool(
	modules: ReadonlyArray<{
		readonly programJson: string;
		readonly pendingJson: string;
	}>,
	ownedTechs: ReadonlyArray<string>,
): {
	readonly live: number;
	readonly reserved: number;
	readonly cap: number;
	readonly draws: ReadonlyArray<ModuleDraw>;
} {
	let live = 0;
	let reserved = 0;
	const draws: Array<ModuleDraw> = [];
	for (const m of modules) {
		const moduleLive =
			m.programJson.length > 0 ? programDraw(m.programJson) : 0;
		const moduleReserved =
			m.pendingJson.length > 0 ? programDraw(m.pendingJson) : 0;
		live += moduleLive;
		reserved += moduleReserved;
		draws.push({ live: moduleLive, reserved: moduleReserved });
	}
	return { live, reserved, cap: energyCapOf(ownedTechs), draws };
}

/** Placement cost: base × exponent^(modules placed). */
export function placeCost(existing: number): number {
	return (
		economyJson.placementBase * economyJson.placementExponent ** existing
	);
}

/** The live module cap: the base plus every owned raise. */
export function moduleCapOf(ownedTechs: ReadonlyArray<string>): number {
	let cap = manifestJson.moduleCapBase;
	for (const id of ownedTechs) {
		const node = TREE_BY_ID.get(id);
		if (node !== undefined && node.effect.kind === "raiseModuleCap") {
			cap += node.effect.amount ?? 0;
		}
	}
	return cap;
}
