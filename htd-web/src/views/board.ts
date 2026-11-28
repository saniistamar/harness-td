// The Board column (008 P7.3): the cabinet announcing the world. Every
// semantic state change arrives as a split-flap fold — the wave headline,
// the stopwatch over its run clock (019 D5/P6.2), the slot refill marks,
// the wave's roll, each module's program state. 20 Hz row noise
// (integrity, resource, kills) renders as plain tabular text and never
// flips: the fold carries meaning, not motion.
//
// Kept from the branch's Board (D8): the W1 threshold system drives the
// integrity bands, the rolling 30 s income (W14) rides the summary the feed
// ships, and the honest "—" renders whenever no world has arrived (W7) —
// the board never invents defaults. 019 D8's grant: the stopwatch, the pie
// mock's slot refill marks (from the wave row's `slot_ready` — when a
// spawn can happen, never what) and the budget readout; the countdown
// graticule and its wave timer are gone with the fixed wave window, and
// no last-AI-reason rail ever prints (019 D6). The bottom rail carries the
// status plate (connected, transport-stale, oracle-degraded, cannot-reach
// — R4/R6 extend the plate past the entry's three states) and the play
// gate, which keeps its `aria-expanded` and opens the workspace. Pure in
// the model: it reads, it never reaches into the connection, the store, or
// the arena mount.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import { type HudSummaryRow, Message } from "../message";
import { MOTION, RUST, WARNING } from "../tokens";
import { flapCell } from "./flap";
import { recordsView } from "./records";

/** W7: wave 0 is the projection's no-world answer — the board renders "—"
 *  until a world row lands. */
export const hasWorld = (hud: HudSummaryRow): boolean => hud.wave !== 0;

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** The honest "—" (W7): every cell renders it until the world exists. */
export const DASH = "—";

const COUNTER_LABELS = [
	"integrity",
	"credits",
	"income/min",
	"budget",
	"kills",
	"highest",
	"restarts",
] as const;

/** The stopwatch (019 D5/P6.2): mm:ss over the run's elapsed ticks — the
 *  only time read on the board (R30). The tick counter advances only on
 *  simulated ticks, so pauses are excluded by construction; no countdown
 *  ring, no wave timer — the run is endless (019 D4). */
export const clockCells = (hud: HudSummaryRow): Array<string> => {
	if (!hasWorld(hud)) return [DASH, DASH, DASH, DASH];
	const secs = Math.max(0, Math.floor((hud.elapsedTicks * RUST.tickMs) / 1000));
	const hours = Math.floor(secs / 3600);
	const text =
		hours > 0
			? `${pad2(hours)}${pad2(Math.floor((secs % 3600) / 60))}${pad2(secs % 60)}`
			: `${pad2(Math.floor(secs / 60))}${pad2(secs % 60)}`;
	return [...text];
};

/** The slot refill marks (019 P6.2): one mark per slot, from the public
 *  wave row's `slot_ready` — the wave-relative tick each slot's next spawn
 *  CAN happen on. The marks say when, never what: a spent slot shows the
 *  second it refills, a ready slot shows nothing (it can fire now). The
 *  plan stays hidden until each spawn fires. */
export const slotMark = (
	readyTick: number | undefined,
): { state: "ready" | "refilling"; label: string } =>
	readyTick === undefined || readyTick <= 0
		? { state: "ready", label: "ready" }
		: {
				state: "refilling",
				label: `+${Math.ceil((readyTick * RUST.tickMs) / 1000)}s`,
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
		hud.budget === null ? DASH : `${hud.budget}`,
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

const moduleMark = (
	state: "live" | "staged" | "idle",
	h: HtmlBuilder<Message>,
): Html =>
	h.span(
		[h.Class(`module-mark mark-${state}`), h.Attribute("aria-hidden", "true")],
		[],
	);

const rosterRow = (
	h: HtmlBuilder<Message>,
	entry: HudSummaryRow["roster"][number],
	selected: Option.Option<number>,
): Html => {
	const isSelected = Option.isSome(selected) && selected.value === entry.id;
	return h.button(
		[
			h.Class(
				["roster-row", isSelected ? "roster-selected" : ""]
					.filter((part) => part.length > 0)
					.join(" "),
			),
			h.Attribute("aria-pressed", String(isSelected)),
			h.OnClick(Message.SelectedModule({ id: entry.id })),
		],
		[
			h.span(
				[h.Class("roster-id")],
				[`module ${entry.id}${entry.restarting ? " · restarting" : ""}`],
			),
			h.span([h.Class("roster-state-label")], [entry.program.toUpperCase()]),
			moduleMark(entry.program, h),
		],
	);
};

const counterRow = (
	h: HtmlBuilder<Message>,
	label: string,
	value: string,
	bandClass: string,
	barPct: number | null,
): Html =>
	h.div(
		[h.Class("counter-row")],
		[
			h.div(
				[h.Class("counter-line")],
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
			),
			...(barPct === null
				? []
				: [
						h.div(
							[h.Class(["counter-bar", bandClass].filter(Boolean).join(" "))],
							[
								h.div(
									[
										h.Class("counter-fill"),
										h.Attribute("style", `width: ${barPct}%`),
									],
									[],
								),
							],
						),
					]),
		],
	);

const slotMarks = (
	h: HtmlBuilder<Message>,
	hud: HudSummaryRow,
	world: boolean,
): Html =>
	h.div(
		[
			h.Class("slot-marks"),
			h.Attribute("aria-label", "slot refill marks — when a spawn can happen"),
		],
		// The marks hide until there is a world — at boot they read as
		// ornament (008 P7.5, Inigo).
		world
			? Arr.makeBy(Math.max(0, hud.slots ?? 0), (i) => {
					const mark = slotMark(hud.slotReady[i]);
					return h.i(
						[
							h.Class(
								[
									"slot-mark",
									mark.state === "ready" ? "slot-ready" : "slot-refilling",
								]
									.filter((part) => part.length > 0)
									.join(" "),
							),
							h.Attribute("aria-label", `slot ${i + 1} ${mark.label}`),
						],
						[mark.state === "ready" ? "" : mark.label],
					);
				})
			: [],
	);

export const boardView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const cells = clockCells(model.hud);
	const values = counterValues(model.hud);
	const roll = rollValue(model.hud);
	const world = hasWorld(model.hud);
	return h.aside(
		[
			h.Class("board board-down:board-stacked board-down:board-flow"),
			h.Attribute("aria-label", "world announcements"),
		],
		[
			h.div([h.Class("records-in-board")], [recordsView(model, h)]),
			h.div([h.Class("board-plate")], ["harness-td"]),
			h.div(
				[h.Class("board-promise")],
				["the defense is a program the agent writes — watch it hold the line"],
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
					h.span(
						[h.Class("board-wave-meta")],
						[
							world
								? `budget ${model.hud.budget ?? DASH} · slots ${model.hud.slots ?? DASH}`
								: DASH,
						],
					),
				],
			),
			// The stopwatch (019 D5/P6.2): the run's elapsed time, the only
			// clock on the board. The run is endless; no countdown rides it.
			h.div(
				[h.Class("board-row")],
				[
					h.span([h.Class("board-label")], ["stopwatch"]),
					h.div(
						[h.Class("clock-stack")],
						[
							h.div(
								[h.Class("clock-cells")],
								cells.map((digit) => flapCell(h, { value: digit, size: "md" })),
							),
						],
					),
				],
			),
			// The slot refill marks (019 P6.2): when a spawn can happen,
			// never what. The plan stays hidden until each spawn fires.
			h.div(
				[h.Class("board-row")],
				[
					h.span([h.Class("board-label")], ["slots"]),
					slotMarks(h, model.hud, world),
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
						// carries no band.
						world && label === "integrity"
							? integrityClass(model.hud.counters.integrity)
							: "",
						world && label === "integrity"
							? (model.hud.counters.integrity / RUST.integrityMax) * 100
							: null,
					),
				),
			),
			h.div(
				[h.Class(plateClass(model)), h.Role("status")],
				statusLines(model, h),
			),
		],
	);
};
