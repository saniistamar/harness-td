import { fileURLToPath } from "node:url";
import { foldkit } from "@foldkit/vite-plugin";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

// The dev showcases (019 P8.1–P8.3): one config, two pages — the arena
// showcase (a scripted battle over the shared arena lib) and the canvas
// showcase (the read-only editor core, never an arena). The uno scan
// (uno.config.ts) covers the showcases' files and the lib files they
// import; the repo out-of-root files ride the same fs.allow as the
// editor playground.
const here = fileURLToPath(new URL(".", import.meta.url));
const repo = fileURLToPath(new URL("..", import.meta.url));
const outDir = fileURLToPath(new URL("../dist-showcases", import.meta.url));

export default defineConfig({
	root: here,
	plugins: [
		UnoCSS({
			configFile: fileURLToPath(new URL("../uno.config.ts", import.meta.url)),
		}),
		foldkit(),
	],
	server: {
		port: 5175,
		fs: { allow: [repo] },
	},
	build: {
		outDir,
		emptyOutDir: true,
		rollupOptions: {
			input: {
				arena: fileURLToPath(new URL("./arena/index.html", import.meta.url)),
				canvas: fileURLToPath(new URL("./canvas/index.html", import.meta.url)),
			},
		},
	},
});
