// The arena showcase's boot (019 P8.1): the same created-once shape as the
// product entry — one store, one handlers set, one clock, registered at
// the borrow seam — with no connection and the scripted battle behind it.

import "@fontsource/saira/400.css";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/spline-sans-mono/400.css";
import "@fontsource/spline-sans-mono/600.css";

import { Runtime } from "foldkit";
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
