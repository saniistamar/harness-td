// The stage banner: one cascade builder, the stage's cell budgets, and
// the plain mono plate past the cell cap. Read-only: no toast, no push.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { Message } from "../message";
import { SHELL } from "../tokens";
import { flapCell } from "./flap";

/** The plain plate past the cascade cap rides the shell's cell budget —
 *  the same token the banner span's readable-hold math covers. */
const BANNER_CELL_MAX = SHELL.bannerCellsMax;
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
 *  announcement, the cascade plus the mono amber sub-line (R46: a tower
 *  event's sub-line pins its owner — name + colour chip). */
export const bannerView = (
	banner: { main: string; sub: string; subColour: string | null },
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
				? [
						h.span(
							[h.Class("banner-sub")],
							[
								...(banner.subColour !== null
									? [
											h.i([
												h.Class("feed-chip"),
												h.Attribute("style", `background: ${banner.subColour}`),
												h.Attribute("aria-hidden", "true"),
											]),
										]
									: []),
								banner.sub,
							],
						),
					]
				: []),
		],
	);
