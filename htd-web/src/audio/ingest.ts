// The audio policy: what the game's own state sounds like. The arena
// hands over the batch off the event ring and the frame's stamp; this
// reads them and asks for the cues.
//
// The policy follows the stage's own reading (arena/fx): a body that dies
// away from the core is a kill and the archetype picks the sound, a body
// that reaches the core is a leak, and a health drop is the leak's beat.
// The sound never contradicts the picture — so it carries the stage's own
// catch-up gate, and a batch that the picture dropped stays silent.
//
// What the client cannot see, it does not claim: the sim publishes no
// shots, so the page speaks only for the events it witnessed — a body
// gone, a core hit.

import type { FrameMs } from "../game/db/clock";
import type { EventRow } from "../game/schema";
import { ARENA, FX as Tokens } from "../tokens";
import { type Cue, destroyCue } from "./synth";

/** One cue the page should play, and where it came from. */
export interface SoundRequest {
	readonly cue: Cue;
	/** The distance gain: a body at the rim is quieter than one at the
	 *  core. */
	readonly gain: number;
	/** The stereo position: the core is the listener's middle. */
	readonly pan: number;
}

/** Where a sound sits: the core is the listener's middle, the rim is
 *  quiet and wide. */
const place = (x: number, y: number): { gain: number; pan: number } => {
	const distance = Math.hypot(x, y);
	const gain = 1 / (1 + (distance / 620) ** 2);
	const pan = Math.max(-1, Math.min(1, x / ARENA.radius)) * 0.8;
	return { gain, pan };
};

export interface AudioIngest {
	/** The cues the batch calls for. */
	readonly ingest: (
		events: ReadonlyArray<EventRow>,
		now: FrameMs,
	) => ReadonlyArray<SoundRequest>;
}

export const createAudioIngest = (): AudioIngest => {
	return {
		ingest: (events, now) => {
			const requests: SoundRequest[] = [];
			// The deaths: a body gone away from the core is a kill, and the
			// archetype picks the sound; a body gone at the core is the
			// leak, and the leak speaks for itself.
			let fell = false;
			for (const event of events) {
				// The stage's catch-up gate (arena/fx): an event older than
				// the token was never drawn, so it is never heard either.
				if (now - event.at > Tokens.resume.catchUpMs) continue;
				if (event.healthDelta < 0) fell = true;
				if (event.kind !== "gone") continue;
				const atCore = Math.hypot(event.x, event.y) <= Tokens.leak.contact;
				if (atCore && event.healthDelta < 0) continue;
				const at = place(event.x, event.y);
				requests.push({
					cue: destroyCue(event.enemyKind),
					gain: at.gain,
					pan: at.pan,
				});
			}
			if (fell) requests.push({ cue: "core.leak", gain: 1, pan: 0 });
			return requests;
		},
	};
};
