// The arena showcase's one message union: the rail's sampled snapshot and
// the arena mount's two reports (the same tags the lib's contract names).
// No shell, no connection, no editor — a scripted battle and its rail.

import { Schema } from "effect";
import { defineMessageUnion } from "foldkit/message";

export const BeatRow = Schema.Struct({
	id: Schema.String,
	label: Schema.String,
	state: Schema.String,
});
export type BeatRow = typeof BeatRow.Type;

export const SplitRow = Schema.Struct({
	wave: Schema.Number,
	clearTick: Schema.Number,
	restarts: Schema.Number,
});
export type SplitRow = typeof SplitRow.Type;

export const JournalLine = Schema.Struct({
	tick: Schema.Number,
	kind: Schema.String,
	text: Schema.String,
});
export type JournalLine = typeof JournalLine.Type;

export const SlotMarkRow = Schema.Struct({
	state: Schema.Literals(["ready", "refilling"]),
	label: Schema.String,
});
export type SlotMarkRow = typeof SlotMarkRow.Type;

export const Message = defineMessageUnion({
	// The rail's sample: everything it draws, folded from the store and
	// the script's beat window, ~5 times a second (the D7 sampled rate).
	Sampled: {
		beat: Schema.String,
		beats: Schema.Array(BeatRow),
		wave: Schema.Number,
		budget: Schema.Number,
		integrity: Schema.Number,
		elapsedTicks: Schema.Number,
		stopwatch: Schema.String,
		hostiles: Schema.Number,
		slots: Schema.Array(SlotMarkRow),
		splits: Schema.Array(SplitRow),
		journal: Schema.Array(JournalLine),
	},
	// The arena mount's reports (the lib's upward contract).
	ClickedRing: { angle: Schema.Number },
	ProcessDied: { name: Schema.String },
});
export type Message = typeof Message.Type;
