// The feed rail (027 D11/D12): the memory — comments, actions and events
// on one arrival-ordered timeline, newest at the top. Every row carries
// its author (system or player, colour-coded), its name and the
// structured details; world rows say `world`. The rail is the only
// scrolling region on the screen. The spectator filter (the per-tick
// leaks and all but the latest Core death) keeps authorship and outcome,
// not an audit.

import { Array as Arr } from "effect";
import { CustomElement } from "foldkit";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { FeedEntryRow, HudPlayer, Message } from "../message";
import { playerLabel } from "./player-name";

/** The feed's follow element (027 R49): the rail keeps the newest row
 *  fully in viewport at rest. The element watches its own rows and holds
 *  its scroll parent pinned to the top for as long as the reader rests
 *  there; a scroll down lifts the pin, a scroll back up arms it again.
 *  Newest-first order stays — only the scroll follows. */
class FeedFollow extends HTMLElement {
	private observer: MutationObserver | undefined;
	private scroller: HTMLElement | undefined;
	private pinned = true;

	connectedCallback(): void {
		this.observer = new MutationObserver(() => this.follow());
		this.observer.observe(this, { childList: true });
		// The rows can be the scroller themselves; otherwise the nearest
		// scrollable ancestor is the design's one scrolling rail.
		const scrollable = (el: HTMLElement): boolean => {
			const overflow = getComputedStyle(el).overflowY;
			return overflow === "auto" || overflow === "scroll";
		};
		let found: HTMLElement | null = scrollable(this)
			? this
			: this.parentElement;
		while (found !== null && !scrollable(found)) {
			found = found.parentElement;
		}
		this.scroller = found ?? undefined;
		this.scroller?.addEventListener("scroll", this.onScroll, {
			passive: true,
		});
		this.follow();
	}

	disconnectedCallback(): void {
		this.observer?.disconnect();
		this.scroller?.removeEventListener("scroll", this.onScroll);
	}

	private readonly onScroll = (): void => {
		const el = this.scroller;
		if (el === undefined) return;
		this.pinned = el.scrollTop <= 1;
	};

	/** The follow itself: a pinned scroller rides the newest row at the
	 *  top. The at-rest test lives on scroll events — re-testing AFTER
	 *  rows grow would call a pinned reader unpinned and drop the follow. */
	private follow(): void {
		const el = this.scroller;
		if (el === undefined || !this.pinned) return;
		el.scrollTop = 0;
	}
}

const FEED_FOLLOW_TAG = "htd-feed-follow";

if (
	typeof customElements !== "undefined" &&
	!customElements.get(FEED_FOLLOW_TAG)
) {
	customElements.define(FEED_FOLLOW_TAG, FeedFollow);
}

/** The typed binding the rail composes its rows under. */
export const FeedFollowEl = CustomElement.define({
	tag: FEED_FOLLOW_TAG,
	properties: {},
	events: {},
});

/** The event kinds the rail shows: the wave boundary and the Core's
 *  death. Everything else the world says is telemetry — it stays in the
 *  sim, not on the shared screen. Multiple deaths in one run stay (each
 *  is a real restart the party needs to see). */
const EVENT_KINDS: ReadonlySet<string> = new Set([
	"wave_clear",
	"boss_round",
	"core_death",
]);

/** The web's spectator filter: player actions and comments always stay;
 *  world rows only when they are one of the three boundary events. */
export const spectatorRows = (
	rows: ReadonlyArray<FeedEntryRow>,
): ReadonlyArray<FeedEntryRow> =>
	rows.filter((row) => {
		if (row.kind === "agent") return true;
		if (row.actor !== 0) return true;
		return EVENT_KINDS.has(row.kind);
	});

/** The row's class (027 D11): `agent` posts are comments; the player
 *  reducers' rows are actions; the world's answers are events. An unknown
 *  kind follows its author. */
export const rowClass = (row: FeedEntryRow): "comment" | "action" | "event" => {
	if (row.kind === "agent") return "comment";
	const actions = ["place", "load_accepted", "load_refused", "remove", "reset"];
	if (Arr.contains(actions, row.kind)) return "action";
	return row.actor === 0 ? "event" : "action";
};

/** The author behind a row: the player row for a player id, the world
 *  voice for 0 (R33: ids mint from 1, so 0 is never a player). */
const authorOf = (
	row: FeedEntryRow,
	players: ReadonlyArray<HudPlayer>,
): { name: string; colour: string | null } => {
	const player = players.find((p) => p.id === row.actor);
	if (player !== undefined) {
		return { name: playerLabel(player), colour: player.colour };
	}
	return { name: "world", colour: null };
};

const DANGER_KINDS: Record<string, true> = {
	leak: true,
	core_death: true,
	load_refused: true,
};

/** The sim writes a row's text as `headline · fact · fact`; the headline
 *  is the one title, the rest the structured facts (027 D11's rows). */
const splitText = (text: string): { title: string; facts: string[] } => {
	const parts = text.split(" · ");
	return { title: parts[0] ?? text, facts: parts.slice(1) };
};

/** `details` is `key: value · key: value`. A pair whose value already
 *  reads in the row's title or facts is dropped — the details are chosen
 *  sparingly, never the same number twice. */
const detailPairs = (
	details: string,
	shown: string,
): Array<{ key: string; value: string }> => {
	if (details.length === 0) return [];
	return details
		.split(" · ")
		.map((segment) => {
			const at = segment.indexOf(": ");
			return at === -1
				? { key: "", value: segment }
				: { key: segment.slice(0, at), value: segment.slice(at + 2) };
		})
		.filter((pair) => pair.value.length > 0 && !shown.includes(pair.value));
};

/** The row's author: a colour chip and the name for a player, the
 *  world's plain name for the system voice (R33). */
const authorTag = (
	author: { name: string; colour: string | null },
	h: HtmlBuilder<Message>,
	lead = false,
): Html =>
	h.span(
		[
			h.Class(
				["feed-author", lead ? "feed-author-lead" : ""]
					.filter(Boolean)
					.join(" "),
			),
		],
		author.colour === null
			? [author.name]
			: [
					h.i([
						h.Class("feed-chip"),
						h.Attribute("style", `background: ${author.colour}`),
						h.AriaHidden(true),
					]),
					h.span([h.Class("feed-author-name")], [author.name]),
				],
	);

export const feedRow = (
	h: HtmlBuilder<Message>,
	row: FeedEntryRow,
	players: ReadonlyArray<HudPlayer>,
): Html => {
	const kind = rowClass(row);
	const author = authorOf(row, players);
	const danger = DANGER_KINDS[row.kind] === true;
	const classes = [
		"feed-row",
		`feed-${kind}`,
		author.colour === null ? "feed-world" : "feed-player",
		danger ? "row-danger" : "",
	]
		.filter(Boolean)
		.join(" ");

	// The agent's own voice keeps its prose: one author line, one block.
	if (kind === "comment") {
		return h.keyed("div")(
			`feed-row-${row.id}`,
			[h.Class(classes)],
			[
				h.div([h.Class("feed-head-line")], [authorTag(author, h, true)]),
				h.span(
					[h.Class("feed-text")],
					[(row.note?.length ?? 0) > 0 ? (row.note ?? "") : row.text],
				),
				...(row.anchorX === undefined || row.anchorY === undefined
					? []
					: [h.span([h.Class("feed-anchor")], ["pinned to the field"])]),
			],
		);
	}

	const { title, facts } = splitText(row.text);
	const details = detailPairs(row.details, [title, ...facts].join(" · "));
	return h.keyed("div")(
		`feed-row-${row.id}`,
		[h.Class(classes)],
		[
			h.div(
				[h.Class("feed-head-line")],
				[h.span([h.Class("feed-title")], [title]), authorTag(author, h)],
			),
			facts.length > 0
				? h.div(
						[h.Class("feed-chips")],
						facts.map((fact) => h.span([h.Class("feed-chip-item")], [fact])),
					)
				: h.empty,
			details.length > 0
				? h.div(
						[h.Class("feed-details")],
						details.map((pair) =>
							h.span(
								[h.Class("feed-detail")],
								[
									pair.key.length > 0
										? h.span([h.Class("feed-detail-key")], [pair.key])
										: h.empty,
									h.span([h.Class("feed-detail-value")], [pair.value]),
								],
							),
						),
					)
				: h.empty,
			(row.note?.length ?? 0) > 0
				? h.div(
						[h.Class("feed-note")],
						[
							...(row.anchorX === undefined || row.anchorY === undefined
								? []
								: [h.span([h.Class("feed-anchor")], ["pinned"])]),
							h.span([], [row.note ?? ""]),
						],
					)
				: h.empty,
		],
	);
};

/** The rail's body: the arrival-ordered timeline, newest at the top. The
 *  rows ride the follow element (027 R49): at rest the newest row stays
 *  fully in viewport. */
export const feedRowsView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const rows = [...spectatorRows(model.feed)].reverse();
	const follow = FeedFollowEl.withMessage(h);
	// R44: an empty state renders empty — no teaching copy.
	return follow(
		[h.Class("feed-rows"), h.Attribute("role", "log")],
		rows.map((row) => feedRow(h, row, model.hud.players)),
	);
};

/** The feed rail: the three classes' timeline (027 D12). The rail is a
 *  fixed column on the desktop row; at the stacked and phone steps it is a
 *  full-width scroll box at the very bottom. The native scrollbar is its
 *  only handle. */
export const feedRailView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.aside(
		[
			h.Class("feed-rail board-down:order-4"),
			h.Attribute("aria-label", "feed"),
		],
		[
			h.div(
				[h.Class("feed-scroll")],
				[
					h.div(
						[h.Class("feed-head")],
						[
							h.span([], ["feed"]),
							h.span([h.Class("feed-order")], ["newest first"]),
						],
					),
					feedRowsView(model, h),
				],
			),
		],
	);
