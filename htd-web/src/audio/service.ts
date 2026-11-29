// The audio service as an application resource: the player is created once
// at entry start — outside every mount and resource scope — and handed to
// the shell and the arena as one service.
//
// The seam mirrors the game database's (shell/db.ts): foldkit provides
// resources to Commands and Subscriptions, not to mount streams, so the
// arena borrows the SAME instance the entry registered. The sound is
// optional; the game is not — a page without an AudioContext plays
// nothing and complains never.

import type { PlayOptions } from "./player";
import type { Cue } from "./synth";

export interface AudioService {
	/** Play a cue. */
	readonly play: (cue: Cue, options?: PlayOptions) => void;
	/** Resume the context — a gesture handler calls it. */
	readonly unlock: () => void;
	/** Open or close the page's voice. */
	readonly setMuted: (muted: boolean) => void;
}

/** The silent service: a page without WebAudio, a test, the dev showcase
 *  — the sound is optional, the game is not. */
export const silentAudio: AudioService = {
	play: () => undefined,
	unlock: () => undefined,
	setMuted: () => undefined,
};

let registered: AudioService | null = null;

/** Register the created-once service. A second registration is a bug and
 *  throws. */
export const registerAudio = (service: AudioService): void => {
	if (registered !== null) {
		throw new Error("the audio service is already registered");
	}
	registered = service;
};

/** The created-once service, borrowed. A page that never registered one
 *  borrows the silent service. */
export const borrowAudio = (): AudioService => registered ?? silentAudio;
