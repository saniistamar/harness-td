// The run ladder rail (the 2026-11-28 composition revision). Four bands:
// vitals own the wave and the caps, the tower chips are a hover target,
// the chat feed is the run's story, and the scoreline holds the rising
// numbers plus the tree ladder door. Only the chat scrolls.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { towerCapOf } from "../game/projections/energy";
import type { Model } from "../main";
import { type HudSummaryRow, Message } from "../message";
import { RUST, WARNING } from "../tokens";
import { DASH, hasWorld, rollValue } from "./board";
import { flapCell } from "./flap";
import { tickerView } from "./feed";
import { nodeState, TREE } from "./tree";

type Entry = HudSummaryRow["roster"][number];

/** The last load attempt's program label, read from the feed the board
 *  already holds. The roster names a state, never the program. */
const programLabel = (model: Model, id: number): string => {
	for (let i = model.feed.length - 1; i >= 0; i -= 1) {
		const row = model.feed[i];
		if (
			row === undefined ||
			(row.kind !== "load_accepted" && row.kind !== "load_refused")
		) {
			continue;
		}
		const match = /^tower (\d+) · ([^ ·]+)/.exec(row.text);
		if (match?.[1] === String(id)) return match[2] ?? DASH;
	}
	return DASH;
};

const vitalsView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const world = hasWorld(model.hud);
	const roll = rollValue(model.hud);
	return h.section(
		[h.Class("rail-vitals"), h.Attribute("aria-label", "wave and caps")],
		[
			h.div(
				[h.Class("rail-wave")],
				[
					h.span([h.Class("rail-label")], ["wave"]),
					flapCell(h, {
						value: world ? String(model.hud.wave).padStart(2, "0") : DASH,
						size: "sm",
						label: `wave ${world ? model.hud.wave : DASH}`,
					}),
					...(roll === DASH ? [] : [h.span([h.Class("rail-roll")], [roll])]),
				],
			),
			h.div(
				[h.Class("rail-caps-grid")],
				[
					h.div(
						[h.Class("rail-cap")],
						[
							h.span([h.Class("rail-label")], ["energy"]),
							h.span(
								[h.Class("rail-cap-value")],
								[
									`${model.hud.energy.live + model.hud.energy.reserved}/${model.hud.energy.cap}`,
								],
							),
						],
					),
					h.div(
						[h.Class("rail-cap")],
						[
							h.span([h.Class("rail-label")], ["towers"]),
							h.span(
								[h.Class("rail-cap-value")],
								[
									`${model.hud.roster.length}/${towerCapOf(model.hud.ownedTechs)}`,
								],
							),
						],
					),
				],
			),
		],
	);
};

const towerChip = (h: HtmlBuilder<Message>, entry: Entry): Html =>
	h.button(
		[
			h.Class("rail-tower-chip"),
			h.Attribute("aria-label", `tower ${entry.id} — detail on click`),
			h.OnMouseEnter(Message.PreviewTower({ id: entry.id })),
			h.OnMouseLeave(Message.ClearPreview()),
			h.OnFocus(Message.PreviewTower({ id: entry.id })),
			h.OnBlur(Message.ClearPreview()),
			h.OnClick(Message.SelectedTower({ id: entry.id })),
		],
		[String(entry.id).padStart(2, "0")],
	);

/** Hover and keyboard focus open a transient detail card; the panel itself
 *  shows no program state at rest. Click still opens the full inspector. */
const towerPeek = (model: Model, h: HtmlBuilder<Message>): Html => {
	const id = Option.getOrUndefined(model.previewTower);
	const entry = Arr.findFirst(model.hud.roster, (tower) => tower.id === id);
	if (Option.isNone(entry)) return h.div([], []);
	const tower = entry.value;
	const parts = [
		tower.currentNode,
		tower.frameWeapon,
		tower.frameMode,
	].filter((part) => part.length > 0);
	return h.div(
		[h.Class("tower-peek"), h.Role("status")],
		[
			h.span(
				[h.Class("tower-peek-head")],
				[`tower ${String(tower.id).padStart(2, "0")} · ${tower.draw}e`],
			),
			h.span([h.Class("tower-peek-label")], [programLabel(model, tower.id)]),
			h.span(
				[h.Class("tower-peek-line")],
				[parts.length === 0 ? "no live frame yet" : parts.join(" → ")],
			),
			tower.refused
				? h.span(
						[h.Class("tower-peek-refused")],
						["refused · old program still live"],
					)
				: h.span([h.Class("tower-peek-foot")], ["click to inspect"]),
		],
	);
};

const towerLane = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.section(
		[
			h.Class("rail-towers board-down:rail-towers"),
			h.Attribute("aria-label", "towers — hover for detail, click to inspect"),
		],
		[
			h.div([h.Class("rail-head")], ["towers"]),
			h.div(
				[h.Class("rail-tower-chips")],
				model.hud.roster.length === 0
					? [h.span([h.Class("rail-empty")], [DASH])]
					: model.hud.roster.map((entry) => towerChip(h, entry)),
			),
			...(Option.isSome(model.previewTower) ? [towerPeek(model, h)] : []),
		],
	);

const scoreCell = (
	h: HtmlBuilder<Message>,
	label: string,
	value: string,
	band: string,
): Html =>
	h.div(
		[h.Class(["rail-score-cell", band].filter(Boolean).join(" "))],
		[
			h.span([h.Class("rail-score-label")], [label]),
			h.span([h.Class("rail-score-value")], [value]),
		],
	);

const ladderLine = (model: Model, h: HtmlBuilder<Message>): Html => {
	const owned = model.hud.ownedTechs;
	const next = Arr.findFirst(
		TREE,
		(node) => nodeState(node, owned) === "available",
	);
	const count = Arr.filter(TREE, (node) => owned.includes(node.id)).length;
	return h.button(
		[
			h.Class("rail-ladder"),
			h.Attribute("aria-label", "open the tech tree"),
			h.OnClick(Message.Navigated({ screen: "tree" })),
		],
		[
			`tree ${count}/${TREE.length} · ${Option.isSome(next) ? `next ${next.value.label}` : owned.length === TREE.length ? "complete" : "locked"} →`,
		],
	);
};

const scorelineView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const world = hasWorld(model.hud);
	const pct = (model.hud.counters.health / RUST.healthMax) * 100;
	const band =
		world && pct <= WARNING.danger
			? "counter-danger"
			: world && pct <= WARNING.warn
				? "counter-warn"
				: "";
	return h.section(
		[h.Class("rail-score"), h.Attribute("aria-label", "run score")],
		[
			h.div(
				[h.Class("rail-score-grid")],
				[
					scoreCell(
						h,
						"health",
						world ? String(Math.round(model.hud.counters.health)) : DASH,
						band,
					),
					scoreCell(
						h,
						"credits",
						world ? String(Math.floor(model.hud.counters.resource)) : DASH,
						"",
					),
					scoreCell(
						h,
						"income",
						world && model.hud.incomePerMin !== null
							? `+${model.hud.incomePerMin}`
							: DASH,
						"",
					),
					scoreCell(
						h,
						"kills",
						world ? String(model.hud.counters.kills) : DASH,
						"",
					),
				],
			),
			h.div(
				[h.Class("rail-memory")],
				[
					`run ${world ? model.hud.runOrdinal : DASH} · w${world ? model.hud.wave : DASH} · ${model.hud.restarts} restarts · highest ${model.hud.highest}`,
				],
			),
			ladderLine(model, h),
		],
	);
};

export const railView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.aside(
		[
			h.Class("rail board-down:rail-stacked"),
			h.Attribute("aria-label", "run ladder"),
		],
		[
			vitalsView(model, h),
			towerLane(model, h),
			h.section(
				[
					h.Class("rail-ticker-section"),
					h.Attribute("aria-label", "run feed"),
				],
				[
					h.button(
						[
							h.Class("rail-head rail-head-button"),
							h.OnClick(Message.Navigated({ screen: "feed" })),
						],
						["feed · latest ↗"],
					),
					tickerView(model, h),
				],
			),
			scorelineView(model, h),
		],
	);
