// The three self-hosted faces (008 P7.1, from the branch): @fontsource CSS,
// no CDN. They ride ahead of the stylesheet import so the Board's faces are
// declared before any rule references them.
import "@fontsource/saira/400.css";
import "@fontsource/saira/600.css";
import "@fontsource/saira-condensed/500.css";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/saira-condensed/700.css";
import "@fontsource/spline-sans-mono/400.css";
import "@fontsource/spline-sans-mono/600.css";

import "virtual:uno.css";

import { Runtime } from "foldkit";

import { createPlayer } from "./audio/player";
import { registerAudio } from "./audio/service";
import { systemClock } from "./game/db/clock";
import { createGameStore } from "./game/db/store";
import { createHandlers } from "./game/handlers";
import { init, Model, subscriptions, update, view } from "./main";
import { Message } from "./message";
import { createManagedResources } from "./shell/connection";
import { gameDb, registerGameDb } from "./shell/db";
import { crashView } from "./views/crash";

// R8: one writer, created once — the store and the handlers exist outside
// every mount and resource scope, so they outlive reconnects and mounts.
// The connection resource binds SDK events onto them and constructs
// nothing; the perf seed borrows them (008 P8.4).
//
// Boot order (P6 review fact): the connection resource — and with it the
// feed's did-finish-transaction listener — registers BEFORE the boot
// world's first batch applies. The subscription opening after the batch
// would replay rows the feed never saw; keep this ordering if entry.ts is
// touched.
const db = createGameStore();
const handlers = createHandlers(db);
const clock = systemClock;
// The borrow seam (R8/P8): the arena mount and the perf seed cannot read
// the service through foldkit's mount context (resources are provided to
// Commands and Subscriptions, not mount streams), so the entry hands them
// the same created-once instance. Nothing else registers.
registerGameDb({ db, handlers, clock });

// The sound: one player for the page's lifetime, borrowed by the arena
// (the game) and by the click listener (the UI). The context starts
// suspended until a gesture — the browser's own rule — so the first press
// unlocks it and the click itself is the first thing the page plays.
//
// The UI click is one delegated listener on the document: every button
// answers, the ones built later included, and the shell's message union
// stays untouched by a sound.
const player = createPlayer();
registerAudio({
	play: (cue, options) => player.play(cue, options),
	unlock: () => player.unlock(),
	setMuted: (muted) => player.setMuted(muted),
});
document.addEventListener("pointerdown", (event) => {
	// Any press unlocks the context (the browser's own rule); a press on a
	// button answers with the click.
	player.unlock();
	const target = event.target;
	if (!(target instanceof Element)) return;
	if (target.closest("button, [role='button'], a") === null) return;
	player.play("ui.click");
});

// The perf probe (P8.4): the seed lives in a production-excluded module —
// the import is dynamic and gated on `import.meta.env.DEV`, which Vite
// replaces with `false` in production builds, so the branch dies, the
// chunk is never built or fetched. `?perf=200` gates the seeding itself.
if (import.meta.env.DEV) {
	void import("./game/testing/perfSeed").then((seed) =>
		seed.ArenaSeed.maybeSeed(),
	);
}

const application = Runtime.makeApplication({
	Model,
	init,
	update,
	view,
	subscriptions,
	managedResources: createManagedResources(handlers),
	resources: gameDb({ db, handlers, clock }),
	container: document.getElementById("root"),
	crash: {
		view: crashView,
		report: ({ error }) => {
			console.error("[htd] the shell crashed", error);
		},
	},
	devTools: {
		Message,
	},
});

Runtime.run(application);
