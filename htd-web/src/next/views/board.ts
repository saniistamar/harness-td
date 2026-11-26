// The Board column (008 P7.3): the cabinet announcing the world. Every
// semantic state change arrives as a split-flap fold — the wave headline,
// the mm:ss clock over its tick graticule, the wave's roll, each module's
// program state. 20 Hz row noise (integrity, resource, kills) renders as
// plain tabular text and never flips: the fold carries meaning, not motion.
//
// Kept from the branch's Board (D8): the W1 threshold system drives the
// integrity bands, the rolling 30 s income (W14) rides the summary the feed
// ships, and the honest "—" renders whenever no world has arrived (W7) —
// the board never invents defaults. The bottom rail carries the status
// plate (connected, transport-stale, oracle-degraded, cannot-reach — R4/R6
// extend the plate past the entry's three states) and the play gate, which
// keeps its `aria-expanded` and opens the workspace. Pure in the model: it
// reads, it never reaches into the connection, the store, or the arena
// mount.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import { type HudSummaryRow, Message } from "../message";
import { MOTION, RUST, WARNING } from "../tokens";
import { flapCell } from "./flap";

/** W7: wave 0 is the projection's no-world answer — the board renders "—"
 *  until a world row lands. */
export const hasWorld = (hud: HudSummaryRow): boolean => hud.wave !== 0;

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** The honest "—" (W7): every cell renders it until the world exists. */
export const DASH = "—";

const COUNTER_LABELS = [
	"integrity",
	"resource",
	"income/min",
	"kills",
	"highest",
	"restarts",
] as const;

/** The graticule: twelve ticks across the wave's span, the last three
 *  running hot amber (DESIGN.md Components). */
const TICK_COUNT = 12;
const TICK_HOT_TAIL = 3;

const clockCells = (hud: HudSummaryRow): Array<string> => {
	if (!hasWorld(hud)) return [DASH, DASH, DASH, DASH];
	const ticksLeft = Math.max(0, RUST.waveDurationTicks - hud.tick);
	const secs = Math.max(0, Math.ceil((ticksLeft * RUST.tickMs) / 1000));
	const text = `${pad2(Math.floor(secs / 60))}${pad2(secs % 60)}`;
	return [...text];
};

const ticksOn = (hud: HudSummaryRow): number => {
	if (!hasWorld(hud)) return 0;
	const duration = RUST.waveDurationTicks || 1;
	const ticksLeft = Math.max(0, duration - hud.tick);
	const ratio = Math.max(0, Math.min(1, 1 - ticksLeft / duration));
	return Math.round(ratio * TICK_COUNT);
};

/** W1: the ONE threshold system — the integrity counter alone takes the
 *  bands, off the mirrored maximum. */
const integrityClass = (integrity: number): string => {
	const pct = (integrity / RUST.integrityMax) * 100;
	if (pct <= WARNING.danger) return "counter-danger";
	if (pct <= WARNING.warn) return "counter-warn";
	return "";
};

const counterValues = (hud: HudSummaryRow): Array<string> => {
	if (!hasWorld(hud)) {
		return Arr.makeBy(COUNTER_LABELS.length, () => DASH);
	}
	return [
		`${Math.round(hud.counters.integrity)}`,
		`${Math.floor(hud.counters.resource)}`,
		hud.incomePerMin === null ? DASH : `+${hud.incomePerMin}`,
		`${hud.counters.kills}`,
		`${hud.highest}`,
		`${hud.restarts}`,
	];
};

/** The wave's boundary roll: announced when it changes, "—" on an untouched
 *  NONE roll (nothing to say). */
export const rollValue = (hud: HudSummaryRow): string => {
	const modifier = hud.modifier;
	if (modifier === null || modifier.event.tag === "None") return DASH;
	return modifier.event.tag.toUpperCase();
};

// The status plate (R9): the plate reads CURRENT health — the connection
// line plus the stale flag off the summary. Copy language: the branch's
// Board voice (PRODUCT.md), one amber signal, ivory on charcoal. The
// cannot-reach line is this phase's draft; the P7.5 council rules it (R6:
// it must not read as transient — reload is the remedy). The plate runs
// amber whenever it is not calm: not connected, stale, or degraded; a dead
// process keeps its own danger color inside the hot plate.
export const plateIsHot = (model: Model): boolean =>
	model.status._tag !== "Connected" || model.hud.stale || model.hud.degraded;

/** The plate's connection truth, as text (the strip renders it too). The
 *  cannot-reach line speaks human (008 P7.5, R6 copy ruled by the council):
 *  the visitor face never reads the raw exception — the connection logs it. */
export const connectionText = (model: Model): string =>
	model.status._tag === "Connecting"
		? "connecting"
		: model.status._tag === "Connected"
			? `connected ${model.status.identity.slice(0, 10)}…${
					model.hud.stale ? " · transport stale" : ""
				}`
			: model.status._tag === "TransportStale"
				? `transport stale — ${model.status.reason}`
				: "cannot reach the world — the arena is unreachable right now; reload to try again";

const statusLines = (model: Model, h: HtmlBuilder<Message>): Array<Html> => {
	const lines: Array<Html> = [
		h.span([h.Class("status-line")], [connectionText(model)]),
	];
	if (model.hud.degraded) {
		// 006 D4 carried over: the degraded-oracle line, in the plate's voice.
		lines.push(
			h.span([h.Class("status-line")], ["oracle degraded — random fallback"]),
		);
	}
	for (const name of model.deadProcesses) {
		lines.push(
			h.span([h.Class("status-line plate-dead")], [`dead process: ${name}`]),
		);
	}
	return lines;
};

const plateClass = (model: Model): string =>
	["board-status", plateIsHot(model) ? "plate-hot" : ""]
		.filter((part) => part.length > 0)
		.join(" ");

/** D7: the executing-node highlight rides the subscription but is SAMPLED —
 *  ~5 Hz display refresh (MOTION.highlightMs), never per-tick flicker. The
 *  editor (P9) drives it with a read of the executing node and an apply to
 *  its DOM. Returns the interval handle — the caller's scope owns it. */
export const sampleHighlight = (
	read: () => string | null,
	apply: (id: string | null) => void,
	intervalMs: number = MOTION.highlightMs,
): number => {
	let last: string | null = null;
	return window.setInterval(() => {
		const current = read();
		if (current !== last) {
			last = current;
			apply(current);
		}
	}, intervalMs);
};

const rosterRow = (
	h: HtmlBuilder<Message>,
	entry: HudSummaryRow["roster"][number],
	selected: Option.Option<number>,
): Html => {
	const id = `module ${entry.id}${entry.restarting ? " · restarting" : ""}`;
	return h.div(
		[
			h.Class(
				[
					"roster-row",
					Option.isSome(selected) && selected.value === entry.id
						? "roster-selected"
						: "",
				]
					.filter((part) => part.length > 0)
					.join(" "),
			),
		],
		[
			h.span([h.Class("roster-id")], [id]),
			flapCell(h, {
				value: entry.program,
				size: "xs",
				class: `roster-state roster-${entry.program}`,
			}),
		],
	);
};

const counterRow = (
	h: HtmlBuilder<Message>,
	label: string,
	value: string,
	bandClass: string,
): Html =>
	h.div(
		[h.Class("counter-row")],
		[
			h.b([h.Class("counter-label")], [label]),
			h.span(
				[
					h.Class(
						["counter-value", bandClass]
							.filter((part) => part.length > 0)
							.join(" "),
					),
				],
				[value],
			),
		],
	);

export const boardView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const cells = clockCells(model.hud);
	const on = ticksOn(model.hud);
	const values = counterValues(model.hud);
	const roll = rollValue(model.hud);
	const world = hasWorld(model.hud);
	const play = model.mode._tag === "Play";
	return h.aside(
		[
			h.Class("board board-down:board-stacked"),
			h.Attribute("aria-label", "world announcements"),
		],
		[
			h.div([h.Class("board-plate")], ["harness-td"]),
			h.div(
				[h.Class("board-promise")],
				[
					"the tower runs the defense as a program — rewrite its modules to survive",
				],
			),
			h.div(
				[h.Class("board-row")],
				[
					h.span([h.Class("board-label")], ["wave"]),
					flapCell(h, {
						value: world ? pad2(model.hud.wave) : DASH,
						size: "xl",
						label: `wave ${world ? model.hud.wave : DASH}`,
					}),
				],
			),
			h.div(
				[h.Class("board-row")],
				[
					h.span([h.Class("board-label")], ["next wave"]),
					h.div(
						[h.Class("clock-stack")],
						[
							h.div(
								[h.Class("clock-cells")],
								cells.map((digit) => flapCell(h, { value: digit, size: "md" })),
							),
							// The graticule hides until there is a world — at
							// boot it reads as ornament (008 P7.5, Inigo).
							...(world
								? [
										h.div(
											[h.Class("tick-scale")],
											Arr.makeBy(TICK_COUNT, (i) =>
												h.i(
													[
														h.Class(
															i < on
																? `tick ${i >= TICK_COUNT - TICK_HOT_TAIL ? "tick-hot" : "tick-on"}`
																: "tick",
														),
													],
													[],
												),
											),
										),
									]
								: []),
						],
					),
				],
			),
			h.div(
				[h.Class("board-row")],
				[
					h.span([h.Class("board-label")], ["roll"]),
					flapCell(h, {
						value: roll,
						size: "sm",
						label: `roll ${roll}`,
						class: roll === DASH ? "" : "roll-hot",
					}),
				],
			),
			h.div(
				[h.Class("board-roster")],
				model.hud.roster.map((entry) =>
					rosterRow(h, entry, model.selectedModule),
				),
			),
			h.div(
				[h.Class("board-counters")],
				COUNTER_LABELS.map((label, i) =>
					counterRow(
						h,
						label,
						values[i] ?? DASH,
						// W1's bands are a live-world reading: the honest dash
						// carries no band (008 P7.5, Tynan).
						world && label === "integrity"
							? integrityClass(model.hud.counters.integrity)
							: "",
					),
				),
			),
			h.div(
				[h.Class(plateClass(model)), h.Role("status")],
				statusLines(model, h),
			),
			h.button(
				[
					h.Class(
						["board-gate hover:gate-hover", play ? "gate-open" : ""]
							.filter((part) => part.length > 0)
							.join(" "),
					),
					h.Attribute("aria-expanded", String(play)),
					h.OnClick(play ? Message.ClickedSpectate() : Message.ClickedPlay()),
				],
				[play ? "close override" : "play — manual override"],
			),
		],
	);
};
