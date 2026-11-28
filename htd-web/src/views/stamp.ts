// The stage's stamp row (024 D7): the world's tick and the run clock, under
// the arena. No tone word — the shipped 3 s stale plate owns staleness.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Message } from "../message";
import { DASH, hasWorld } from "./board";
import { elapsedText } from "./journal";

export const stampRow = (model: Model, h: HtmlBuilder<Message>): Html => {
	const world = hasWorld(model.hud);
	const tick = world ? String(model.hud.tick) : DASH;
	const clock = world
		? elapsedText(model.hud.tick, model.hud.tick - model.hud.elapsedTicks)
		: DASH;
	return h.div(
		[h.Class("stamp-row"), h.Attribute("aria-label", "world clock")],
		[
			h.span([], [`tick ${tick}`]),
			h.span([], ["·"]),
			h.span([], [clock]),
			h.span([], ["· the world's time"]),
		],
	);
};
