// The canvas showcase's boot (019 P8.2): fonts, the uno pass (the editor
// grammar's classes are shortcuts over the shared config), the gallery —
// no connection, no store, no arena mount anywhere.

import "@fontsource/saira/400.css";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/spline-sans-mono/400.css";

import "virtual:uno.css";

import { Runtime } from "foldkit";
import { init, Model, update, view } from "./app";
import { Message } from "./message";
import "../showcase.css";

Runtime.run(
	Runtime.makeApplication({
		Model,
		init,
		update,
		view,
		container: document.getElementById("root"),
		devTools: { Message },
	}),
);
