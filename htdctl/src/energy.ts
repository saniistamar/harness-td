// The energy draw projection and the placement price, ported from the
// web's projections over the authored data files (024 D11: ported, not
// shared; parity tests run both). The caps live on the players row now
// (027 D6/R29 — base + tier × amount is the sim's arithmetic); the door
// reads them, it does not re-derive them. The service's refusal stays
// authority.

import economyJson from "../../data/game/economy.json" with { type: "json" };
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
 *  mid-flight — the service's refusal stays authority). */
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

export interface TowerDraw {
	readonly live: number;
	readonly reserved: number;
}

export interface EnergyPool {
	readonly live: number;
	readonly reserved: number;
	readonly draws: ReadonlyArray<TowerDraw>;
}

export function energyPool(
	towers: ReadonlyArray<{
		readonly programJson: string;
		readonly pendingJson: string;
	}>,
): EnergyPool {
	let live = 0;
	let reserved = 0;
	const draws: Array<TowerDraw> = [];
	for (const m of towers) {
		const towerLive = m.programJson.length > 0 ? programDraw(m.programJson) : 0;
		const towerReserved =
			m.pendingJson.length > 0 ? programDraw(m.pendingJson) : 0;
		live += towerLive;
		reserved += towerReserved;
		draws.push({ live: towerLive, reserved: towerReserved });
	}
	return { live, reserved, draws };
}

/** Placement cost: base × exponent^(towers placed). */
export function placeCost(existing: number): number {
	return economyJson.placementBase * economyJson.placementExponent ** existing;
}

interface LadderNode {
	readonly id: string;
	readonly label: string;
	readonly cost: number;
	readonly ladder?: { readonly growth: number; readonly bound?: number };
}

/** The ladder's next tier as the door shows it: the label, the next
 *  tier's price cost × growth^tiers held, the bound (027 R29 — the chain
 *  closes at the bound; the caller reads `bound` to say `maxed`). */
export function ladderOf(
	nodeId: string,
	tiers: number,
): {
	readonly label: string;
	readonly cost: number;
	readonly bound: number | null;
} | null {
	const node = (techTreeJson as ReadonlyArray<LadderNode>).find(
		(n) => n.id === nodeId,
	);
	if (node === undefined || node.ladder === undefined) return null;
	return {
		label: node.label,
		cost: node.cost * node.ladder.growth ** tiers,
		bound: node.ladder.bound ?? null,
	};
}
