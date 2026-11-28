// The crash view renders in the board's plate language, with reload as the
// remedy. The screen scene suite owns the read-only faces.

import { Option } from "effect";
import { inertHtml } from "foldkit/html";
import { expect, given, role, scene, text } from "foldkit/scene";
import { describe, test } from "vitest";
import { init } from "./main";
import { crashView } from "./views/crash";

describe("the crash view", () => {
	test("renders the dark plate, the error, and reload", () => {
		const model = init().model;
		scene(
			{
				update: () => ({ model }),
				view: () =>
					crashView(
						{
							error: new Error("the arena fiber died mid-frame"),
							model,
							message: Option.none(),
						},
						inertHtml,
					),
			},
			given(model),
			expect(text("the board went dark")).toExist(),
			expect(text("the arena fiber died mid-frame")).toExist(),
			expect(role("button", { name: "Reload" })).toExist(),
		);
	});
});
