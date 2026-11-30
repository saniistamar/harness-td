// The viewer and the inspector (027 D12/R7): the right column answers the
// selection. The viewer by kind — an enemy's glyph (tinted by its boss
// modifier when it carries one) with its health bar, a Tower's Module
// preview (the program graph canvas, read-only, fitted whole) with its
// owner. A player has no viewer: the roster chip and colour already say
// who it is, and the inspector carries the numbers. The inspector: the
// selection's stats/data, the PNG's boxes' minimum and nothing beyond.
// Nothing selected: their empty states.

import { Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { InspectorCanvasMount } from "../canvas/mount";
import { bossAt, bossBuffText } from "../game/bosses";
import { enemyRecord } from "../game/enemies";
import type { Model } from "../main";
import { Message } from "../message";
import { WARNING } from "../tokens";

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
					h.Attribute("width", "56"),
					h.Attribute("height", "56"),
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

/** The enemy's health as a bar, banded like the Health stat: amber at
 *  rest, amber-deep mid, danger low (W1's one threshold system). */
const healthBar = (
	hp: number,
	maxHp: number,
	h: HtmlBuilder<Message>,
): Html => {
	const frac = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
	const pct = frac * 100;
	const band =
		pct <= WARNING.danger
			? "hp-fill-danger"
			: pct <= WARNING.warn
				? "hp-fill-warn"
				: "";
	return h.div(
		[
			h.Class("hp-bar"),
			h.Role("img"),
			h.Attribute(
				"aria-label",
				`health ${Math.round(hp)} of ${Math.round(maxHp)}`,
			),
		],
		[
			h.i(
				[
					h.Class(["hp-fill", band].filter(Boolean).join(" ")),
					h.Attribute("style", `width: ${pct.toFixed(1)}%`),
					h.AriaHidden(true),
				],
				[],
			),
		],
	);
};

const statRow = (h: HtmlBuilder<Message>, label: string, value: string): Html =>
	h.div(
		[h.Class("stat-row")],
		[
			h.b([h.Class("stat-label")], [label]),
			h.span([h.Class("stat-value-read")], [value]),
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

/** The viewer: what the selection looks like (027 D12). A player has no
 *  viewer — the chip already wears the name and the colour. */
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
				h.div(
					[h.Class("viewer-figure")],
					[
						enemyGlyph(read.kind, read.boss, h),
						h.span([h.Class("viewer-kind")], [read.kind]),
					],
				),
				healthBar(read.hp, read.maxHp, h),
			],
		);
	}
	if (value.tag === "player") {
		return emptyPanel(h, "viewer", "viewer");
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
					h.Class("canvas-host canvas-preview"),
					h.Attribute("id", "tower-canvas"),
					h.Attribute("aria-label", "read-only module preview"),
					h.OnMount(InspectorCanvasMount({ towerId: tower.id, fit: "whole" })),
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
		const record = enemyRecord(read.kind);
		return h.section(
			[h.Class("inspector"), h.Attribute("aria-label", "inspector")],
			[
				h.div([h.Class("panel-head")], ["inspector"]),
				statRow(h, "enemy", record.name),
				statRow(
					h,
					"health",
					`${Math.round(read.hp)} / ${Math.round(read.maxHp)}`,
				),
				statRow(h, "tags", record.tags.join(" · ")),
				statRow(h, "leak", `${record.leak}`),
				statRow(h, "bounty", `${record.bounty}`),
				...(entry === null
					? []
					: [statRow(h, "boss", bossBuffText(entry, read.spawnWave))]),
				h.p([h.Class("inspector-note")], [record.description]),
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
				// The cap read names its subject; the caps grow with the
				// wave, so there is no tier counter to duplicate it.
				statRow(
					h,
					"energy cap",
					`${Math.round(player.energyUsed)} / ${player.energyCap}`,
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
