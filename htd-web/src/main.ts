import { bootApp } from "./app";
import { applyTokens } from "./tokens";

applyTokens();
bootApp(document.getElementById("app")!);
