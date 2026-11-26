// The crash view (008 P6.5): what the Board shows when the runtime dies.
// Wired in entry.ts (`Runtime.makeApplication({ crash })`), styled in the
// Board's status-plate language — ivory on charcoal, the one amber signal.
// It renders outside the dispatch loop, so there is no runtime to route a
// Message: reload is the remedy, and the button carries a raw DOM
// attribute for exactly that reason.

import type { Runtime } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";

import type { Model } from "../main";
import type { Message } from "../message";
import { PALETTE } from "../tokens";

export const crashView = (
	{ error }: Runtime.CrashContext<Model, Message>,
	h: HtmlBuilder<never>,
) => ({
	title: "Harness TD — the board went dark",
	body: h.div(
		[
			h.Class("min-h-screen flex items-center justify-center"),
			h.Style({ backgroundColor: PALETTE.bg, color: PALETTE.fg }),
		],
		[
			h.div(
				[
					h.Class("flex flex-col items-center gap-3 rounded px-8 py-6"),
					h.Style({
						backgroundColor: PALETTE.panel,
						border: `1px solid ${PALETTE.ring}`,
					}),
				],
				[
					h.div([
						h.Class("h-2 w-2 rounded-full"),
						h.Style({ backgroundColor: PALETTE.warn }),
					]),
					h.h1(
						[h.Class("text-lg font-semibold tracking-wide")],
						["the board went dark"],
					),
					h.p(
						[h.Class("text-sm"), h.Style({ color: PALETTE.muted })],
						[error.message],
					),
					h.button(
						[
							h.Class("mt-1 rounded px-4 py-2 text-sm font-medium"),
							h.Style({ backgroundColor: PALETTE.warn, color: PALETTE.bg }),
							h.Attribute("onclick", "location.reload()"),
						],
						["Reload"],
					),
				],
			),
		],
	),
});
