// The full feed screen: the run unrolled, the splits beside it, the
// reading strip above. No control.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Message } from "../message";
import { feedScreenBody } from "./feed";
import { stripView } from "./strip";

export const feedScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.section(
		[h.Class("feed-screen-view")],
		[
			stripView(model, h),
			h.div([h.Class("feed-screen-main")], [feedScreenBody(model, h)]),
		],
	);
