import "@fontsource/saira/400.css";
import "@fontsource/saira/600.css";
import "@fontsource/saira-condensed/500.css";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/saira-condensed/700.css";
import "@fontsource/spline-sans-mono/400.css";
import "@fontsource/spline-sans-mono/600.css";
import { bootApp } from "./app";
import { applyTokens } from "./tokens";

applyTokens();
bootApp(document.getElementById("app")!);
