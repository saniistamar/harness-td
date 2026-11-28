// The tech-tree data and the records-column summary. The full DAG lives in
// views/tree-screen.ts; this module reads the authored tree and states the
// owned/available/locked rule both surfaces share.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import techTreeJson from "../../../data/game/tech-tree.json";
import type { Model } from "../main";
import { Message } from "../message";

/** One authored tree record — the schema's shape. */
export interface TechRecord {
	id: string;
	label: string;
	branch: string;
	effect: { kind: string; amount?: number; weapon?: string; node?: string };
	cost: number;
	prerequisites: string[];
	tier: number;
	/** The repeatable cap ladders: cost multiplies by `growth` per tier past
	 *  1; `bound` caps a ladder's purchases. */
	ladder?: { growth: number; bound?: number };
}

export const TREE: ReadonlyArray<TechRecord> = techTreeJson;

export const BRANCHES = ["energy", "modules", "weapons", "utility"] as const;

export const ladderCostText = (node: TechRecord): string => {
	if (node.ladder === undefined) return `${node.cost}`;
	const bound =
		node.ladder.bound === undefined
			? "unbounded"
			: `bound ${node.ladder.bound}`;
	return `${node.cost} ×${node.ladder.growth} per tier · ${bound}`;
};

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
 *  locked. */
export const nodeState = (
	node: TechRecord,
	owned: ReadonlyArray<string>,
): "owned" | "available" | "locked" => {
	if (owned.includes(node.id)) return "owned";
	return node.prerequisites.every((p) => owned.includes(p))
		? "available"
		: "locked";
};

const branchLine = (
	model: Model,
	branch: (typeof BRANCHES)[number],
	h: HtmlBuilder<Message>,
): Html => {
	const nodes = Arr.filter(TREE, (node) => node.branch === branch);
	const owned = Arr.filter(nodes, (node) =>
		model.hud.ownedTechs.includes(node.id),
	);
	const next = Arr.findFirst(
		nodes,
		(node) => nodeState(node, model.hud.ownedTechs) === "available",
	);
	return h.div(
		[h.Class("tree-summary-row")],
		[
			h.span([h.Class("tree-summary-branch")], [branch]),
			h.span(
				[h.Class("tree-summary-count")],
				[`${owned.length}/${nodes.length}`],
			),
			h.span(
				[h.Class("tree-summary-next")],
				[
					Option.isSome(next)
						? `next · ${next.value.label}`
						: owned.length === nodes.length
							? "complete"
							: "locked",
				],
			),
		],
	);
};

/** The records-column summary: a header that opens the full DAG and the
 *  branch read. */
export const treeSummaryView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.section(
		[h.Class("tree tree-summary"), h.Attribute("aria-label", "tech tree")],
		[
			h.button(
				[
					h.Class("records-head"),
					h.OnClick(Message.Navigated({ screen: "tree" })),
				],
				["tech tree"],
			),
			...BRANCHES.map((branch) => branchLine(model, branch, h)),
		],
	);
