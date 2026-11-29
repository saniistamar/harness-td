// The connection truth (027 D12): online, connecting, offline — read off
// the shell's existing state (the status union and the stale heartbeat
// flag, which is a transport predicate). A connected transport whose world
// rows went quiet past the stale token is offline too: the watch has
// nothing live to show.

import type { Model } from "../main";

export interface Truth {
	readonly text: "online" | "connecting" | "offline";
	/** Calm = online: the dot stays quiet; anything else runs amber. */
	readonly calm: boolean;
}

export const connectionTruth = (model: Model): Truth => {
	if (model.status._tag === "Connecting")
		return { text: "connecting", calm: false };
	if (model.status._tag !== "Connected" || model.hud.stale) {
		return { text: "offline", calm: false };
	}
	return { text: "online", calm: true };
};
