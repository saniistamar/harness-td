import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import snapshot from "../../rust_snapshot.json";
import {
	isDecide,
	literalDefault,
	MOVE,
	NODE_TYPES,
	nodeType,
	pinsFor,
	START,
	TARGET,
} from "./registry";

// W6: the Rust catalogue (htd-spacetime/src/language/registry.rs) is the
// authority, and its emitted snapshot (rust_snapshot.json) is the pin —
// this suite reads the FILE, so a module-side drift surfaces as a red test
// the moment rust_snapshot.json is regenerated (or the snapshot goes stale,
// which htd-spacetime's own snapshot test catches first).

type Snap = typeof snapshot;

describe("registry mirror", () => {
	const snap = snapshot as Snap;

	it("covers exactly the Rust catalogue key set from the snapshot", () => {
		const snapKeys = snap.nodes.map((n) => n.key).sort();
		expect(NODE_TYPES.map((t) => t.key).sort()).toEqual(snapKeys);
	});

	it("pins every node tick cost against the snapshot", () => {
		for (const n of snap.nodes) {
			const def = nodeType(n.key);
			expect(def.ticks, n.key).toEqual(n.ticks ?? undefined);
		}
	});

	it("throws on unknown keys", () => {
		expect(() => nodeType("value.pow")).toThrow(/unknown node type/);
	});

	it("marks literal inputs literally and exec pins not", () => {
		const rotate = nodeType("flow.rotate");
		const deg = rotate.pins.find((p) => p.name === "deg")!;
		expect(deg.literal).toBe(true);
		expect(deg.kind).toBe("number");
		const execIn = rotate.pins.find((p) => p.name === "in")!;
		expect(execIn.literal).toBeUndefined();
		expect(execIn.kind).toBe("exec");
	});

	it("keeps enum options in sync with the module vocabulary", () => {
		expect(nodeType("flow.fire").fields![0]!.options).toEqual([
			...snap.projectiles,
		]);
		expect(nodeType(TARGET).fields![0]!.options).toEqual([...snap.targetModes]);
		expect(nodeType("value.lead").fields![0]!.options).toEqual([
			...snap.projectiles,
		]);
	});

	it("groups nodes flow/value", () => {
		expect(nodeType(START).group).toBe("flow");
		expect(nodeType(MOVE).group).toBe("flow");
		expect(nodeType("value.add").group).toBe("value");
	});

	it("defaults literals like the server fallbacks", () => {
		expect(literalDefault("flow.wait", "t")).toBe(1);
		expect(literalDefault("value.random", "max")).toBe(100);
		expect(literalDefault("value.add", "a")).toBe(0);
		expect(literalDefault("flow.if", "cond")).toBe(false);
	});

	// ---- 006 D3: the decide family ----

	it("mirrors the decide nodes' tick cost and pin shapes", () => {
		for (const key of ["decide.noul", "decide.choice", "decide.score"]) {
			const def = nodeType(key);
			expect(def.ticks, key).toBe(40); // DECIDE_TICKS: 2 s of module attention
			expect(def.group, key).toBe("flow");
			expect(def.pins[0], key).toMatchObject({
				name: "in",
				kind: "exec",
				dir: "in",
			});
		}
		const noul = nodeType("decide.noul");
		expect(noul.pins.map((p) => p.name)).toEqual([
			"in",
			"a",
			"b",
			"true",
			"false",
		]);
		const outs = noul.pins.filter((p) => p.dir === "out");
		expect(outs.map((p) => p.name)).toEqual(["true", "false"]);
		expect(noul.fields!.map((f) => f.key)).toEqual(["instructions"]);
		expect(nodeType("decide.score").fields!.map((f) => f.key)).toEqual([
			"instructions",
			"min",
			"max",
		]);
		expect(nodeType("decide.choice").fields!.map((f) => f.key)).toEqual([
			"instructions",
			"options",
		]);
	});

	it("carries the value.decision read", () => {
		const def = nodeType("value.decision");
		expect(def.group).toBe("value");
		expect(def.ticks).toBe(1);
		expect(def.pins).toHaveLength(1);
		expect(def.pins[0]).toMatchObject({
			name: "out",
			kind: "number",
			dir: "out",
		});
	});

	it("marks the whole decide.* family (mirror of registry::is_decide)", () => {
		expect(isDecide("decide.noul")).toBe(true);
		expect(isDecide("decide.choice")).toBe(true);
		expect(isDecide("decide.score")).toBe(true);
		expect(isDecide("value.decision")).toBe(false);
		expect(isDecide("flow.if")).toBe(false);
	});

	it("renders decide.choice exec outs from the node's configured options", () => {
		const def = nodeType("decide.choice");
		const fields = { options: ["press", "hold", "retreat"] };
		const pins = pinsFor(def, fields);
		// One exec out per option, named by the option — compile.rs synthesizes
		// the same outs after the static pins.
		expect(pins.slice(1).map((p) => p.name)).toEqual([
			"press",
			"hold",
			"retreat",
		]);
		for (const p of pins.slice(1))
			expect(p).toMatchObject({ kind: "exec", dir: "out" });
		// No options configured yet: only the static pins.
		expect(pinsFor(def, undefined)).toEqual(def.pins);
		expect(pinsFor(def, { options: "bogus" })).toEqual(def.pins);
		// Non-choice nodes keep their static pins.
		expect(pinsFor(nodeType("flow.if"), { options: ["x"] })).toEqual(
			nodeType("flow.if").pins,
		);
	});

	it("the committed snapshot is present and shaped", () => {
		// Read through node:fs to prove the FILE on disk is what vitest
		// resolved. The read is cwd-anchored: the vitest split moves this
		// suite into the `app` happy-dom project, where import.meta.url is
		// an http URL — unusable for node:fs. Every gate and script runs
		// with cwd = htd-web (the same anchor uno.config's preflight
		// cites), so the relative path is the real file on disk.
		const raw = JSON.parse(
			readFileSync("src/rust_snapshot.json", "utf8"),
		) as Snap;
		expect(raw.generatedFrom).toBe("htd-spacetime");
		expect(raw.nodes.length).toBeGreaterThan(0);
		expect(raw.maxNodes).toBeGreaterThan(0);
		expect(raw.refusalCodes.length).toBeGreaterThanOrEqual(21);
	});
});
