// The safelist guard: every class the views compose at run time must join
// the generated stylesheet. The config's `safelist` is the source; this
// test generates with it and checks the watch's runtime vocabulary.

import { createGenerator } from "unocss";
import { describe, expect, test } from "vitest";
import config from "../uno.config";

const REQUIRED = [
	// flap sizes (views/flap.ts composes `flap-${size}`)
	"flap-xl",
	"flap-md",
	"flap-sm",
	"flap-xs",
	"flap-banner",
	"flap-banner-compact",
	// The feed rail's three classes compose from the row kind (027 D11).
	"feed-comment",
	"feed-action",
	"feed-event",
	// The towers' program mark composes from the row state.
	"tower-mark",
	"mark-live",
	"mark-staged",
	"mark-idle",
	// The read-only screens' shell.
	"screen",
	// The stage's show states.
	"banner-show",
	"veil-show",
	// The canvas render's runtime compositions.
	"node-header-flow",
	"node-header-value",
	"wire-exec",
	"wire-number",
	"wire-weapon",
	"wire-any",
] as const;

describe("the runtime class safelist", () => {
	test("the watch's runtime vocabulary reaches the stylesheet", async () => {
		const generator = await createGenerator(config);
		const { css } = await generator.generate("", { preflights: false });
		for (const cls of REQUIRED) {
			expect(css, cls).toContain(cls);
		}
	});
});
