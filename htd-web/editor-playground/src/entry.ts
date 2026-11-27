import "@fontsource/saira/400.css";
import "@fontsource/saira/600.css";
import "@fontsource/saira-condensed/500.css";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/saira-condensed/700.css";
import "@fontsource/spline-sans-mono/400.css";
import "@fontsource/spline-sans-mono/600.css";

import "virtual:uno.css";
import "./playground.css";

import { Runtime } from "foldkit";
import { init, Model, update, view } from "./app";
import { Message } from "./message";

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
