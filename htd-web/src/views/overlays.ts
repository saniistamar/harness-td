// The workspace overlays (008 P9.4): the two announcement surfaces the
// workspace shares with the stage, extracted so ONE builder fires over
// BOTH arenas (the P9.1 ruling: one cascade builder, two stages — the
// swap line is the workspace's payoff). The wave banner keeps the stage's
// step-downs verbatim (≤24 cells, the plain mono plate past it, the
// compact step past fourteen characters); the refusal toast keeps the
// stage's alert grammar — in the workspace it anchors at the status rail.

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Message, RefusalRow } from "../message";
import { flapCell } from "./flap";

/** Banner fold-in cell budget: past this the line reads as one plain mono
 * plate instead of a cell cascade — the fold stays legible, never a blur. */
const BANNER_CELL_MAX = 24;
/** The miniature's budget (P10.4 finish review F2): a 314px frame cannot
 * seat a 21-cell cascade — past this the mini stage takes the same plain
 * mono plate (~218px, fits). The stage keeps the stage's 24 verbatim. */
export const BANNER_CELL_MAX_MINI = 13;
/** Past fourteen characters the cascade steps down to the compact cells. */
const BANNER_COMPACT_AT = 14;

/** The banner cascade: one cell per letter, folding in staggered — the
 * signature announce. The container is keyed by the banner's content, so a
 * new banner remounts the cells and the cascade replays; the stagger is
 * CSS off each cell's cascadeIndex (one flipStaggerMs per cell), never a
 * timer. `maxCells` is the stage's cell budget; a narrower stage passes a
 * smaller one and demotes to the plain plate past it. */
export const bannerCells = (
	banner: { main: string },
	h: HtmlBuilder<Message>,
	maxCells: number = BANNER_CELL_MAX,
): Html => {
	const chars = [...banner.main];
	const compact = chars.length > BANNER_COMPACT_AT;
	const cells =
		chars.length > maxCells
			? [h.span([h.Class("banner-plain")], [banner.main])]
			: chars.flatMap((ch, i) =>
					ch === " "
						? [h.span([h.Class("banner-gap board-down:banner-gap-narrow")], [])]
						: [
								flapCell(h, {
									value: ch,
									size: compact ? "banner-compact" : "banner",
									cascadeIndex: i,
								}),
							],
				);
	return h.keyed("div")(banner.main, [h.Class("banner-cells")], cells);
};

/** The wave banner's one mount: `role="status"`, one aria-label for the
 * announcement, the cascade plus the mono sub-line. */
export const bannerView = (
	banner: { main: string; sub: string },
	h: HtmlBuilder<Message>,
	maxCells: number = BANNER_CELL_MAX,
): Html =>
	h.div(
		[
			h.Key("banner"),
			h.Class("wave-banner banner-show motion-reduce:motion-still"),
			h.Role("status"),
			h.Attribute("aria-label", banner.main),
		],
		[
			bannerCells(banner, h, maxCells),
			...(banner.sub.length > 0
				? [h.span([h.Class("banner-sub")], [banner.sub])]
				: []),
		],
	);

/** The refusal toast (W4): alert role, code badges, raw transport lines —
 * a refused push never renders calm. The stage anchors it over the field;
 * the workspace anchors it at the status rail, beside the push truth it
 * describes. */
export const toastView = (
	refusals: ReadonlyArray<RefusalRow>,
	h: HtmlBuilder<Message>,
): Html =>
	h.div(
		[h.Key("toast"), h.Class("toast-anchor")],
		[
			h.div(
				[
					h.Class("refusal-surface toast-show motion-reduce:motion-still"),
					h.Role("alert"),
				],
				Arr.map(refusals, (refusal) =>
					h.div(
						[h.Class("refusal-line")],
						[
							...(refusal.validation
								? [h.span([h.Class("refusal-code")], [refusal.code])]
								: []),
							h.span(
								[],
								[
									refusal.node !== undefined
										? `${refusal.text} (${refusal.node})`
										: refusal.text,
								],
							),
						],
					),
				),
			),
		],
	);
