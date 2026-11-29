// The arena showcase's boot (019 P8.1): the same created-once shape as the
// product entry — one store, one handlers set, one clock, registered at
// the borrow seam — with no connection and the scripted battle behind it.

import "@fontsource/saira/400.css";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/spline-sans-mono/400.css";
import "@fontsource/spline-sans-mono/600.css";

import { Runtime } from "foldkit";
import { createPlayer } from "../../../src/audio/player";
import { registerAudio } from "../../../src/audio/service";
import { systemClock } from "../../../src/game/db/clock";
import { createGameStore } from "../../../src/game/db/store";
import { createHandlers } from "../../../src/game/handlers";
import { registerGameDb } from "../../../src/shell/db";
import { init, Model, subscriptions, update, view } from "./app";
import { Message } from "./message";
import "../showcase.css";
import { bootScript } from "./script";

const db = createGameStore();
const handlers = createHandlers(db);
const clock = systemClock;
registerGameDb({ db, handlers, clock });

// The battle is audible: one player for the showcase's lifetime, the
// arena's seam plays through it, and the first press unlocks the context
// (the browser's own rule).
//
// The showcase opens its voice at boot: it is a dev surface with no
// navbar and no switch, and a silent battle is no battle to listen to.
const player = createPlayer();
registerAudio({
	play: (cue, options) => player.play(cue, options),
	unlock: () => player.unlock(),
	setMuted: (muted) => player.setMuted(muted),
});
player.setMuted(false);
document.addEventListener("pointerdown", (event) => {
	player.unlock();
	const target = event.target;
	if (!(target instanceof Element)) return;
	if (target.closest("button, [role='button'], a") === null) return;
	player.play("ui.click");
});

Runtime.run(
	Runtime.makeApplication({
		Model,
		init,
		update,
		view,
		subscriptions,
		container: document.getElementById("root"),
		devTools: { Message },
	}),
);

bootScript();
