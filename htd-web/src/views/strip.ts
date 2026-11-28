// The reading screens' top strip: the world's current read, the screen
// nav, the connection truth and the read-only mark. No gate, no control.
// Pure in the model.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Screen } from "../message";
import { Message } from "../message";
import { connectionText, DASH, hasWorld } from "./board";

const navButton = (
	screen: Screen,
	label: string,
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.button(
		[
			h.Class(
				["screen-nav-button", model.screen === screen ? "nav-active" : ""]
					.filter((part) => part.length > 0)
					.join(" "),
			),
			h.Attribute("aria-current", model.screen === screen ? "page" : "false"),
			h.OnClick(Message.Navigated({ screen })),
		],
		[label],
	);

export const stripView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const world = hasWorld(model.hud);
	return h.header(
		[h.Class("screen-strip board-down:screen-strip-mobile")],
		[
			h.span([h.Class("strip-brand")], ["harness-td"]),
			h.nav(
				[h.Class("screen-nav"), h.Attribute("aria-label", "reading screens")],
				[
					navButton("board", "board", model, h),
					navButton("inspector", "inspector", model, h),
					navButton("journal", "journal", model, h),
					navButton("tree", "tree", model, h),
				],
			),
			h.span(
				[h.Class("strip-read")],
				[
					world
						? `wave ${String(model.hud.wave).padStart(2, "0")} · budget ${model.hud.budget ?? DASH} · slots ${model.hud.slots ?? DASH}`
						: "no world yet",
				],
			),
			h.span(
				[h.Class("strip-read")],
				[
					`energy ${model.hud.energy.live + model.hud.energy.reserved}/${model.hud.energy.cap}`,
				],
			),
			h.span(
				[h.Class("strip-status board-down:strip-status-mobile")],
				[connectionText(model)],
			),
			h.span([h.Class("strip-read strip-readonly")], ["read only"]),
		],
	);
};
