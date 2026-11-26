import { defineConfig, presetWind3 } from "unocss";

// The pipeline default does not extract plain `.ts` files; foldkit views are
// `.ts`, so the default pattern list is extended with them.
export default defineConfig({
	content: {
		pipeline: {
			include: [
				/\.(vue|svelte|[jt]sx|mdx?|astro|elm|php|phtml|marko|html)($|\?)/,
				/\.[jt]s($|\?)/,
			],
		},
	},
	presets: [presetWind3()],
});
