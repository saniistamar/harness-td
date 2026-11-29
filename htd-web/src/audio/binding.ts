// The one sound binding: the arena's seam, bound to the borrowed service.
// The product's stage and the dev showcase's stage take the same one, so
// the policy lives in one place — and the voice each page opens is its
// own business.

import type { FrameMs } from "../game/db/clock";
import type { EventRow } from "../game/schema";
import { createAudioIngest } from "./ingest";
import { borrowAudio } from "./service";

/** The seam's shape — the arena's own contract for the sound hook. */
export type SoundSeam = (events: ReadonlyArray<EventRow>, now: FrameMs) => void;

/** The bound seam: one ingest for the arena, the borrowed service it plays
 *  through. The seam is the same on both stages; whether the page's voice
 *  is open is the host's own choice. */
export const soundSeam = (): SoundSeam => {
	const ingest = createAudioIngest();
	return (events, now) => {
		const audio = borrowAudio();
		for (const request of ingest.ingest(events, now)) {
			audio.play(request.cue, { gain: request.gain, pan: request.pan });
		}
	};
};
