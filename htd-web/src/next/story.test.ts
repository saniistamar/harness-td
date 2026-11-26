import { given, message, model, story } from "foldkit/story";
import { describe, expect, test } from "vitest";

import { Message, type Model, update } from "./main";

const initialModel: Model = { count: 0 };

describe("update", () => {
	test("ClickedIncrement adds one to the count", () => {
		story(
			update,
			given(initialModel),
			message(Message.ClickedIncrement()),
			model((next) => {
				expect(next.count).toBe(1);
			}),
		);
	});

	test("ClickedDecrement subtracts one from the count", () => {
		story(
			update,
			given({ count: 5 }),
			message(Message.ClickedDecrement()),
			model((next) => {
				expect(next.count).toBe(4);
			}),
		);
	});

	test("ClickedReset returns the count to zero", () => {
		story(
			update,
			given({ count: 42 }),
			message(Message.ClickedReset()),
			model((next) => {
				expect(next.count).toBe(0);
			}),
		);
	});
});
