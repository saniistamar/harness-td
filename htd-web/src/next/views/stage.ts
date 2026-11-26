// The stage (008 P7.3): the arena window — the tarmac the game shows
// through — and the overlays that ride over it: the resume veil, the wave
// banner (its cascade of flap cells, the arrival banner among the model's
// banner beats), the loss flash, and the refusal toast. The stage carries
// the arena MOUNT POINT — the element P8.2's arena mount owns; the mount
// itself lands in P8 (the downward channel is R7's element-command queue).
// The banner and the toast unmount when the model clears their beat, so
// their fade is a mount animation, never a timer.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { ArenaMount } from "../arena/mount";
import type { Model } from "../main";
import type { Message } from "../message";
import { flapCell } from "./flap";

/** Banner fold-in cell budget: past this the line reads as one plain mono
 *  plate instead of a cell cascade — the fold stays legible, never a blur. */
const BANNER_CELL_MAX = 24;
/** Past fourteen characters the cascade steps down to the compact cells. */
const BANNER_COMPACT_AT = 14;

/** The banner cascade: one cell per letter, folding in staggered — the
 *  signature announce. The container is keyed by the banner's content, so a
 *  new banner remounts the cells and the cascade replays; the stagger is
 *  CSS off each cell's cascadeIndex (one flipStaggerMs per cell), never a
 *  timer. */
const bannerCells = (
	banner: { main: string },
	h: HtmlBuilder<Message>,
): Html => {
	const chars = [...banner.main];
	const compact = chars.length > BANNER_COMPACT_AT;
	const cells =
		chars.length > BANNER_CELL_MAX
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

export const stageView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.section(
		[h.Class("stage board-down:stage-held")],
		[
			h.div(
				[h.Class("stage-frame")],
				[
					// Every overlay child is KEYED: an unkeyed sibling list
					// realigns by index, so a conditional sibling's unmount
					// patched a persistent overlay in place — the loss flash
					// snapped to opacity 1 carrying the banner's beat (008
					// P8.6 retune 19, live-probed). Keys make each overlay
					// its own identity: a sibling's unmount removes only the
					// sibling.
					h.div(
						[h.Key("arena"), h.Class("arena-mount"), h.OnMount(ArenaMount())],
						[],
					),
					// The resume veil (W8) renders persistently: the show
					// class toggles, so the opacity transition fades BOTH
					// ways — a conditional mount snaps in and out (008 P7.5).
					// The resting veil leaves the a11y tree (aria-hidden).
					h.div(
						[
							h.Key("veil"),
							h.Class(
								[
									"stage-veil",
									model.veil ? "veil-show" : "",
									"motion-reduce:motion-still",
								]
									.filter((part) => part.length > 0)
									.join(" "),
							),
							h.AriaHidden(!model.veil),
						],
						["reconnecting — the board holds"],
					),
					// The wave banner (W10): wave N, the archetype debut, the
					// swap line, the arrival banner — the model's banner beat.
					Option.isSome(model.banner)
						? h.div(
								[
									h.Key("banner"),
									h.Class("wave-banner banner-show motion-reduce:motion-still"),
									h.Role("status"),
									// One name for the announcement; the cascade
									// cells carry their own letter labels.
									h.Attribute("aria-label", model.banner.value.main),
								],
								[
									bannerCells(model.banner.value, h),
									...(model.banner.value.sub.length > 0
										? [
												h.span(
													[h.Class("banner-sub")],
													[model.banner.value.sub],
												),
											]
										: []),
								],
							)
						: h.empty,
					// The loss flash (W10): persistent like the veil — the red
					// beat fades in on show and out on clear (008 P7.5).
					h.div(
						[
							h.Key("loss-flash"),
							h.Class(
								["loss-flash", model.lossFlash ? "flash-show" : ""]
									.filter((part) => part.length > 0)
									.join(" "),
							),
						],
						[],
					),
					// The refusal toast (W4): alert role, code badges, raw
					// transport lines — a refused push never renders calm.
					Option.isSome(model.toast)
						? h.div(
								[h.Key("toast"), h.Class("toast-anchor")],
								[
									h.div(
										[
											h.Class(
												"refusal-surface toast-show motion-reduce:motion-still",
											),
											h.Role("alert"),
										],
										Arr.map(model.toast.value, (refusal) =>
											h.div(
												[h.Class("refusal-line")],
												[
													...(refusal.validation
														? [
																h.span(
																	[h.Class("refusal-code")],
																	[refusal.code],
																),
															]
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
							)
						: h.empty,
				],
			),
		],
	);
