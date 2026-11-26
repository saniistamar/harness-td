// The play gate (008 P9.4, the P9.1 council's "one gate, two seats"): the
// amber control extracted from the Board's bottom rail so the Board and
// the workspace's strip both render it. One builder, one convention: the
// gate reports `aria-expanded`, opens on ClickedPlay, closes on
// ClickedSpectate, and its label flips to "close override" while the
// workspace is open. No second gate convention may appear.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import { Message } from "../message";

export const gateView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const play = model.mode._tag === "Play";
	return h.button(
		[
			h.Class(
				["board-gate hover:gate-hover", play ? "gate-open" : ""]
					.filter((part) => part.length > 0)
					.join(" "),
			),
			h.Attribute("aria-expanded", String(play)),
			h.OnClick(play ? Message.ClickedSpectate() : Message.ClickedPlay()),
		],
		[play ? "close override" : "play — manual override"],
	);
};
