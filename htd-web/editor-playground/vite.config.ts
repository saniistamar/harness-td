import { fileURLToPath } from "node:url";
import { foldkit } from "@foldkit/vite-plugin";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = fileURLToPath(new URL("..", import.meta.url));
const outDir = fileURLToPath(new URL("../dist-editor", import.meta.url));

export default defineConfig({
	root: here,
	plugins: [
		UnoCSS({
			configFile: fileURLToPath(new URL("../uno.config.ts", import.meta.url)),
		}),
		foldkit(),
	],
	server: {
		port: 5174,
		fs: { allow: [repo] },
	},
	build: {
		outDir,
		emptyOutDir: true,
	},
});
