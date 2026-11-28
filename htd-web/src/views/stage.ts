// The stage (008 P7.3): the arena window — the tarmac the game shows
// through — and the overlays that ride over it: the resume veil, the wave
// banner (its cascade of flap cells, the arrival banner among the model's
// banner beats), the loss flash, and the refusal toast. The stage carries
// the arena MOUNT POINT — the element P8.2's arena mount owns; the mount
// itself lands in P8 (the downward channel is R7's element-command queue).
// The banner cascade is the shared builder in views/overlays.ts (P9.4:
// one cascade builder, two stages — the workspace's miniature folds the
// same lines). The banner and the toast unmount when the model clears
// their beat, so their fade is a mount animation, never a timer.

import { Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { ArenaMount } from "../arena/mounts";
import type { Model } from "../main";
import type { Message } from "../message";
import { clockCells } from "./board";
import { flapCell } from "./flap";
import { bannerView } from "./overlays";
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
						[
							h.Key("arena"),
							h.Class("arena-mount"),
							h.Attribute("id", "arena-stage"),
							h.OnMount(ArenaMount()),
						],
						[],
					),
					// The stopwatch rides over the arena (the 2026-11-28
					// revision): one clock, now where the eye already is.
					h.div(
						[
							h.Key("stopwatch"),
							h.Class("stage-clock board-down:stage-clock-mobile"),
							h.Attribute("aria-label", "run stopwatch"),
						],
						[
							h.span([h.Class("stage-clock-label")], ["stopwatch"]),
							...clockCells(model.hud).map((digit) =>
								flapCell(h, {
									value: digit,
									size: "xs",
									label: `stopwatch ${digit}`,
								}),
							),
						],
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
					// The shared builder (P9.4: one cascade builder, two
					// stages — the workspace's miniature folds the same).
					Option.isSome(model.banner)
						? bannerView(model.banner.value, h)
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
				],
			),
		],
	);
