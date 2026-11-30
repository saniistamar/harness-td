// The codec in both directions (008 P5.6, 008 D5): u64/bigint ids as
// decimal strings, binary identities as hex strings, timestamps as
// millisecond numbers — decoding restores the binding's type, and byte
// equality is the test. What lives here is the round-trips: the spike's
// cell behaviors (a u64-max decimal string, a hex identity, a tagged
// object, an exact timestamp) fold into them. The spike's timing proof
// (the 200-row budget) lives beside the burst suites (handlers.test.ts).

import { Identity, Timestamp } from "spacetimedb";
import { describe, expect, test } from "vitest";
import {
	enemy,
	neutralModifier,
	projectile,
	towerRow,
	waveState,
	worldRow,
} from "../testing/rows";
import {
	cellsOf,
	decodeBeam,
	decodeEnemy,
	decodeProjectile,
	decodeTimestamp,
	decodeTower,
	decodeU64,
	decodeWaveState,
	decodeWorld,
	encodeBeam,
	encodeEnemy,
	encodeIdentity,
	encodeProjectile,
	encodeTimestamp,
	encodeTower,
	encodeU64,
	encodeWaveState,
	encodeWorld,
} from "./codec";

describe("primitives", () => {
	test("a u64 id round-trips through a decimal string, u64-max included", () => {
		for (const id of [0n, 1n, 42n, 18446744073709551615n]) {
			expect(decodeU64(encodeU64(id))).toBe(id);
		}
		expect(encodeU64(18446744073709551615n)).toBe("18446744073709551615");
	});

	test("a binary identity round-trips byte-equal through a hex string", () => {
		const identity = new Identity(0x00017f80abcdfeffn);
		const hex = encodeIdentity(identity);
		expect(hex).toMatch(/^[0-9a-f]+$/);
		const decoded = Identity.fromString(hex);
		expect(decoded.toHexString()).toBe(identity.toHexString());
		expect([...decoded.toUint8Array()]).toEqual([...identity.toUint8Array()]);
	});

	test("a timestamp round-trips exactly through a millisecond number", () => {
		const timestamp = new Timestamp(1764153600000000n);
		const millis = encodeTimestamp(timestamp);
		expect(millis).toBe(1764153600000);
		expect(decodeTimestamp(millis).microsSinceUnixEpoch).toBe(
			timestamp.microsSinceUnixEpoch,
		);
	});
});

describe("rows in both directions", () => {
	test("a world row survives encode and decode unchanged", () => {
		const w = worldRow(1234, {
			wave: 7,
			restarts: 3n,
			kills: 9n,
			oracleDegraded: true,
		});
		expect(decodeWorld(cellsOf({ ...encodeWorld(w) }))).toEqual(w);
	});

	test("a wave state row keeps its tagged modifier object", () => {
		const ws = waveState({
			...neutralModifier,
			event: { tag: "Surge" },
			hpMult: 1.4,
		});
		const round = decodeWaveState(cellsOf({ ...encodeWaveState(ws) }));
		expect(round).toEqual(ws);
		expect(round.modifier.event).toEqual({ tag: "Surge" });
	});

	test("an enemy row takes its id back from the row id", () => {
		const e = enemy(99999, 10, 20, {
			kind: "tank",
			elite: true,
		});
		const rowId = encodeU64(e.id);
		expect(decodeEnemy(rowId, cellsOf({ ...encodeEnemy(e) }))).toEqual(e);
	});

	test("a projectile row round-trips", () => {
		const p = projectile(7, 1.5, 2.5, { kind: "shell", splash: 4 });
		expect(
			decodeProjectile(p.id.toString(), cellsOf({ ...encodeProjectile(p) })),
		).toEqual(p);
	});

	test("a tower row round-trips with all its program fields", () => {
		const m = towerRow(3, 200, 0, {
			programJson: '{"version":2,"nodes":[]}',
			frameKey: "flow.fire",
			frameTicks: 4,
			restarting: true,
		});
		expect(
			decodeTower(m.id.toString(), cellsOf({ ...encodeTower(m) })),
		).toEqual(m);
	});

	test("a beam row round-trips with its id as the row id", () => {
		const beam = {
			id: 11n,
			identity: new Identity(11n),
			tower: 1,
			x1: 0,
			y1: 0,
			x2: 30,
			y2: 40,
			ttl: 5,
		};
		expect(
			decodeBeam(beam.id.toString(), cellsOf({ ...encodeBeam(beam) })),
		).toEqual(beam);
	});
});
