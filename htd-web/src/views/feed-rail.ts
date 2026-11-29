// The feed rail (027 D11/D12): the memory — comments, actions and events
// on one arrival-ordered timeline, newest toward the working area. Every
// row carries its author (system or player, colour-coded), its name and
// the structured details; world rows say `world`. The rail is the only
// scrolling region on the screen, collapsed by the handle on its inner
// edge. The spectator filter (the per-tick leaks and all but the latest
// Core death) keeps authorship and outcome, not an audit.

import { Array as Arr } from "effect";
import { CustomElement } from "foldkit";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { FeedEntryRow, HudPlayer } from "../message";
import { Message } from "../message";

/** The feed's follow element (027 R49): the rail keeps the newest row
 *  fully in viewport at rest. The element watches its own rows and holds
 *  its scroll parent pinned to the bottom for as long as the reader
 *  rests there; a scroll up lifts the pin, a scroll back down arms it
 *  again. The oldest-at-top order stays — only the scroll follows. */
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
		this.pinned = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
	};

	/** The follow itself: a pinned scroller rides the newest row. The
	 *  at-rest test lives on scroll events — re-testing AFTER rows grow
	 *  would call a pinned reader unpinned and drop the follow. */
	private follow(): void {
		const el = this.scroller;
		if (el === undefined || !this.pinned) return;
		el.scrollTop = el.scrollHeight;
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

/** The web's spectator filter. The sim keeps the full authoritative
 *  feed; the browser keeps the leak bursts the sim already folds (one
 *  row per tick burst, 027 R49) and all but the latest core death.
 *  What remains is authorship and outcome, not an audit trail. */
export const spectatorRows = (
	rows: ReadonlyArray<FeedEntryRow>,
): ReadonlyArray<FeedEntryRow> => {
	let lastDeathId = -1;
	for (const row of rows) {
		if (row.kind === "core_death") lastDeathId = row.id;
	}
	return rows.filter(
		(row) => row.kind !== "core_death" || row.id === lastDeathId,
	);
};

/** The row's class (027 D11): `agent` posts are comments; the player
 *  reducers' rows are actions; the world's answers are events. An unknown
 *  kind follows its author. */
export const rowClass = (row: FeedEntryRow): "comment" | "action" | "event" => {
	if (row.kind === "agent") return "comment";
	const actions = [
		"place",
		"load_accepted",
		"load_refused",
		"remove",
		"purchase",
	];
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
	if (player !== undefined) return { name: player.name, colour: player.colour };
	return { name: "world", colour: null };
};

const DANGER_KINDS: Record<string, true> = {
	leak: true,
	core_death: true,
	load_refused: true,
};

export const feedRow = (
	h: HtmlBuilder<Message>,
	row: FeedEntryRow,
	players: ReadonlyArray<HudPlayer>,
): Html => {
	const kind = rowClass(row);
	const author = authorOf(row, players);
	const danger = DANGER_KINDS[row.kind] === true;
	return h.div(
		[
			h.Class(
				[
					"feed-row",
					`feed-${kind}`,
					author.colour === null ? "feed-world" : "feed-player",
					danger ? "row-danger" : "",
				]
					.filter(Boolean)
					.join(" "),
			),
		],
		[
			// The author: a colour chip for a player, the world's plain name
			// for the system voice.
			author.colour === null
				? h.span([h.Class("feed-author")], [author.name])
				: h.span(
						[h.Class("feed-author")],
						[
							h.i([
								h.Class("feed-chip"),
								h.Attribute("style", `background: ${author.colour}`),
								h.Attribute("aria-hidden", "true"),
							]),
							h.span([h.Class("feed-author-name")], [author.name]),
						],
					),
			h.span([h.Class("feed-text")], [row.text]),
			...(row.details.length > 0
				? [h.span([h.Class("feed-details")], [row.details])]
				: []),
		],
	);
};

/** The rail's body: the arrival-ordered timeline, newest at the bottom —
 *  toward the working area. The rows ride the follow element (027 R49):
 *  at rest the newest row stays fully in viewport. */
export const feedRowsView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const rows = spectatorRows(model.feed);
	const follow = FeedFollowEl.withMessage(h);
	// R44: an empty state renders empty — no teaching copy.
	return follow(
		[h.Class("feed-rows"), h.Attribute("role", "log")],
		rows.map((row) => feedRow(h, row, model.hud.players)),
	);
};

/** The feed rail: the three classes' timeline and the collapse handle on
 *  the inner edge (027 D12). Collapsed, the rail folds to the handle. */
export const feedRailView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.aside(
		[
			h.Class(
				["feed-rail", model.railOpen ? "" : "feed-rail-closed"]
					.filter(Boolean)
					.join(" "),
			),
			h.Attribute("aria-label", "feed"),
		],
		[
			h.div(
				[h.Class("feed-scroll")],
				[h.div([h.Class("feed-head")], ["feed"]), feedRowsView(model, h)],
			),
			h.button(
				[
					h.Class("rail-handle"),
					h.Attribute(
						"aria-label",
						model.railOpen ? "collapse the feed" : "expand the feed",
					),
					h.Attribute("aria-expanded", String(model.railOpen)),
					h.OnClick(Message.RailToggled()),
				],
				[],
			),
		],
	);
