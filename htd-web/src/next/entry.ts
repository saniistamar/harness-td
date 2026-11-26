import "virtual:uno.css";

import { Runtime } from "foldkit";

import { systemClock } from "./game/db/clock";
import { createGameStore } from "./game/db/store";
import { createHandlers } from "./game/handlers";
import { init, Model, subscriptions, update, view } from "./main";
import { Message } from "./message";
import { createManagedResources } from "./shell/connection";
import { gameDb } from "./shell/db";
import { crashView } from "./views/crash";

// R8: one writer, created once — the store and the handlers exist outside
// every mount and resource scope, so they outlive reconnects and mounts.
// The connection resource binds SDK events onto them and constructs
// nothing; the perf seed borrows them (008 P8.4, later).
const db = createGameStore();
const handlers = createHandlers(db);

const application = Runtime.makeApplication({
	Model,
	init,
	update,
	view,
	subscriptions,
	managedResources: createManagedResources(handlers),
	resources: gameDb({ db, handlers, clock: systemClock }),
	container: document.getElementById("root"),
	crash: {
		view: crashView,
		report: ({ error }) => {
			console.error("[next] the shell crashed", error);
		},
	},
	devTools: {
		Message,
	},
});

Runtime.run(application);
