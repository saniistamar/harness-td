// The inspector panel (018 P6.5): the two reads the bench surface gains —
// the shared energy pool (allocation vs cap) and each module's
// target_mode. The pool reads the same rows the module's load path
// measures (projections/energy.ts): the committed live draw, the staged
// reservations on top, the cap the owned tree buys. The target mode rides
// the module rows (018 P4.2 made it the policy). Read-only: no purchase,
// no steering — the module row is the truth. Pure in the model.

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Message } from "../message";

/** The pool's fraction full, 0..1 — the meter's fill. */
export const poolFrac = (
	live: number,
	reserved: number,
	cap: number,
): number => (cap <= 0 ? 0 : Math.min(1, (live + reserved) / cap));

export const inspectorView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const { live, reserved, cap } = model.hud.energy;
	const world = model.hud.wave !== 0;
	// The pie mock's segment meter: 24 segments, the filled count carries
	// the allocation — live amber, reserved hollow-amber (018 P6.5).
	const SEGMENTS = 24;
	const filled = Math.round(poolFrac(live, reserved, cap) * SEGMENTS);
	const liveFilled = Math.round(poolFrac(live, 0, cap) * SEGMENTS);
	return h.div(
		[
			h.Class("inspector board-down:inspector-stacked"),
			h.Attribute("aria-label", "inspector"),
		],
		[
			h.div([h.Class("inspector-head")], ["inspector"]),
			// The shared pool (018 P6.5): allocation vs cap — live plus the
			// staged reservations ride one meter.
			h.div(
				[
					h.Class("pool-meter"),
					h.Attribute("aria-label", "shared energy pool"),
				],
				[
					h.span(
						[h.Class("pool-read")],
						[
							world
								? `${live + reserved} / ${cap} — live ${live} · reserved ${reserved}`
								: "—",
						],
					),
					h.div(
						[
							h.Class("pool-bar"),
							h.Attribute("role", "img"),
							h.Attribute(
								"aria-label",
								`pool ${Math.round(poolFrac(live, reserved, cap) * 100)}% full`,
							),
						],
						Arr.makeBy(SEGMENTS, (i) =>
							h.i(
								[
									h.Class(
										i < liveFilled
											? "pool-seg pool-seg-live"
											: i < filled
												? "pool-seg pool-seg-reserved"
												: "pool-seg",
									),
								],
								[],
							),
						),
					),
				],
			),
			// The module target modes (018 P4.2): the policy each module's
			// reads run under — one mono line per module, the row's truth.
			// The rows stack inside the panel's own flex column; the list
			// carries no class of its own (018 P6.5).
			h.div(
				[h.Attribute("aria-label", "module target modes")],
				model.hud.roster.length === 0
					? [h.span([h.Class("inspector-empty")], [world ? "no modules" : "—"])]
					: Arr.map(model.hud.roster, (entry) =>
							h.div(
								[h.Class("target-row")],
								[
									// The id reads the roster's mono grey; the mode reads the
									// journal's ivory kind style — the panel composes the
									// cabinet's existing text families (018 P6.5).
									h.span([h.Class("roster-id")], [`module ${entry.id}`]),
									h.span([h.Class("journal-kind")], [entry.targetMode]),
								],
							),
						),
			),
		],
	);
};
