// The pregame overlay (027 D4/D5/D12, PNG 4): it covers the Game screen,
// not interactable beneath. The brand cascade, the injected URL and join
// code, the joined-player count, the credit rate — live until start (R18)
// — the three-picture primer, and the start button. The button is the
// browser's ONLY mutation (D5): plainly ungated; it waits for the first
// join (R8's UI face) and the phase flips on the world row.

import type { Html, HtmlBuilder } from "foldkit/html";
import economyJson from "../../../data/game/economy.json";
import type { Model } from "../main";
import { Message } from "../message";
import { bannerCells } from "./overlays";

/** The kill-reward rate at a roster size (027 D6/R18): the data table's
 *  roster−1 slot, read live until `start` locks it on the world. */
export const rateForRoster = (roster: number): number => {
	const rates = economyJson.rateByRosterSize as ReadonlyArray<number>;
	return rates[Math.max(0, Math.min(roster, rates.length) - 1)] ?? 1;
};

export const rateText = (players: number): string => {
	const rate = rateForRoster(Math.max(1, players));
	const noun = players === 1 ? "player" : "players";
	return `Credit rate at ${players} ${noun}: ${rate}x`;
};

export const rosterCount = (players: number): string =>
	`${players} ${players === 1 ? "player" : "players"}`;

/** The three-picture primer: agent, module, Core — the game's chain in
 *  one read. They are drawings, not a tour; the captions name the idea. */
const guideStroke = {
	fill: "none",
	stroke: "currentColor",
	"stroke-width": "1.4",
	"stroke-linecap": "round",
	"stroke-linejoin": "round",
} as const;

const guideSvg = (
	children: ReadonlyArray<Html>,
	h: HtmlBuilder<Message>,
): Html =>
	h.svg(
		[
			h.Class("guide-svg"),
			h.Attribute("viewBox", "0 0 112 64"),
			h.Attribute("width", "100%"),
			h.Attribute("height", "64"),
			h.AriaHidden(true),
		],
		children,
	);

const guidePicture = (
	kind: "agent" | "module" | "core",
	h: HtmlBuilder<Message>,
): Html => {
	if (kind === "agent") {
		return guideSvg(
			[
				h.rect(
					[
						h.Class("guide-ink"),
						h.Attribute("x", "5"),
						h.Attribute("y", "12"),
						h.Attribute("width", "42"),
						h.Attribute("height", "32"),
						h.Attribute("rx", "4"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.path(
					[
						h.Class("guide-ink"),
						h.Attribute("d", "M5 20h42"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.path(
					[
						h.Class("guide-signal"),
						h.Attribute("d", "M13 29l5 4-5 4M24 37h9"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.path(
					[
						h.Class("guide-signal"),
						h.Attribute("d", "M51 28h10M61 28l-4-3v6z"),
						h.Attribute("fill", "none"),
						h.Attribute("stroke", "currentColor"),
						h.Attribute("stroke-width", "1.4"),
						h.Attribute("stroke-linecap", "round"),
						h.Attribute("stroke-linejoin", "round"),
					],
					[],
				),
				h.path(
					[
						h.Class("guide-ink"),
						h.Attribute("d", "M77 44l12-24 12 24z"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.circle(
					[
						h.Class("guide-signal"),
						h.Attribute("cx", "77"),
						h.Attribute("cy", "44"),
						h.Attribute("r", "2"),
						h.Attribute("fill", "currentColor"),
					],
					[],
				),
			],
			h,
		);
	}
	if (kind === "module") {
		return guideSvg(
			[
				h.rect(
					[
						h.Class("guide-ink"),
						h.Attribute("x", "5"),
						h.Attribute("y", "9"),
						h.Attribute("width", "17"),
						h.Attribute("height", "10"),
						h.Attribute("rx", "2"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.rect(
					[
						h.Class("guide-ink"),
						h.Attribute("x", "5"),
						h.Attribute("y", "43"),
						h.Attribute("width", "17"),
						h.Attribute("height", "10"),
						h.Attribute("rx", "2"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.rect(
					[
						h.Class("guide-ink"),
						h.Attribute("x", "37"),
						h.Attribute("y", "26"),
						h.Attribute("width", "17"),
						h.Attribute("height", "10"),
						h.Attribute("rx", "2"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.path(
					[
						h.Class("guide-signal"),
						h.Attribute("d", "M22 18v25M22 48l-3-4h6zM54 31h7M61 31l-4-3v6z"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.circle(
					[
						h.Class("guide-ink"),
						h.Attribute("cx", "13.5"),
						h.Attribute("cy", "14"),
						h.Attribute("r", "1.4"),
						h.Attribute("fill", "currentColor"),
					],
					[],
				),
				h.circle(
					[
						h.Class("guide-ink"),
						h.Attribute("cx", "45.5"),
						h.Attribute("cy", "31"),
						h.Attribute("r", "1.4"),
						h.Attribute("fill", "currentColor"),
					],
					[],
				),
				h.path(
					[
						h.Class("guide-ink"),
						h.Attribute("d", "M82 44l12-24 12 24z"),
						...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
					],
					[],
				),
				h.path(
					[
						h.Class("guide-signal"),
						h.Attribute("d", "M76 31h6"),
						h.Attribute("fill", "none"),
						h.Attribute("stroke", "currentColor"),
						h.Attribute("stroke-width", "1.4"),
						h.Attribute("stroke-linecap", "round"),
					],
					[],
				),
			],
			h,
		);
	}
	return guideSvg(
		[
			h.circle(
				[
					h.Class("guide-signal"),
					h.Attribute("cx", "56"),
					h.Attribute("cy", "27"),
					h.Attribute("r", "16"),
					...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
				],
				[],
			),
			h.circle(
				[
					h.Class("guide-ink"),
					h.Attribute("cx", "56"),
					h.Attribute("cy", "27"),
					h.Attribute("r", "8"),
					...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
				],
				[],
			),
			h.circle(
				[
					h.Class("guide-signal"),
					h.Attribute("cx", "56"),
					h.Attribute("cy", "27"),
					h.Attribute("r", "2.4"),
					h.Attribute("fill", "currentColor"),
				],
				[],
			),
			h.path(
				[
					h.Class("guide-signal"),
					h.Attribute(
						"d",
						"M8 27h16M24 27l-4-3v6zM56 2v10M56 12l-3-4h6zM104 27H88M88 27l4-3v6z",
					),
					...Object.entries(guideStroke).map(([k, v]) => h.Attribute(k, v)),
				],
				[],
			),
			h.rect(
				[
					h.Attribute("x", "28"),
					h.Attribute("y", "52"),
					h.Attribute("width", "56"),
					h.Attribute("height", "4"),
					h.Attribute("rx", "2"),
					h.Attribute("fill", "var(--htd-ring-faint)"),
				],
				[],
			),
			h.rect(
				[
					h.Class("guide-signal"),
					h.Attribute("x", "28"),
					h.Attribute("y", "52"),
					h.Attribute("width", "39"),
					h.Attribute("height", "4"),
					h.Attribute("rx", "2"),
					h.Attribute("fill", "currentColor"),
				],
				[],
			),
		],
		h,
	);
};

const guideStrip = (h: HtmlBuilder<Message>): Html =>
	h.div(
		[h.Class("pregame-guide"), h.Attribute("aria-label", "what the game is")],
		(
			[
				["agent", "your agent plays"],
				["module", "towers run modules"],
				["core", "keep the Core alive"],
			] as const
		).map(([kind, caption]) =>
			h.div(
				[h.Class("guide-frame")],
				[guidePicture(kind, h), h.span([h.Class("guide-caption")], [caption])],
			),
		),
	);

export const pregameView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const roster = Math.max(1, model.hud.players.length);
	const rate = rateText(roster);
	const count = model.hud.players.length;
	return h.div(
		[
			h.Class("pregame"),
			h.Role("dialog"),
			h.Attribute("aria-label", "pregame"),
		],
		[
			h.div(
				[h.Class("pregame-plate")],
				[
					// The brand cascade: the wordmark as one flap cell per letter.
					bannerCells({ main: "harness-td" }, h, 24),
					// R45: the plate carries the URL and the join code as mono lines,
					// so a guest self-serves joining from the TV. The capture harness
					// injects them (query params); without them the plate shows the
					// roster and the rate alone.
					...(model.joinUrl.length > 0
						? [h.span([h.Class("pregame-line")], [model.joinUrl])]
						: []),
					...(model.joinCode.length > 0
						? [h.span([h.Class("pregame-line")], [`CODE: ${model.joinCode}`])]
						: []),
					h.div(
						[h.Class("pregame-roster"), h.Attribute("aria-label", "roster")],
						[h.span([h.Class("pregame-count")], [rosterCount(count)])],
					),
					h.span([h.Class("pregame-rate")], [rate]),
					guideStrip(h),
					// The start button (027 D5/R8): the browser's only mutation,
					// ungated — it waits for the first join.
					h.button(
						[
							h.Class("pregame-start"),
							...(count === 0 ? [h.Attribute("disabled", "true")] : []),
							h.OnClick(Message.StartRequested()),
						],
						["start"],
					),
				],
			),
		],
	);
};
