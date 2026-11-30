// The Game screen (027 D12, PNG 1): the feed rail on the LEFT
// (collapsible), the arena centre with its wave line, and the right
// column — the time read, the stats row (Health, Kills, Deaths), the
// players (name, colour, a click selects), the viewer and the inspector.
// The arena mount point, the veil and the banner keep the stage
// machinery; this is a shell restructure over it, not a renderer rewrite.

import { Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { ArenaMount } from "../arena/mounts";
import { TABLES, towerKey } from "../game/schema";
import type { Model } from "../main";
import type { HudSummaryRow, Message } from "../message";
import { RUST, WARNING } from "../tokens";
import { feedRailView } from "./feed-rail";
import { flapCell } from "./flap";
import { bannerView } from "./overlays";
import { inspectorView, playerChip, viewerView } from "./panels";

/** W7: wave 0 is the projection's no-world answer — the screen renders
 *  "—" until a world row lands. */
export const hasWorld = (hud: HudSummaryRow): boolean => hud.wave !== 0;

/** The honest "—" (W7): a read renders it until the world exists. */
export const DASH = "—";

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** The stopwatch text: mm:ss, with an hours field past the first hour. */
export const clockText = (hud: HudSummaryRow): string => {
	const secs = Math.max(0, Math.floor((hud.elapsedTicks * RUST.tickMs) / 1000));
	const hours = Math.floor(secs / 3600);
	const base = `${pad2(Math.floor((secs % 3600) / 60))}:${pad2(secs % 60)}`;
	return hours > 0 ? `${pad2(hours)}:${base}` : base;
};

/** The stopwatch's colon (the wireframe's `--:--:--`): a static separator
 *  between the flap digit groups, never a cell of its own. */
export const CLOCK_COLON = ":";

/** The stopwatch's flap digits: one cell per digit with the colon between
 *  the groups; the hours field joins past the first hour. */
export const clockCells = (hud: HudSummaryRow): Array<string> =>
	hasWorld(hud) ? [...clockText(hud)] : [DASH, DASH, CLOCK_COLON, DASH, DASH];

/** W1: the ONE threshold system — the Health read alone takes the bands,
 *  off the mirrored maximum (R6: the bands survive, the flash does not). */
export const healthClass = (health: number): string => {
	const pct = (health / RUST.healthMax) * 100;
	if (pct <= WARNING.danger) return "stat-danger";
	if (pct <= WARNING.warn) return "stat-warn";
	return "";
};

/** The wave line over the arena's top edge (PNG 1): the wave number as a
 *  flap cell, the boss round's flag (D9 — the datum rides
 *  `wave_states.boss`), then Kills, Deaths and Time as guarded plain
 *  text. */
const waveLine = (model: Model, h: HtmlBuilder<Message>): Html => {
	const world = hasWorld(model.hud);
	// The counters (R44): the label in the 10px mono uppercase label plane,
	// the value guarded plain text — DESIGN's data typography split.
	const counter = (label: string, value: string): Html =>
		h.span(
			[h.Class("wave-read")],
			[
				h.b([h.Class("wave-label")], [label]),
				h.span([h.Class("wave-value")], [value]),
			],
		);
	return h.div(
		[h.Class("wave-line")],
		[
			flapCell(h, {
				value: world ? pad2(model.hud.wave) : DASH,
				size: "md",
				label: `wave ${world ? model.hud.wave : DASH}`,
			}),
			...(world && model.hud.boss
				? [h.span([h.Class("wave-boss")], ["boss"])]
				: []),
			counter("strength", world ? `${model.hud.strength}` : DASH),
			counter("kills", world ? `${model.hud.counters.kills}` : DASH),
			counter("deaths", world ? `${model.hud.counters.deaths}` : DASH),
			counter("time", world ? clockText(model.hud) : DASH),
		],
	);
};

/** The arena's selection channel: the mount element carries the pick as
 *  a data attribute, in the frame's own entity-key form, and the canvas
 *  loop reads it per frame to ring the chosen body. Only arena bodies — a
 *  player is not on the field. */
const arenaPick = (model: Model): string => {
	const selection = model.selection;
	if (Option.isNone(selection)) return "";
	return selection.value.tag === "tower"
		? towerKey(selection.value.id)
		: selection.value.tag === "enemy"
			? `${TABLES.enemies}:${selection.value.id}`
			: "";
};

/** The stage: the arena window, the veil, and the banner (the shared
 *  cascade builder). Every overlay child is KEYED — an unkeyed sibling
 *  list realigns by index, so a conditional sibling's unmount patched a
 *  persistent overlay in place (008 P8.6 retune 19, live-probed). */
const stageView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.section(
		[h.Class("stage board-down:stage-stacked board-down:order-1")],
		[
			h.div(
				[h.Class("stage-frame")],
				[
					h.div(
						[
							h.Key("arena"),
							h.Class("arena-mount"),
							h.Attribute("id", "arena-stage"),
							h.Attribute("data-selected", arenaPick(model)),
							h.OnMount(ArenaMount()),
						],
						[],
					),
					// The wave line rides over the frame's top edge.
					h.div(
						[h.Key("wave-line"), h.Class("wave-line-holder")],
						[waveLine(model, h)],
					),
					// The resume veil (W8) renders persistently: the show class
					// toggles, so the opacity transition fades BOTH ways.
					h.div(
						[
							h.Key("veil"),
							h.Class(
								[
									"stage-veil",
									model.veil ? "veil-show" : "",
									"motion-reduce:motion-still",
								]
									.filter(Boolean)
									.join(" "),
							),
							h.AriaHidden(!model.veil),
						],
						["reconnecting — the watch holds"],
					),
					Option.isSome(model.banner)
						? // F1: the banner rides its own layer under the wave line's
							// row — the wave stats read alone at the frame's top.
							h.div(
								[h.Key("banner-layer"), h.Class("banner-layer")],
								[bannerView(model.banner.value, h)],
							)
						: h.empty,
				],
			),
		],
	);

/** The right column (PNG 1): the time read, the stats row, the players,
 *  the viewer, the inspector. */
const columnView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const world = hasWorld(model.hud);
	const cells = clockCells(model.hud);
	return h.aside(
		[
			h.Class("game-column board-down:order-3"),
			h.Attribute("aria-label", "game stats"),
		],
		[
			h.div(
				[h.Class("time-read")],
				[
					h.span([h.Class("rail-label")], ["time elapsed"]),
					h.div(
						[h.Class("clock-cells")],
						cells.map((glyph, index) =>
							glyph === CLOCK_COLON
								? h.span(
										[h.Class("clock-colon"), h.AriaHidden(true)],
										[CLOCK_COLON],
									)
								: flapCell(h, {
										value: glyph,
										size: "clock",
										label: `stopwatch ${glyph}`,
										// The one clock (R47/R44 side): the seconds
										// pair folds short so each fold completes
										// inside the 1 s cadence it rides; the
										// minute and hour digits keep the dramatic
										// fold.
										fast: index >= cells.length - 2,
									}),
						),
					),
				],
			),
			h.div(
				[h.Class("stats-row")],
				[
					h.span(
						[
							h.Class(
								["stat", healthClass(model.hud.counters.health)]
									.filter(Boolean)
									.join(" "),
							),
						],
						[
							h.b([h.Class("stat-label")], ["health"]),
							h.span(
								[h.Class("stat-value")],
								world
									? [
											`${Math.round(model.hud.counters.health)}`,
											h.span(
												[h.Class("stat-total")],
												[`/${Math.round(RUST.healthMax)}`],
											),
										]
									: [DASH],
							),
						],
					),
					h.span(
						[h.Class("stat")],
						[
							h.b([h.Class("stat-label")], ["kills"]),
							h.span(
								[h.Class("stat-value")],
								[world ? `${model.hud.counters.kills}` : DASH],
							),
						],
					),
					h.span(
						[h.Class("stat")],
						[
							h.b([h.Class("stat-label")], ["deaths"]),
							h.span(
								[h.Class("stat-value")],
								[world ? `${model.hud.counters.deaths}` : DASH],
							),
						],
					),
				],
			),
			h.div(
				[h.Class("players-row")],
				[
					h.div([h.Class("rail-label")], ["players"]),
					model.hud.players.length === 0
						? h.span([h.Class("panel-empty")], ["no players yet"])
						: h.div(
								[h.Class("player-chips")],
								model.hud.players.map((player) => playerChip(model, player, h)),
							),
				],
			),
			h.div(
				[h.Class("column-tail")],
				[
					// A player has no viewer: the chip already carries the
					// name and the colour (the inspector reads the numbers).
					Option.isSome(model.selection) &&
					model.selection.value.tag === "player"
						? h.empty
						: viewerView(model, h),
					inspectorView(model, h),
				],
			),
		],
	);
};

/** The phone step's read (≤ 700px): the arena above, the basics below it,
 *  and the Feed after both — wave, health, kills, deaths, time, in the wave
 *  line's own material. */
const mobileStats = (model: Model, h: HtmlBuilder<Message>): Html => {
	const world = hasWorld(model.hud);
	const stat = (label: string, value: string, band = ""): Html =>
		h.span(
			[h.Class(["mobile-stat", band].filter(Boolean).join(" "))],
			[
				h.b([h.Class("wave-label")], [label]),
				h.span([h.Class("wave-value")], [value]),
			],
		);
	const health = model.hud.counters.health;
	return h.div(
		[
			h.Class("mobile-stats board-down:order-2"),
			h.Attribute("aria-label", "game stats"),
		],
		[
			stat("wave", world ? `${model.hud.wave}` : DASH),
			...(world && model.hud.boss
				? [h.span([h.Class("wave-boss")], ["boss"])]
				: []),
			stat(
				"health",
				world ? `${Math.round(health)} / ${Math.round(RUST.healthMax)}` : DASH,
				world ? healthClass(health) : "",
			),
			stat("strength", world ? `${model.hud.strength}` : DASH),
			stat("kills", world ? `${model.hud.counters.kills}` : DASH),
			stat("deaths", world ? `${model.hud.counters.deaths}` : DASH),
			stat("time", world ? clockText(model.hud) : DASH),
		],
	);
};

/** The Game screen: the three-column row at full remaining height; at the
 *  Board's 1100px step the rig stacks in reading order — stage, stat strip,
 *  column, then the Feed at the very bottom. At the phone step the column is
 *  the strip and the stage and the Feed keep the same top and bottom. */
export const gameView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.keyed("div")(
		"game",
		[h.Class("rig board-down:rig-stacked")],
		[
			feedRailView(model, h),
			stageView(model, h),
			mobileStats(model, h),
			columnView(model, h),
		],
	);
