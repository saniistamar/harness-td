import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { ladderOf, placeCost, programDraw } from "../src/energy.js";
import { normalizeOrigin, originKey, resolveOrigin } from "../src/origin.js";
import { KNOWN_CODES, parseRefusals, refusalCode } from "../src/refusals.js";
import { ageText, clockText, stampLine, stampOf } from "../src/stamp.js";

describe("the origin", () => {
	test("normalizes the trailing slash and defaults the door", () => {
		expect(resolveOrigin({}, {})).toEqual({
			url: "http://127.0.0.1:8080/stdb/",
			db: "htd",
		});
		expect(normalizeOrigin("https://x.test/stdb")).toBe("https://x.test/stdb/");
		expect(resolveOrigin({ HTD_URL: "https://s.test/stdb" }, {})).toEqual({
			url: "https://s.test/stdb/",
			db: "htd",
		});
		expect(resolveOrigin({}, { url: "http://a/stdb/", db: "w" })).toEqual({
			url: "http://a/stdb/",
			db: "w",
		});
	});

	test("the credential's url sits under the flag and the env", () => {
		expect(resolveOrigin({}, {}, "http://player.test/stdb/")).toEqual({
			url: "http://player.test/stdb/",
			db: "htd",
		});
		expect(
			resolveOrigin(
				{ HTD_URL: "https://s.test/stdb" },
				{},
				"http://player.test/stdb/",
			),
		).toEqual({ url: "https://s.test/stdb/", db: "htd" });
		expect(
			resolveOrigin({}, { url: "http://a/stdb/" }, "http://player.test/stdb/")
				.url,
		).toBe("http://a/stdb/");
	});

	test("keys one state file per origin", () => {
		const a = originKey({ url: "http://a/stdb/", db: "htd" });
		const b = originKey({ url: "http://b/stdb/", db: "htd" });
		expect(a).toHaveLength(16);
		expect(a).not.toBe(b);
	});
});

describe("the stamp", () => {
	test("counts the clock in run-relative ticks of 50 ms", () => {
		expect(clockText(0, 0)).toBe("00:00");
		expect(clockText(2680, 0)).toBe("02:14");
		expect(clockText(120, 40)).toBe("00:04");
		expect(clockText(72000 * 2, 0)).toBe("2:00:00");
	});

	test("names the age in seconds, minutes, and the tones in priority", () => {
		expect(ageText(400)).toBe("0.4s");
		expect(ageText(3200)).toBe("3s");
		expect(ageText(134_000)).toBe("2m 14s");
		const base = {
			tick: 10,
			runStartTick: 0,
			now: 10_000,
			lastWorldAt: 9_500,
			lastTickChangeAt: 9_500,
			tickAgeMs: 400,
			reconnected: false,
		};
		expect(stampOf(base).tone).toBeNull();
		expect(stampOf({ ...base, tickAgeMs: 2_000 }).tone).toBe("paused");
		expect(stampOf({ ...base, lastWorldAt: 8_000 }).tone).toBe("stale");
		expect(stampOf({ ...base, now: 20_000, lastWorldAt: 1 }).tone).toBe(
			"slept",
		);
		expect(
			stampOf({ ...base, now: 20_000, lastWorldAt: 1, reconnected: true }).tone,
		).toBe("reconnected");
		expect(stampLine(stampOf(base))).toBe("tick 10 · 00:00 · 0.5s ago");
		expect(stampLine(stampOf({ ...base, lastWorldAt: 8_000 }))).toBe(
			"tick 10 · 00:00 · 2s ago · stale",
		);
	});
});

describe("refusals", () => {
	test("parses the sim's joined codes and the node suffix", () => {
		const parsed = parseRefusals(
			"E_CYCLE: value cycle v1 → v2 (node v1); E_ENERGY: program draws 20 over a cap of 18",
		);
		expect(parsed).toHaveLength(2);
		expect(parsed[0]).toEqual({
			code: "E_CYCLE",
			text: "value cycle v1 → v2",
			node: "v1",
			validation: true,
		});
		expect(parsed[1]?.code).toBe("E_ENERGY");
	});

	test("keeps unknown text raw and names the first code", () => {
		expect(parseRefusals("transport closed")).toEqual([
			{ code: "", text: "transport closed", validation: false },
		]);
		expect(refusalCode("E_CORE: cannot place inside the Core keepout")).toBe(
			"E_CORE",
		);
		expect(refusalCode("naked")).toBe("E_REFUSED");
	});

	test("the vocabulary pins the snapshot's 43 codes exactly", () => {
		const snapshot = JSON.parse(
			readFileSync(
				new URL("../../htd-web/src/rust_snapshot.json", import.meta.url),
				"utf8",
			),
		) as { refusalCodes: string[] };
		expect(KNOWN_CODES).toEqual(snapshot.refusalCodes);
		expect(KNOWN_CODES).toHaveLength(43);
	});
});

describe("the energy projection", () => {
	test("measures the boot sweeper and the mixed program", () => {
		expect(programDraw(JSON.stringify({ nodes: [], edges: [] }))).toBe(0);
		const boot = JSON.stringify({
			nodes: [
				{ id: "n1", type: "flow.start" },
				{ id: "n2", type: "flow.rotate" },
				{ id: "n3", type: "flow.fire" },
				{ id: "w1", type: "weapon.bullet" },
			],
			edges: [
				{ from: { node: "w1", pin: "out" }, to: { node: "n3", pin: "weapon" } },
			],
		});
		expect(programDraw(boot)).toBeGreaterThan(0);
		expect(programDraw("not json")).toBe(0);
	});

	test("the ladders price their next tier over the authored chain", () => {
		const energy = ladderOf("energyTier", 0);
		expect(energy?.cost).toBe(40);
		expect(energy?.bound).toBeNull();
		expect(ladderOf("energyTier", 2)?.cost).toBe(160);
		const tower = ladderOf("towerTier", 1);
		expect(tower?.cost).toBe(120);
		expect(tower?.bound).toBe(4);
		expect(ladderOf("notALadder", 0)).toBeNull();
	});

	test("placement prices the exponent", () => {
		expect(placeCost(0)).toBe(10);
		expect(placeCost(1)).toBe(20);
		expect(placeCost(2)).toBe(40);
	});
});
