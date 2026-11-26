import { foldkit } from "@foldkit/vite-plugin";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [UnoCSS(), foldkit()],
	// The frontman serves the SPA and proxies spacetime under /stdb; in dev the
	// same shape is kept so the client code never branches on the environment.
	server: {
		proxy: {
			"/stdb": {
				target: "http://localhost:8080",
				changeOrigin: false,
				ws: true,
			},
		},
	},
	test: {
		// Two projects, not one global environment: happy-dom rewrites
		// `import.meta.url`, which breaks the old suite's file-reading tests
		// (programs, registry), and the old `tests/` must stay untouched (D18).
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
