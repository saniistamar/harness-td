// The player's name as the watch shows it: the vanity name when one is
// set, the join name otherwise. A seat URL, when registered, makes the
// name the one link in the roster — the site opens in a new tab, so the
// shared screen keeps the game.

import type { Html, HtmlBuilder } from "foldkit/html";
import type { HudPlayer } from "../game/projections/hud";
import type { Message } from "../message";

/** The public site only when it is an http(s) address; anything else is
 *  not a link. The sim refuses malformed joins; this is the render guard. */
const siteHref = (siteUrl: string): string =>
	/^https?:\/\/[^\s]+$/i.test(siteUrl.trim()) ? siteUrl.trim() : "";

export const playerLabel = (player: HudPlayer): string =>
	player.displayName.trim().length > 0 ? player.displayName : player.name;

export const playerName = (
	player: HudPlayer,
	h: HtmlBuilder<Message>,
	className: string,
): Html => {
	const label = playerLabel(player);
	const href = siteHref(player.siteUrl);
	if (href.length === 0) {
		return h.span([h.Class(className)], [label]);
	}
	return h.a(
		[
			h.Class(`${className} player-link`),
			h.Attribute("href", href),
			h.Attribute("target", "_blank"),
			h.Attribute("rel", "noopener noreferrer"),
			h.Attribute("aria-label", `${label} — open their site`),
		],
		[label],
	);
};
