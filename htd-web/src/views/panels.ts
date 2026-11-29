// The viewer and the inspector (027 D12/R7): the right column answers the
// selection. The viewer by kind — an enemy's glyph (tinted by its boss
// modifier when it carries one), a player's name and colour, a Tower's
// Module preview (the program graph canvas, read-only) with its owner.
// The inspector: the selection's stats/data, the PNG's boxes' minimum and
// nothing beyond. Nothing selected: their empty states.

import { Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { InspectorCanvasMount } from "../canvas/mount";
import { bossAt, bossBuffText } from "../game/bosses";
import { enemyRecord } from "../game/enemies";
import type { Model } from "../main";
import { Message } from "../message";

/** The enemy glyph as drawn: the authored hitbox path, tinted by the
 *  boss modifier's data tint when the body carries one — a colour wash
 *  over the authored glyph, never a shape change (027 D9/R35). */
const enemyGlyph = (
	kind: string,
	bossIndex: number | null,
	h: HtmlBuilder<Message>,
): Html => {
	const record = enemyRecord(kind);
	const tint = bossAt(bossIndex)?.tint;
	return h.div(
		[h.Class("viewer-glyph"), h.Role("img"), h.Attribute("aria-label", kind)],
		[
			h.svg(
				[
					h.Attribute("viewBox", "-34 -34 68 68"),
					h.Attribute("aria-hidden", "true"),
				],
				[
					h.path(
						[
							h.Attribute("d", record.hitbox),
							h.Attribute("fill", tint ?? "var(--htd-ivory)"),
						],
						[],
					),
				],
			),
		],
	);
};

const statRow = (h: HtmlBuilder<Message>, label: string, value: string): Html =>
	h.div(
		[h.Class("stat-row")],
		[
			h.b([h.Class("stat-label")], [label]),
			h.span([h.Class("stat-value")], [value]),
		],
	);

const emptyPanel = (
	h: HtmlBuilder<Message>,
	cls: string,
	label: string,
): Html =>
	h.section(
		[h.Class(cls), h.Attribute("aria-label", label)],
		// R44: the empty state renders empty — the head only, no teaching
		// copy; guests learn clicking by clicking.
		[h.div([h.Class("panel-head")], [label])],
	);

/** The viewer: what the selection looks like (027 D12). */
export const viewerView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const selection = model.selection;
	if (Option.isNone(selection)) {
		return emptyPanel(h, "viewer", "viewer");
	}
	const value = selection.value;
	if (value.tag === "enemy") {
		const read = model.enemyRead;
		if (read === null) {
			return emptyPanel(h, "viewer", "viewer");
		}
		return h.section(
			[h.Class("viewer"), h.Attribute("aria-label", "viewer")],
			[
				h.div([h.Class("panel-head")], ["viewer"]),
				enemyGlyph(read.kind, read.boss, h),
				h.span([h.Class("viewer-kind")], [read.kind]),
			],
		);
	}
	if (value.tag === "player") {
		const player = model.hud.players.find((p) => p.id === value.id);
		if (player === undefined) {
			return emptyPanel(h, "viewer", "viewer");
		}
		return h.section(
			[h.Class("viewer"), h.Attribute("aria-label", "viewer")],
			[
				h.div([h.Class("panel-head")], ["viewer"]),
				h.div(
					[h.Class("viewer-player")],
					[
						h.i([
							h.Class("feed-chip"),
							h.Attribute("style", `background: ${player.colour}`),
							h.Attribute("aria-hidden", "true"),
						]),
						h.span([h.Class("viewer-name")], [player.name]),
					],
				),
			],
		);
	}
	const tower = model.hud.roster.find((m) => m.id === value.id);
	if (tower === undefined) {
		return emptyPanel(h, "viewer", "viewer");
	}
	const owner = model.hud.players.find((p) => p.id === tower.owner);
	return h.section(
		[h.Class("viewer"), h.Attribute("aria-label", "viewer")],
		[
			h.div([h.Class("panel-head")], ["viewer"]),
			h.keyed("div")(
				`tower-canvas-${tower.id}`,
				[
					h.Class("canvas-host"),
					h.Attribute("id", "tower-canvas"),
					h.Attribute("aria-label", "read-only module preview"),
					h.OnMount(InspectorCanvasMount({ towerId: tower.id })),
				],
				[],
			),
			h.span(
				[h.Class("viewer-owner")],
				[
					owner === undefined
						? "unowned"
						: `${owner.name} owns tower ${tower.id}`,
				],
			),
		],
	);
};

/** The inspector: the selection's stats/data (027 R7 — the minimum). */
export const inspectorView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const selection = model.selection;
	if (Option.isNone(selection)) {
		return emptyPanel(h, "inspector", "inspector");
	}
	const value = selection.value;
	if (value.tag === "enemy") {
		const read = model.enemyRead;
		if (read === null) {
			return emptyPanel(h, "inspector", "inspector");
		}
		const entry = bossAt(read.boss);
		return h.section(
			[h.Class("inspector"), h.Attribute("aria-label", "inspector")],
			[
				h.div([h.Class("panel-head")], ["inspector"]),
				statRow(
					h,
					"health",
					`${Math.round(read.hp)} / ${Math.round(read.maxHp)}`,
				),
				...(entry === null
					? []
					: [statRow(h, "boss", bossBuffText(entry, read.spawnWave))]),
			],
		);
	}
	if (value.tag === "player") {
		const player = model.hud.players.find((p) => p.id === value.id);
		if (player === undefined) {
			return emptyPanel(h, "inspector", "inspector");
		}
		const towers = model.hud.roster.filter((m) => m.owner === player.id);
		return h.section(
			[h.Class("inspector"), h.Attribute("aria-label", "inspector")],
			[
				h.div([h.Class("panel-head")], ["inspector"]),
				statRow(h, "credits", `${Math.floor(player.credits)}`),
				statRow(h, "towers", `${towers.length} / ${player.towerCap}`),
				// 027 R49: the two reads name their subjects — the cap read
				// here, the ladders' tier counters below (the data's own
				// labels, tech-tree.json), never the same bare noun twice.
				statRow(
					h,
					"energy cap",
					`${Math.round(player.energyUsed)} / ${player.energyCap}`,
				),
				statRow(
					h,
					"ladders",
					`energy tier ${player.energyTier} · tower tier ${player.towerTier}`,
				),
			],
		);
	}
	const tower = model.hud.roster.find((m) => m.id === value.id);
	if (tower === undefined) {
		return emptyPanel(h, "inspector", "inspector");
	}
	const owner = model.hud.players.find((p) => p.id === tower.owner);
	return h.section(
		[h.Class("inspector"), h.Attribute("aria-label", "inspector")],
		[
			h.div([h.Class("panel-head")], ["inspector"]),
			statRow(h, "owner", owner?.name ?? "unowned"),
			statRow(h, "program", tower.program),
			statRow(h, "kills", `${tower.kills}`),
			statRow(h, "damage", `${Math.round(tower.damage)}`),
		],
	);
};

/** A player chip in the players row (027 D12): the name in the player's
 *  colour, the purse beside it; a click selects. */
export const playerChip = (
	model: Model,
	player: Model["hud"]["players"][number],
	h: HtmlBuilder<Message>,
): Html => {
	const selected =
		Option.isSome(model.selection) &&
		model.selection.value.tag === "player" &&
		model.selection.value.id === player.id;
	return h.button(
		[
			h.Class(
				["player-chip", selected ? "player-chip-selected" : ""]
					.filter(Boolean)
					.join(" "),
			),
			h.Attribute("aria-pressed", String(selected)),
			h.Attribute("style", `color: ${player.colour}`),
			h.OnClick(Message.SelectedPlayer({ id: player.id })),
		],
		[
			player.name,
			h.span(
				[h.Class("player-chip-purse")],
				[`${Math.floor(player.credits)}c`],
			),
		],
	);
};
