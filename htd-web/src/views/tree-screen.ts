// The full tech-tree screen: the read-only DAG over data/game/tech-tree.json.
// Owned filled, available hollow, locked dashed. The edges are the data's
// prerequisites. The selected-node panel names cost, effect and prereqs.
// The agent buys; the browser reads.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import { Message } from "../message";
import { stripView } from "./strip";
import {
	effectText,
	ladderCostText,
	nodeState,
	type TechRecord,
	TREE,
} from "./tree";

const W = 176;
const H = 52;

/** The design deck's authored DAG layout, one position per node. A new node
 *  falls back to its tier/branch slot; the data still owns the edges. */
const LAYOUT: Record<string, { x: number; y: number }> = {
	energy1: { x: 170, y: 24 },
	energy2: { x: 430, y: 24 },
	energy3: { x: 690, y: 24 },
	energyTier: { x: 950, y: 24 },
	tower1: { x: 170, y: 104 },
	tower2: { x: 430, y: 104 },
	towerTier: { x: 950, y: 104 },
	beam: { x: 170, y: 196 },
	beam2: { x: 430, y: 196 },
	bullet: { x: 170, y: 276 },
	bullet2: { x: 430, y: 276 },
	wave: { x: 690, y: 196 },
	wave2: { x: 950, y: 196 },
	grenade: { x: 690, y: 276 },
	grenade2: { x: 950, y: 276 },
	if: { x: 170, y: 370 },
	target: { x: 430, y: 370 },
	decide: { x: 690, y: 370 },
};

const branchRow = (branch: string): number =>
	branch === "energy"
		? 24
		: branch === "towers"
			? 104
			: branch === "weapons"
				? 196
				: 370;

const positionOf = (node: TechRecord): { x: number; y: number } =>
	LAYOUT[node.id] ?? {
		x: 170 + Math.max(0, node.tier - 1) * 260,
		y: branchRow(node.branch) + (node.id.charCodeAt(0) % 2) * 80,
	};

const edgePath = (
	a: { x: number; y: number },
	b: { x: number; y: number },
): string => {
	const x1 = a.x + W;
	const y1 = a.y + H / 2;
	const x2 = b.x;
	const y2 = b.y + H / 2;
	const mid = (x1 + x2) / 2;
	return `M${x1} ${y1} L${mid} ${y1} L${mid} ${y2} L${x2} ${y2}`;
};

const nodeFill = (state: "owned" | "available" | "locked"): string =>
	state === "owned" ? "var(--htd-ivory)" : "transparent";

const nodeStroke = (state: "owned" | "available" | "locked"): string =>
	state === "owned"
		? "var(--htd-ivory)"
		: state === "available"
			? "var(--htd-amber)"
			: "var(--htd-plate-grey)";

const nodeText = (state: "owned" | "available" | "locked"): string =>
	state === "owned"
		? "var(--htd-cabinet)"
		: state === "available"
			? "var(--htd-ivory)"
			: "var(--htd-plate-grey)";

const selectedNode = (model: Model): TechRecord => {
	const heldId = Option.isSome(model.selectedTreeNode)
		? model.selectedTreeNode.value
		: null;
	const held =
		heldId === null ? undefined : TREE.find((node) => node.id === heldId);
	if (held !== undefined) return held;
	const available = Arr.findFirst(
		TREE,
		(node) => nodeState(node, model.hud.ownedTechs) === "available",
	);
	const owned = Arr.findFirst(
		TREE,
		(node) => nodeState(node, model.hud.ownedTechs) === "owned",
	);
	return Option.getOrElse(available, () =>
		Option.getOrElse(owned, () => TREE[0]!),
	);
};

const labelOf = (id: string): string =>
	TREE.find((node) => node.id === id)?.label ?? id;

const detailView = (
	model: Model,
	h: HtmlBuilder<Message>,
	node: TechRecord,
): Html => {
	const state = nodeState(node, model.hud.ownedTechs);
	return h.section(
		[h.Class("tree-detail"), h.Attribute("aria-label", "selected tree node")],
		[
			h.div(
				[h.Class("tree-detail-head")],
				[
					h.span([h.Class("tree-detail-kicker")], [`selected · ${state}`]),
					h.span(
						[h.Class("tree-detail-cost")],
						[node.cost > 0 ? `${node.cost}c` : "owned at boot"],
					),
				],
			),
			h.div([h.Class("tree-detail-title")], [node.label]),
			h.div(
				[h.Class("tree-detail-body")],
				[
					h.span([], [effectText(node)]),
					...(node.ladder === undefined
						? []
						: [h.span([], [ladderCostText(node)])]),
					h.span(
						[],
						[
							node.prerequisites.length === 0
								? "no prerequisite"
								: `requires ${node.prerequisites.map(labelOf).join(", ")}`,
						],
					),
					h.span([], [`tier ${node.tier}`]),
				],
			),
			h.div(
				[h.Class("tree-detail-note")],
				[
					"the agent buys · the browser reads · a refused purchase debits nothing",
				],
			),
		],
	);
};

const svgView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const byId = new Map(TREE.map((node) => [node.id, node]));
	const edges = TREE.flatMap((node) =>
		node.prerequisites.map((p) => [p, node.id] as const),
	);
	return h.svg(
		[
			h.Class("tree-svg"),
			h.Attribute("viewBox", "0 0 1140 500"),
			h.Attribute("role", "img"),
			h.Attribute("aria-label", "tech tree graph"),
		],
		[
			...(
				[
					["ENERGY", 50],
					["TOWERS", 130],
					["WEAPONS", 262],
					["UTILITY", 396],
				] as const
			).map(([label, y]) =>
				h.text(
					[
						h.Attribute("x", "8"),
						h.Attribute("y", String(y)),
						h.Attribute("fill", "var(--htd-plate-grey)"),
						h.Attribute("font-family", "var(--htd-font-mono)"),
						h.Attribute("font-size", "10"),
						h.Attribute("letter-spacing", "1.6"),
					],
					[label],
				),
			),
			...edges.flatMap(([from, to]) => {
				const a = byId.get(from);
				const b = byId.get(to);
				if (a === undefined || b === undefined) return [];
				return [
					h.path(
						[
							h.Attribute("d", edgePath(positionOf(a), positionOf(b))),
							h.Attribute("fill", "none"),
							h.Attribute("stroke", "var(--htd-ring)"),
							h.Attribute("stroke-width", "1.5"),
						],
						[],
					),
				];
			}),
			...TREE.map((node) => {
				const pos = positionOf(node);
				const state = nodeState(node, model.hud.ownedTechs);
				const selected =
					Option.isSome(model.selectedTreeNode) &&
					model.selectedTreeNode.value === node.id;
				return h.g(
					[
						h.Class(
							["tree-svg-node", selected ? "tree-svg-selected" : ""]
								.filter(Boolean)
								.join(" "),
						),
						h.OnClick(Message.SelectedTreeNode({ id: node.id })),
					],
					[
						h.rect(
							[
								h.Attribute("x", String(pos.x)),
								h.Attribute("y", String(pos.y)),
								h.Attribute("width", String(W)),
								h.Attribute("height", String(H)),
								h.Attribute("rx", "4"),
								h.Attribute("fill", nodeFill(state)),
								h.Attribute(
									"stroke",
									selected ? "var(--htd-amber)" : nodeStroke(state),
								),
								h.Attribute(
									"stroke-width",
									selected ? "2.2" : state === "available" ? "1.8" : "1.2",
								),
								...(state === "locked"
									? [h.Attribute("stroke-dasharray", "4 4")]
									: []),
							],
							[],
						),
						h.text(
							[
								h.Attribute("x", String(pos.x + 10)),
								h.Attribute("y", String(pos.y + 21)),
								h.Attribute("fill", nodeText(state)),
								h.Attribute("font-family", "var(--htd-font-mono)"),
								h.Attribute("font-size", "12"),
								h.Attribute("font-weight", "600"),
							],
							[node.label],
						),
						h.text(
							[
								h.Attribute("x", String(pos.x + 10)),
								h.Attribute("y", String(pos.y + 39)),
								h.Attribute(
									"fill",
									state === "owned"
										? "var(--htd-cabinet)"
										: "var(--htd-plate-grey)",
								),
								h.Attribute("font-family", "var(--htd-font-mono)"),
								h.Attribute("font-size", "9"),
							],
							[
								node.ladder === undefined
									? effectText(node)
									: `${effectText(node)} · ×${node.ladder.growth}${node.ladder.bound === undefined ? "" : ` · bound ${node.ladder.bound}`}`,
							],
						),
						...(node.cost > 0
							? [
									h.text(
										[
											h.Attribute("x", String(pos.x + W - 10)),
											h.Attribute("y", String(pos.y + 21)),
											h.Attribute("text-anchor", "end"),
											h.Attribute(
												"fill",
												state === "locked"
													? "var(--htd-plate-grey)"
													: "var(--htd-amber)",
											),
											h.Attribute("font-family", "var(--htd-font-mono)"),
											h.Attribute("font-size", "10"),
										],
										[`${node.cost}c`],
									),
								]
							: []),
					],
				);
			}),
		],
	);
};

export const treeScreenView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const selected = selectedNode(model);
	return h.section(
		[h.Class("tree-screen-view")],
		[
			stripView(model, h),
			h.div(
				[h.Class("tree-screen-main")],
				[
					h.div([h.Class("tree-canvas")], [svgView(model, h)]),
					detailView(model, h, selected),
				],
			),
		],
	);
};
