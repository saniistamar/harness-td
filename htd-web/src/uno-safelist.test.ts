// The safelist guard: every class the views compose at run time must join
// the generated stylesheet. The config's `safelist` is the source; this
// test generates with it and checks the read-only screen vocabulary.

import { createGenerator } from "unocss";
import { describe, expect, test } from "vitest";
import config from "../uno.config";

const REQUIRED = [
	"module-mark",
	"mark-live",
	"mark-staged",
	"mark-idle",
	"roster-state-label",
	"counter-bar",
	"counter-fill",
	"records-head",
	"screen",
	"screen-strip",
	"screen-nav-button",
	"nav-active",
	"inspector-screen",
	"inspector-body",
	"inspector-modules",
	"inspector-module",
	"inspector-module-selected",
	"canvas-host",
	"canvas-empty",
	"energy-panel",
	"ledger",
	"ledger-grid",
	"live-branch",
	"inspector-journal",
	"journal-summary",
	"journal-rows-full",
	"rail",
	"rail-vitals",
	"rail-modules",
	"rail-module-chip",
	"module-peek",
	"rail-ticker-section",
	"rail-score",
	"ticker-rows",
	"ticker-beat",
	"strip-status-hot",
	"journal-screen-body",
	"tree-summary",
	"tree-summary-row",
	"tree-svg",
	"tree-svg-node",
	"tree-detail",
	"tree-detail-title",
	"board-wave-meta",
] as const;

describe("the runtime class safelist", () => {
	test("the read-only screen vocabulary reaches the stylesheet", async () => {
		const generator = await createGenerator(config);
		const { css } = await generator.generate("", { preflights: false });
		for (const cls of REQUIRED) {
			expect(css, cls).toContain(cls);
		}
	});
});
