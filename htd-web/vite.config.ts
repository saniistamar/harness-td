import { fileURLToPath } from "node:url";
import { foldkit } from "@foldkit/vite-plugin";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vitest/config";

// The tests and the views read the data home (data/game, data/schema)
// directly (019 D7); the dev server must serve those out-of-root files
// (the showcases config is the precedent).
const repo = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
	plugins: [UnoCSS(), foldkit()],
	// The frontman serves the SPA and proxies spacetime under /stdb; in dev the
	// same shape is kept so the client code never branches on the environment.
	server: {
		fs: { allow: [repo] },
		proxy: {
			"/stdb": {
				target: "http://localhost:8080",
				changeOrigin: false,
				ws: true,
			},
			// The pregame join code: same-origin on the appliance, proxied in dev.
			"/join-code": {
				target: "http://localhost:8080",
				changeOrigin: false,
			},
		},
	},
	test: {
		// Two projects, not one global environment: happy-dom rewrites
		// `import.meta.url`, which breaks the fs/json-reading tests
		// (bindings, refusals, rust snapshot); those pins stay on node.
		projects: [
			{
				test: {
					name: "app",
					environment: "happy-dom",
					setupFiles: ["./src/vitest-setup.ts"],
					include: ["src/**/*.test.ts"],
					server: {
						deps: {
							inline: ["foldkit"],
						},
					},
				},
			},
			{
				test: {
					name: "node",
					environment: "node",
					include: ["tests/**/*.test.ts"],
				},
			},
		],
	},
});
