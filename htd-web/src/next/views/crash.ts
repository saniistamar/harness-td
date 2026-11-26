// The crash view (008 P7.3): what the Board shows when the runtime dies.
// Wired in entry.ts (`Runtime.makeApplication({ crash })`), dressed in the
// Board's status-plate language — ivory on charcoal, the one amber signal.
// It renders outside the dispatch loop, so there is no runtime to route a
// Message: reload is the remedy, and the button carries a raw DOM attribute
// for exactly that reason.

import type { Runtime } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";

import type { Model } from "../main";
import type { Message } from "../message";

export const crashView = (
	{ error }: Runtime.CrashContext<Model, Message>,
	h: HtmlBuilder<never>,
) => ({
	title: "Harness TD — the board went dark",
	body: h.div(
		[h.Class("rig crash-root")],
		[
			h.div(
				[h.Class("crash-plate board-status")],
				[
					h.div([h.Class("crash-dot")], []),
					h.h1([h.Class("crash-title")], ["the board went dark"]),
					h.p([h.Class("crash-error")], [error.message]),
					h.button(
						[
							h.Class("board-gate hover:gate-hover crash-reload"),
							h.Attribute("onclick", "location.reload()"),
						],
						["Reload"],
					),
				],
			),
		],
	),
});
