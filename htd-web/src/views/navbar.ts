// The navbar (027 D12): the brand, the three doors (game, modules,
// upgrades), and the connection truth (online, connecting, offline) with
// the visual indicator — the only HUD. Amber when it is not calm; the
// truth reads the existing shell state (the status union plus the stale
// heartbeat flag).

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import { Message, type Screen } from "../message";
import { connectionTruth } from "./truth";

const NAV: ReadonlyArray<{ screen: Screen; label: string }> = [
	{ screen: "game", label: "game" },
	{ screen: "modules", label: "modules" },
	{ screen: "upgrades", label: "upgrades" },
];

const navButton = (
	screen: Screen,
	label: string,
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.button(
		[
			h.Class(
				["nav-door", model.screen === screen ? "nav-active" : ""]
					.filter(Boolean)
					.join(" "),
			),
			h.Attribute("aria-current", model.screen === screen ? "page" : "false"),
			h.OnClick(Message.Navigated({ screen })),
		],
		[label],
	);

export const navbarView = (model: Model, h: HtmlBuilder<Message>): Html => {
	// R44: the pregame band renders bare — no wordmark, no doors, no
	// truth (the wireframe's "navbar only"); the plate is the screen.
	if (model.hud.phase === "Pregame") {
		return h.header(
			[h.Class("navbar"), h.Attribute("aria-hidden", "true")],
			[],
		);
	}
	const truth = connectionTruth(model);
	return h.header(
		[h.Class("navbar")],
		[
			h.span([h.Class("nav-brand")], ["harness-td"]),
			h.nav(
				[h.Class("nav-doors"), h.Attribute("aria-label", "screens")],
				NAV.map(({ screen, label }) => navButton(screen, label, model, h)),
			),
			h.span(
				[h.Class("nav-truth"), h.Role("status")],
				[
					h.span([h.Class("nav-truth-text")], [truth.text]),
					h.i([
						h.Class(
							["nav-dot", truth.calm ? "" : "nav-dot-hot"]
								.filter(Boolean)
								.join(" "),
						),
						h.Attribute("aria-hidden", "true"),
					]),
				],
			),
		],
	);
};
