// The compact Board strip (008 P7.3, D13): the workspace's one-line Board —
// the wave, the roll, the counters inline, and the status plate's
// connection truth beside them. P9.4 lays the strip into the workspace; the
// strip itself is a pure view over the same model the Board reads, with the
// same W7 honesty: no world, no numbers.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Message } from "../message";
import { connectionText, DASH, hasWorld, plateIsHot, rollValue } from "./board";
import { flapCell } from "./flap";
import { gateView } from "./gate";

export const stripView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const hud = model.hud;
	const roll = rollValue(hud);
	return h.div(
		[h.Class("strip board-down:strip-narrow")],
		[
			h.span([h.Class("strip-plate")], ["harness-td"]),
			flapCell(h, {
				value: hasWorld(hud) ? String(hud.wave).padStart(2, "0") : DASH,
				size: "sm",
				label: `wave ${hasWorld(hud) ? hud.wave : DASH}`,
			}),
			flapCell(h, {
				value: roll,
				size: "xs",
				label: `roll ${roll}`,
				class: roll === DASH ? "" : "roll-hot",
			}),
			h.span(
				[h.Class("strip-counters board-down:strip-counters-narrow")],
				[
					hasWorld(hud)
						? `integrity ${Math.round(hud.counters.integrity)} · resource ${Math.floor(hud.counters.resource)} · kills ${hud.counters.kills} · ${
								hud.incomePerMin === null ? DASH : `+${hud.incomePerMin}/min`
							} · restarts ${hud.restarts}`
						: "no world yet",
				],
			),
			h.span(
				[
					h.Class(
						[
							"strip-status",
							"board-down:strip-status-narrow",
							plateIsHot(model) ? "plate-hot" : "",
						]
							.filter((part) => part.length > 0)
							.join(" "),
					),
				],
				[connectionText(model)],
			),
			// The gate's second seat (P9.4): the workspace's top rail carries
			// the same builder the Board renders — one gate, two seats.
			gateView(model, h),
		],
	);
};
