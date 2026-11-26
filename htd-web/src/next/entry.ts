import "virtual:uno.css";

import { Runtime } from "foldkit";

import { init, Message, Model, update, view } from "./main";

const application = Runtime.makeApplication({
	Model,
	init,
	update,
	view,
	container: document.getElementById("root"),
	crash: {
		report: ({ error }) => {
			console.error("[next] application crashed", error);
		},
	},
	devTools: {
		Message,
	},
});

Runtime.run(application);
