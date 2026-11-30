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
import type { Message } from "../message";
import { WARNING } from "../tokens";
import { playerLabel, playerName } from "./player-name";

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

/** The viewer: what the selection looks like (027 D12). The column's
 *  player rows already carry the player's read. */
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
						: `${playerLabel(owner)} owns tower ${tower.id}`,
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
	const tower = model.hud.roster.find((m) => m.id === value.id);
	if (tower === undefined) {
		return emptyPanel(h, "inspector", "inspector");
	}
	const owner = model.hud.players.find((p) => p.id === tower.owner);
	return h.section(
		[h.Class("inspector"), h.Attribute("aria-label", "inspector")],
		[
			h.div([h.Class("panel-head")], ["inspector"]),
			statRow(h, "owner", owner === undefined ? "unowned" : playerLabel(owner)),
			statRow(h, "kills", `${tower.kills}`),
			statRow(h, "damage", `${Math.round(tower.damage)}`),
		],
	);
};

/** The purse's mark: a stack of coins, drawn in the signal colour. The
 *  number stays plain beside it; the icon replaces the old `c`. */
const creditIcon = (h: HtmlBuilder<Message>): Html =>
	h.svg(
		[
			h.Class("player-credit-icon"),
			h.Attribute("viewBox", "0 0 16 16"),
			h.Attribute("width", "13"),
			h.Attribute("height", "13"),
			h.AriaHidden(true),
		],
		[
			h.ellipse(
				[
					h.Attribute("cx", "8"),
					h.Attribute("cy", "4.3"),
					h.Attribute("rx", "5.2"),
					h.Attribute("ry", "2.1"),
					h.Attribute("fill", "none"),
					h.Attribute("stroke", "currentColor"),
					h.Attribute("stroke-width", "1.2"),
				],
				[],
			),
			h.path(
				[
					h.Attribute("d", "M2.8 7.1c0 1.2 2.3 2.1 5.2 2.1s5.2-.9 5.2-2.1"),
					h.Attribute("fill", "none"),
					h.Attribute("stroke", "currentColor"),
					h.Attribute("stroke-width", "1.2"),
				],
				[],
			),
			h.path(
				[
					h.Attribute("d", "M2.8 10c0 1.2 2.3 2.1 5.2 2.1s5.2-.9 5.2-2.1"),
					h.Attribute("fill", "none"),
					h.Attribute("stroke", "currentColor"),
					h.Attribute("stroke-width", "1.2"),
				],
				[],
			),
			h.path(
				[
					h.Attribute("d", "M2.8 4.3v5.7M13.2 4.3v5.7"),
					h.Attribute("fill", "none"),
					h.Attribute("stroke", "currentColor"),
					h.Attribute("stroke-width", "1.2"),
				],
				[],
			),
		],
	);

/** A player row in the right column: the vanity name (linked when the
 *  seat registered a site), the purse, and the two live usage bars. The
 *  row is a read, never a selection. */
export const playerRead = (
	model: Model,
	player: Model["hud"]["players"][number],
	h: HtmlBuilder<Message>,
): Html => {
	const towers = model.hud.roster.filter((tower) => tower.owner === player.id);
	const gauge = (label: string, used: number, cap: number): Html => {
		const pct = cap > 0 ? Math.max(0, Math.min(100, (used / cap) * 100)) : 0;
		return h.div(
			[h.Class("player-gauge")],
			[
				h.span([h.Class("player-gauge-label")], [label]),
				h.span(
					[h.Class("player-gauge-track"), h.AriaHidden(true)],
					[
						h.i([
							h.Class("player-gauge-fill"),
							h.Attribute("style", `width: ${pct.toFixed(1)}%`),
						]),
					],
				),
				h.span([h.Class("player-gauge-value")], [`${Math.round(used)}/${cap}`]),
			],
		);
	};
	return h.div(
		[h.Class("player-read")],
		[
			h.div(
				[h.Class("player-read-head")],
				[
					h.span(
						[
							h.Class("player-identity"),
							h.Attribute("style", `color: ${player.colour}`),
						],
						[
							h.i([
								h.Class("player-swatch"),
								h.Attribute("style", `background: ${player.colour}`),
								h.AriaHidden(true),
							]),
							playerName(player, h, "player-read-name"),
						],
					),
					h.span(
						[h.Class("player-credit")],
						[
							creditIcon(h),
							h.span(
								[
									h.Class("player-credit-value"),
									h.Attribute(
										"aria-label",
										`${Math.floor(player.credits)} credits`,
									),
								],
								[`${Math.floor(player.credits)}`],
							),
						],
					),
				],
			),
			gauge("energy", player.energyUsed, player.energyCap),
			gauge("towers", towers.length, player.towerCap),
		],
	);
};
