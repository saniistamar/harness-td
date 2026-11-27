// The ruled `~` grammar (008 P9.1, RULED into the build): "~" means "this
// cost reads a runtime input". A literal `wait` renders its clamped `Nt`
// through this one pure helper (the interpreter clamps
// `t.round().clamp(1, MOVE_MAX_TICKS)` — interpret.rs:243); a wired `t`
// keeps `~`; move keeps `~` — its cost is resource, and its own badge
// carries the number. A dynamic badge gains a `title`/`aria-label` so the
// glyph never reads as a mystery dash. One helper, two surfaces: the node
// header and the palette entry render the same price tag.

import { MOVE, WAIT } from "./registry";
import type { FieldValue, NodeType } from "./types";

/** Mirror of interpret.rs MOVE_MAX_TICKS — the wait clamp's ceiling. */
export const WAIT_MAX_TICKS = 1200;

/** The interpreter's wait clamp: `t.round().clamp(1, MOVE_MAX_TICKS)`. */
export const waitLiteralTicks = (t: number): number =>
	Math.min(WAIT_MAX_TICKS, Math.max(1, Math.round(t)));

/** The copy a dynamic badge carries — the ruled meaning of `~`, not a
 * mystery glyph. */
export const DYNAMIC_COST_TITLE =
	"cost varies — this cost reads a runtime input";

/** The wave-scaled move charge the editor mirrors (world.rs
 *  move_cost(wave) = 1 + ⌊(wave−1)/3⌋) — the palette's badge renders it
 *  from the model and the editor's setMoveCharge keeps it live. */
export const moveChargeOf = (wave: number): number =>
	wave <= 0 ? 1 : 1 + Math.floor((wave - 1) / 3);

/** The cost badge for one node under the ruled grammar. `pinWired` reports
 * whether an input pin is wired (the header knows its edges; the palette
 * never wires, so it passes `() => false`). Returns the badge text and
 * whether it is dynamic (a `~` that needs its title). */
export const costBadge = (
	def: NodeType,
	fields: Record<string, FieldValue> | undefined,
	pinWired: (pin: string) => boolean,
): { text: string; dynamic: boolean } => {
	// Value nodes are tick-free (018 P4.1, 016 D1): they price no ticks and
	// no badge — only flow nodes occupy the frame.
	if (def.group === "value") {
		return { text: "", dynamic: false };
	}
	if (def.key === MOVE) {
		// Move keeps `~` even with literal fields — the cost is the wave's
		// charge, carried by its own move-charge badge.
		return { text: "~", dynamic: true };
	}
	if (def.key === WAIT) {
		if (pinWired("t")) return { text: "~", dynamic: true };
		const t = fields?.t;
		// types.rs: the t pin's literal fallback reads 1.
		const literal = typeof t === "number" ? t : 1;
		return { text: `${waitLiteralTicks(literal)}t`, dynamic: false };
	}
	if (def.ticks !== undefined) return { text: `${def.ticks}t`, dynamic: false };
	return { text: "~", dynamic: true };
};
