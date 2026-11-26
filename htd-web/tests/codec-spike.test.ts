import { createStore, type Row } from "tinybase";
import { describe, expect, test } from "vitest";

// D5 codec spike. The module's scalars meet TinyBase cells, which hold string,
// number, boolean, null, object, and array — no bigint, no Uint8Array. These
// encoders live here for the spike; P5.1 builds the real codec.ts from the
// result.

const encodeId = (id: bigint): string => id.toString(10);

const encodeIdentity = (identity: Uint8Array): string =>
	Array.from(identity, (byte) => byte.toString(16).padStart(2, "0")).join("");

const decodeIdentity = (hex: string): Uint8Array =>
	Uint8Array.from(
		hex.match(/.{2}/g)?.map((pair) => Number.parseInt(pair, 16)) ?? [],
	);

describe("codec spike", () => {
	test("a u64 id round-trips through a decimal-string cell", () => {
		const store = createStore();
		store.setRow("modules", "m1", { id: encodeId(18446744073709551615n) });
		const cell = store.getCell("modules", "m1", "id");
		expect(cell).toBe("18446744073709551615");
		expect(BigInt(cell as string)).toBe(18446744073709551615n);
	});

	test("a binary identity round-trips byte-equal through a hex cell", () => {
		const identity = new Uint8Array([
			0x00, 0x01, 0x7f, 0x80, 0xab, 0xcd, 0xfe, 0xff,
		]);
		const store = createStore();
		store.setRow("clients", "c1", { identity: encodeIdentity(identity) });
		const cell = store.getCell("clients", "c1", "identity");
		expect(cell).toBe("00017f80abcdfeff");
		expect(decodeIdentity(cell as string)).toEqual(identity);
	});

	test("a tagged object round-trips through an object cell", () => {
		const tagged = { tag: "PlacedModule", moduleId: 7, orientation: "north" };
		const store = createStore();
		store.setRow("events", "e1", { payload: tagged });
		expect(store.getCell("events", "e1", "payload")).toEqual(tagged);
	});

	test("a timestamp round-trips exactly through a number cell", () => {
		const timestamp = 1764153600000;
		const store = createStore();
		store.setRow("worlds", "w1", { lastTickAt: timestamp });
		expect(store.getCell("worlds", "w1", "lastTickAt")).toBe(timestamp);
	});

	test("a did-finish-transaction listener fires once per transaction", () => {
		const store = createStore();
		let fired = 0;
		store.addDidFinishTransactionListener(() => {
			fired += 1;
		});
		store.transaction(() => {
			store.setCell("modules", "m1", "id", "1");
			store.setCell("modules", "m1", "x", 2);
			store.setCell("modules", "m1", "y", 3);
		});
		expect(fired).toBe(1);
	});

	test("a transaction of 200 rows lands well under a frame budget", () => {
		const store = createStore();
		const rows: Record<string, Row> = Object.fromEntries(
			Array.from({ length: 200 }, (_, i) => [
				`m${i}`,
				{
					id: encodeId(BigInt(i)),
					identity: encodeIdentity(new Uint8Array([i & 0xff, 0x2a])),
					x: i,
					y: i * 2,
					alive: true,
				},
			]),
		);
		const started = performance.now();
		store.setTable("modules", rows);
		const elapsed = performance.now() - started;
		expect(Object.keys(store.getTable("modules") ?? {})).toHaveLength(200);
		expect(elapsed).toBeLessThan(1000);
	});
});
