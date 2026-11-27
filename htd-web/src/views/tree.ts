// The tech tree view (019 P6.4): read-only, drawn straight from
// data/game/tech-tree.json. The authored tiers render as authored: the
// one-off nodes in their branch tier order, and the repeatable ladders
// (energyTier — cost doubles per tier, unbounded; moduleTier — bounded by
// the authored bound) rendered as their tier rule, not as one node. Owned
// nodes fill (the world row's owned set); everything else is hollow. No
// purchase UI: the agent buys, the browser reads. Pure in the model —
// the data import is the authored tree, the owned set rides the summary.

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import techTreeJson from "../../../data/game/tech-tree.json";
import type { Model } from "../main";
import type { Message } from "../message";
/** One authored tree record — the schema's shape (the fields the view
 *  draws; the sim reads the rest). */
export interface TechRecord {
	id: string;
	label: string;
	branch: string;
	effect: { kind: string; amount?: number; weapon?: string; node?: string };
	cost: number;
	prerequisites: string[];
	tier: number;
	/** The repeatable cap ladders: cost multiplies by `growth` per tier
	 *  past 1; `bound` caps a ladder's purchases (moduleTier), an absent
	 *  bound is unbounded (energyTier). */
	ladder?: { growth: number; bound?: number };
}

export const TREE: ReadonlyArray<TechRecord> = techTreeJson;

const BRANCHES = ["energy", "modules", "weapons", "utility"] as const;

/** The authored branch labels for the ladder ids (the two cap ladders sit
 *  beside their branch's one-offs). */
export const ladderCostText = (node: TechRecord): string => {
	if (node.ladder === undefined) return `${node.cost}`;
	const bound =
		node.ladder.bound === undefined
			? "unbounded"
			: `bound ${node.ladder.bound}`;
	return `${node.cost} ×${node.ladder.growth} per tier · ${bound}`;
};

/** The effect line, from the data. */
export const effectText = (node: TechRecord): string => {
	if (node.effect.kind === "raiseEnergyCap")
		return `cap +${node.effect.amount}`;
	if (node.effect.kind === "raiseModuleCap")
		return `cap +${node.effect.amount}`;
	if (node.effect.kind === "unlockWeapon")
		return `unlock ${node.effect.weapon}`;
	if (node.effect.kind === "unlockNode") return `unlock ${node.effect.node}`;
	return node.effect.kind;
};

/** The owned ids split the tree: filled owned, hollow available, dashed
 *  locked (a prerequisite not yet owned — DESIGN.md's state language). */
export const nodeState = (
	node: TechRecord,
	owned: ReadonlyArray<string>,
): "owned" | "available" | "locked" => {
	if (owned.includes(node.id)) return "owned";
	return node.prerequisites.every((p) => owned.includes(p))
		? "available"
		: "locked";
};

const nodeRow = (
	h: HtmlBuilder<Message>,
	node: TechRecord,
	owned: ReadonlyArray<string>,
): Html => {
	const state = nodeState(node, owned);
	const ladder = node.ladder !== undefined;
	return h.div(
		[
			h.Class(
				[
					"tree-node",
					state === "owned"
						? "tree-owned"
						: state === "available"
							? "tree-available"
							: "tree-locked",
				].join(" "),
			),
			h.Attribute(
				"aria-label",
				`${node.label} — ${ladderCostText(node)} — ${effectText(node)} — ${state}`,
			),
		],
		[
			h.span([h.Class("tree-label")], [node.label]),
			h.span(
				[h.Class("tree-effect")],
				[
					`${effectText(node)}${ladder ? ` · ${ladderCostText(node)}` : ` · ${node.cost}`}`,
				],
			),
			node.prerequisites.length > 0
				? h.span(
						[h.Class("tree-prereq")],
						[`← ${node.prerequisites.join(", ")}`],
					)
				: h.span([h.Class("tree-prereq")], [""]),
		],
	);
};

const branchView = (
	h: HtmlBuilder<Message>,
	branch: (typeof BRANCHES)[number],
	nodes: ReadonlyArray<TechRecord>,
	owned: ReadonlyArray<string>,
): Html =>
	h.div(
		[h.Class("tree-branch"), h.Attribute("aria-label", `${branch} branch`)],
		[
			h.div([h.Class("journal-head")], [branch]),
			// Tier order is the authored order within a branch; the tiers
			// render with their authored number (019 P6.4: as authored).
			...[...nodes]
				.sort((a, b) => a.tier - b.tier)
				.map((node) => nodeRow(h, node, owned)),
		],
	);

export const treeView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const owned = model.hud.ownedTechs;
	return h.aside(
		[
			h.Class("tree board-down:tree-stacked"),
			h.Attribute("aria-label", "tech tree"),
		],
		[
			h.div([h.Class("board-plate")], ["tech tree"]),
			...BRANCHES.flatMap((branch) => {
				const nodes = Arr.filter(TREE, (n) => n.branch === branch);
				return nodes.length === 0 ? [] : [branchView(h, branch, nodes, owned)];
			}),
		],
	);
};
