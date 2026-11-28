// The full journal screen: the run unrolled, the splits beside it, the
// reading strip above. No control.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Message } from "../message";
import { journalScreenBody } from "./journal";
import { stripView } from "./strip";

export const journalScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.section(
		[h.Class("journal-screen-view")],
		[
			stripView(model, h),
			h.div([h.Class("journal-screen-main")], [journalScreenBody(model, h)]),
		],
	);
