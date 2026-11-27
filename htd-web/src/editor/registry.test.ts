import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import enemies from "../../../data/game/enemies.json";
import nodes from "../../../data/game/nodes.json";
import weapons from "../../../data/game/weapons.json";
import {
	IF_VALUE,
	isDecide,
	literalDefault,
	MOVE,
	NODE_TYPES,
	nodeType,
	pinsFor,
	START,
	TARGET,
	WEAPON_DESCRIPTORS,
} from "./registry";

// 018 D7: data/game is the authority. The authored catalog (nodes.json —
// 38 defs: the 34 language nodes plus the four weapon descriptors) carries
// the design shape the module's runtime registry derives itself from, and
// weapons.json carries the weapon records the descriptor nodes output.
// This suite pins the editor registry against that catalog: the key set
// (now the FULL catalog — 018 P4.4 landed value.if and value.target_tag),
// ticks, groups, fields, pins, and the enum vocabularies. 018 P4.1: value
// nodes price NO ticks — the old "value reads 1 tick" fallback is gone and
// this suite pins the new rule. A drift surfaces as a red test the moment
// the data changes. The module's remaining client mirror is
// rust_snapshot.json — code constants only since 018 D7.

/** The catalog's node entry — the shape data/schema pins (_defs.schema.json
 *  $defs/nodeDef is the formal contract). */
interface CatalogNode {
	key: string;
	group: "flow" | "value";
	ticks: number | null;
	pins: {
		name: string;
		kind: "exec" | "number" | "bool" | "weapon" | "any";
		dir: "in" | "out";
		literal: boolean;
	}[];
	fields: {
		key: string;
		/** The catalog camelCases the list kind ("strList"); the editor's
		 *  FieldDef spells it "strlist". */
		kind: "number" | "bool" | "enum" | "str" | "strList";
		options: string[];
	}[];
}

interface Weapon {
	id: string;
	family: string;
}

const catalog = nodes as unknown as CatalogNode[];
const catalogByKey = new Map(catalog.map((n) => [n.key, n]));
const weapons_ = weapons as unknown as Weapon[];

describe("registry mirror", () => {
	it("covers exactly the catalog key set", () => {
		const catalogKeys = catalog.map((n) => n.key).sort();
		const edKeys = NODE_TYPES.map((t) => t.key).sort();
		for (const k of edKeys) {
			expect(catalogKeys, `${k} missing from data/game/nodes.json`).toContain(
				k,
			);
		}
		const extra = catalogKeys.filter((k) => !edKeys.includes(k));
		expect(extra).toEqual([]);
	});

	it("pins every node tick cost against the catalog — values free", () => {
		// 018 P4.1: the R12 fallback (value reads price 1 tick) is gone.
		// The editor carries the data's cost verbatim: flow nodes price
		// ticks, value nodes price none (`ticks` absent ↔ catalog null).
		for (const n of catalog) {
			const def = NODE_TYPES.find((t) => t.key === n.key)!;
			expect(def.ticks ?? null, n.key).toEqual(n.ticks);
		}
		for (const n of catalog.filter((x) => x.group === "value")) {
			expect(n.ticks, `${n.key} prices no ticks`).toBeNull();
			const def = NODE_TYPES.find((t) => t.key === n.key)!;
			expect(def.ticks, `${n.key} carries no tick cost`).toBeUndefined();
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

	it("keeps the policy modes and the weapon descriptors in sync with the data", () => {
		// 016 D3/D5: fire and lead take a weapon PIN; the projectile enum
		// field retired. The descriptor defs are one per family, and every
		// family resolves to a weapons.json record.
		const fire = catalogByKey.get("flow.fire")!;
		const lead = catalogByKey.get("value.lead")!;
		for (const [key, def] of [
			["flow.fire", nodeType("flow.fire")],
			["value.lead", nodeType("value.lead")],
		] as const) {
			const data = key === "flow.fire" ? fire : lead;
			const pin = def.pins.find((p) => p.name === "weapon")!;
			expect(pin, `${key} inputs a weapon`).toMatchObject({
				kind: "weapon",
				dir: "in",
			});
			expect(
				data.fields.find((f) => f.key === "projectile"),
				`${key} carries no projectile field`,
			).toBeUndefined();
			expect(def.fields ?? []).toEqual(data.fields);
		}
		for (const key of WEAPON_DESCRIPTORS) {
			const def = nodeType(key);
			expect(def.pins[0]).toMatchObject({ kind: "weapon", dir: "out" });
			const family = key.slice("weapon.".length);
			const weapon = weapons_.find((w) => w.family === family);
			expect(weapon, `${key} resolves to a weapon record`).toBeDefined();
		}
		// flow.target is the policy node: the editor mirrors the data's modes.
		const target = catalogByKey.get("flow.target")!;
		expect(nodeType(TARGET).fields![0]!.options).toEqual(
			target.fields[0]!.options,
		);
	});

	it("groups nodes flow/value", () => {
		expect(nodeType(START).group).toBe("flow");
		expect(nodeType(MOVE).group).toBe("flow");
		expect(nodeType("value.add").group).toBe("value");
		expect(nodeType("weapon.beam").group).toBe("value");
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
		expect(def.ticks).toBeUndefined();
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
		) as Record<string, unknown>;
		expect(raw.generatedFrom).toBe("htd-spacetime");
		// 018 D7: the snapshot keeps code constants only — the catalog keys
		// (nodes, projectiles, targetModes) are gone; the editor reads them
		// from data/game.
		expect(raw).not.toHaveProperty("nodes");
		expect(raw).not.toHaveProperty("projectiles");
		expect(raw).not.toHaveProperty("targetModes");
		expect(raw.maxNodes).toBeGreaterThan(0);
		expect((raw.refusalCodes as string[]).length).toBeGreaterThanOrEqual(21);
	});
});

// ---- the design catalog (data/game/nodes.json) ----

describe("registry vs the design catalog", () => {
	it("the catalog is the 38-node design catalog", () => {
		expect(catalog).toHaveLength(38);
	});

	it("the editor's node keys cover the catalog", () => {
		for (const t of NODE_TYPES) {
			expect(
				catalogByKey.has(t.key),
				`${t.key} missing from data/game/nodes.json`,
			).toBe(true);
		}
	});

	it("shared keys match the catalog group for group", () => {
		for (const [key, n] of catalogByKey) {
			const def = NODE_TYPES.find((t) => t.key === key)!;
			expect(def.group, key).toBe(n.group);
		}
	});

	it("shared keys match the catalog ticks verbatim (no value fallback)", () => {
		for (const [key, n] of catalogByKey) {
			const def = NODE_TYPES.find((t) => t.key === key)!;
			expect(def.ticks ?? null, key).toEqual(n.ticks);
		}
	});

	it("shared keys match the catalog fields (key, kind, options)", () => {
		for (const [key, n] of catalogByKey) {
			const def = NODE_TYPES.find((t) => t.key === key)!;
			const edFields = def.fields ?? [];
			expect(
				edFields.map((f) => f.key),
				`${key} field keys`,
			).toEqual(n.fields.map((f) => f.key));
			for (const af of n.fields) {
				const f = edFields.find((x) => x.key === af.key)!;
				const kind = af.kind === "strList" ? "strlist" : af.kind;
				expect(f.kind, `${key}.${af.key} kind`).toBe(kind);
				expect(f.options ?? [], `${key}.${af.key} options`).toEqual(af.options);
			}
		}
	});

	it("shared keys match the catalog pins (order, kind, dir, literal)", () => {
		for (const [key, n] of catalogByKey) {
			const def = NODE_TYPES.find((t) => t.key === key)!;
			// Same pins, same order — the editor renders the palette's pin
			// layout in registry order.
			expect(
				def.pins.map((p) => p.name),
				`${key} pin order`,
			).toEqual(n.pins.map((p) => p.name));
			for (const ap of n.pins) {
				const p = def.pins.find((x) => x.name === ap.name)!;
				expect(p.kind, `${key}.${ap.name} kind`).toBe(ap.kind);
				expect(p.dir, `${key}.${ap.name} dir`).toBe(ap.dir);
				// The editor leaves literal off exec pins; the catalog
				// spells false.
				expect(p.literal ?? false, `${key}.${ap.name} literal`).toBe(
					ap.literal,
				);
			}
		}
	});

	// ---- 016 D7: the typed conditional ----

	it("types value.if through the any pins", () => {
		const def = nodeType(IF_VALUE);
		expect(def.group).toBe("value");
		expect(def.pins.map((p) => p.name)).toEqual([
			"cond",
			"then",
			"else",
			"out",
		]);
		expect(def.pins.find((p) => p.name === "cond")).toMatchObject({
			kind: "bool",
			literal: true,
		});
		for (const name of ["then", "else"]) {
			expect(def.pins.find((p) => p.name === name)).toMatchObject({
				kind: "any",
				dir: "in",
				literal: true,
			});
		}
		expect(def.pins.find((p) => p.name === "out")).toMatchObject({
			kind: "any",
			dir: "out",
		});
	});

	// ---- 016 D6: the tag read ----

	it("carries value.target_tag as a bool over the language's tags", () => {
		const def = nodeType("value.target_tag");
		expect(def.group).toBe("value");
		expect(def.pins[0]).toMatchObject({
			name: "out",
			kind: "bool",
			dir: "out",
		});
		const data = catalogByKey.get("value.target_tag")!;
		expect(def.fields![0]!.options).toEqual(data.fields[0]!.options);
		// The language owns the tag enum; every option is an enemy-catalog
		// subset member (016 D6: the catalog's tags are a subset).
		const enemyTags = new Set<string>(
			(enemies as { tags?: string[] }[]).flatMap((e) => e.tags ?? []),
		);
		for (const option of def.fields![0]!.options ?? []) {
			expect(enemyTags.has(option), `${option} is an enemy tag`).toBe(true);
		}
	});
});
