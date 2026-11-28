// The two scaling ladders (027 D8/R29) as the data home authors them:
// tech-tree.json's ladder nodes are the whole upgrade tree — the browser
// reads their prices for the Upgrades screen's bars and detail panel; the
// agent buys. The next tier's price mirrors reducers.rs
// (`cost × growth^tiers`).

import treeJson from "../../../data/game/tech-tree.json";

interface TreeNode {
	readonly id: string;
	readonly label: string;
	readonly cost: number;
	readonly effect: { readonly kind: string; readonly amount: number };
	readonly ladder: { readonly growth: number; readonly bound?: number } | null;
}

export interface LadderNode {
	/** The node id the player row's tier counter rides — the two ladders
	 *  the data authors (D8). */
	readonly id: "energyTier" | "towerTier";
	/** The data's label ("energy cap tier", "tower cap tier"). */
	readonly label: string;
	/** The first tier's price. */
	readonly cost: number;
	/** Cost growth per tier: 2 doubles. */
	readonly growth: number;
	/** Maximum tiers purchasable; null is unbounded. */
	readonly bound: number | null;
	/** The cap each tier adds. */
	readonly amount: number;
}

const tree = treeJson as ReadonlyArray<TreeNode>;

/** The ladder read behind a tree node — null on anything but the two cap
 *  ladders the data authors (D8): an unknown id drops. */
const ladderOf = (node: TreeNode): LadderNode | null => {
	if (node.ladder === null) return null;
	if (node.id !== "energyTier" && node.id !== "towerTier") return null;
	return {
		id: node.id,
		label: node.label,
		cost: node.cost,
		growth: node.ladder.growth,
		bound: node.ladder.bound ?? null,
		amount: node.effect.amount,
	};
};

/** The ladder nodes, in the tree's order (energy, then towers). */
export const LADDERS: ReadonlyArray<LadderNode> = tree
	.map(ladderOf)
	.filter((ladder): ladder is LadderNode => ladder !== null);

/** Tier `t` costs `cost × growth^t` (the mirror of the ladder reducer). */
export const ladderNextCost = (ladder: LadderNode, tier: number): number =>
	ladder.cost * ladder.growth ** tier;
