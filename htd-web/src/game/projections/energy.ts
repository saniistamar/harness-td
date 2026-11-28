// The shared energy pool, read on the client (019 P6.5). The mirror of the
// module's own arithmetic — world.rs `energy_cap` and
// `Content::program_energy_draw` (reducers.rs `load_refusal` measures with
// them): the cap is the authored base plus every owned raise, the draw is
// the catalog energy of every node plus the record energy of each weapon
// wired into a `flow.fire` / `value.lead` weapon pin (both wired weapons
// draw whether selected or not; breadth competes with depth). The server's
// refusal stays authority; this projection reads the same rows it would.

import manifestJson from "../../../../data/game/manifest.json";
import nodesJson from "../../../../data/game/nodes.json";
import techTreeJson from "../../../../data/game/tech-tree.json";
import weaponsJson from "../../../../data/game/weapons.json";
import type { ProgramJson } from "../../editor/types";
import type { Module } from "../../module_bindings/types";

/** The authored catalog energies, keyed by registry key / weapon id. */
const NODE_ENERGY = new Map<string, number>(
	nodesJson.map((n) => [n.key, n.energy]),
);
const WEAPON_ENERGY = new Map<string, number>(
	weaponsJson.map((w) => [w.id, w.energy]),
);
/** The authored tree raises, keyed by node id. */
const TREE_BY_ID = new Map(techTreeJson.map((n) => [n.id, n]));

/** The shared pool's cap: the authored base plus every owned
 *  `raiseEnergyCap` (the mirror of world.rs::energy_cap). */
export function energyCapOf(ownedTechs: ReadonlyArray<string>): number {
	let cap = manifestJson.energyCapBase;
	for (const id of ownedTechs) {
		const node = TREE_BY_ID.get(id);
		if (node !== undefined && node.effect.kind === "raiseEnergyCap") {
			cap += node.effect.amount ?? 0;
		}
	}
	return cap;
}

/** The live module cap: the authored base plus every owned raise (024 D7). */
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

/** One wired weapon per id: the descriptor output into a weapon pin. */
function wiredWeapons(program: ProgramJson): Set<string> {
	const byId = new Map(program.nodes.map((n) => [n.id, n.type]));
	const weaponNodes = new Set(["flow.fire", "value.lead"]);
	const wired = new Set<string>();
	for (const node of program.nodes) {
		if (!weaponNodes.has(node.type)) continue;
		for (const edge of program.edges) {
			if (edge.to.node !== node.id || edge.to.pin !== "weapon") continue;
			// R38: the descriptor keys ride the family names — `weapon.bullet`
			// resolves the `bolt` record through the family.
			const descriptor = byId.get(edge.from.node);
			if (descriptor?.startsWith("weapon.")) {
				const family = descriptor.slice("weapon.".length);
				const weapon = weaponsJson.find((w) => w.family === family);
				if (weapon !== undefined) wired.add(weapon.id);
			}
		}
	}
	return wired;
}

/** The program's energy draw (019 P4.5, R42): every node's catalog energy
 *  plus each wired weapon's record energy. A program the client cannot
 *  parse (a staged row mid-flight) draws 0 — the server's refusal stays
 *  authority; the meter only reads rows the module accepted into rows. */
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

/** One module's contribution to the pool. */
export interface ModuleDraw {
	readonly live: number;
	readonly reserved: number;
}

/** The pool as the rows carry it: the live programs' committed draw, the
 *  staged reservations on top (a staged load reserves its draw until the
 *  swap lands), the cap the owned tree buys, and each module's own draw for
 *  the roster and the inspector. One parse per program per frame. */
export function energyPool(
	modules: ReadonlyArray<Module>,
	ownedTechs: ReadonlyArray<string>,
): {
	live: number;
	reserved: number;
	cap: number;
	draws: ReadonlyArray<ModuleDraw>;
} {
	let live = 0;
	let reserved = 0;
	const draws: ModuleDraw[] = [];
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
