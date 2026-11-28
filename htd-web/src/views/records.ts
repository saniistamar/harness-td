// The records column: the journal and the tree, one scroll column beside
// the board. Both are summaries; their headers open the full reading
// screens. Pure in the model.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Message } from "../message";
import { journalSummaryView } from "./journal";
import { treeSummaryView } from "./tree";

export const recordsView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.aside(
		[
			h.Class("records board-down:records-stacked board-down:records-flow"),
			h.Attribute("aria-label", "records"),
		],
		[journalSummaryView(model, h), treeSummaryView(model, h)],
	);
