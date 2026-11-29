// The navbar (027 D12): the brand, the three doors (game, modules,
// upgrades), and the connection truth (online, connecting, offline) with
// the visual indicator — the only HUD. Amber when it is not calm; the
// truth reads the existing shell state (the status union plus the stale
// heartbeat flag).
//
// The sound switch rides beside the truth: the page's voice is the
// spectator's choice, and the page starts closed.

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

/** The switch's glyph: a speaker, struck through while the page is
 *  muted, with the waves when it is open. The current colour carries the
 *  state — the icon never paints itself. */
const soundIcon = (muted: boolean, h: HtmlBuilder<Message>): Html =>
	h.svg(
		[
			h.Attribute("viewBox", "0 0 24 24"),
			h.Attribute("width", "15"),
			h.Attribute("height", "15"),
			h.Attribute("aria-hidden", "true"),
		],
		[
			h.path(
				[
					h.Attribute("d", "M4 9.5h3.4L12 5.6v12.8L7.4 14.5H4z"),
					h.Attribute("fill", "currentColor"),
				],
				[],
			),
			...(muted
				? [
						h.path(
							[
								h.Attribute("d", "M15.5 9.5l5 5M20.5 9.5l-5 5"),
								h.Attribute("fill", "none"),
								h.Attribute("stroke", "currentColor"),
								h.Attribute("stroke-width", "1.7"),
								h.Attribute("stroke-linecap", "round"),
							],
							[],
						),
					]
				: [
						h.path(
							[
								h.Attribute("d", "M15.2 9.4a4.4 4.4 0 0 1 0 5.2"),
								h.Attribute("fill", "none"),
								h.Attribute("stroke", "currentColor"),
								h.Attribute("stroke-width", "1.7"),
								h.Attribute("stroke-linecap", "round"),
							],
							[],
						),
						h.path(
							[
								h.Attribute("d", "M18.2 6.6a8.4 8.4 0 0 1 0 10.8"),
								h.Attribute("fill", "none"),
								h.Attribute("stroke", "currentColor"),
								h.Attribute("stroke-width", "1.7"),
								h.Attribute("stroke-linecap", "round"),
							],
							[],
						),
					]),
		],
	);

/** The sound switch: a toggle beside the connection truth. It carries the
 *  state in the pressed attribute and in the glyph — the page starts
 *  muted, and the press is the only thing that opens it. */
const soundButton = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.button(
		[
			h.Class(["nav-mute", model.muted ? "" : "nav-mute-open"].join(" ")),
			h.Attribute("aria-label", "sound"),
			h.Attribute("aria-pressed", model.muted ? "false" : "true"),
			h.OnClick(Message.MuteToggled()),
		],
		[soundIcon(model.muted, h)],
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
			// The truth and the switch ride together at the right edge: the
			// status keeps its trailing dot, the switch sits beside it.
			h.span(
				[h.Class("nav-truth-group")],
				[
					soundButton(model, h),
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
			),
		],
	);
};
