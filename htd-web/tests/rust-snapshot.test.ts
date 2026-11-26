import { describe, expect, it } from "vitest";
import { KNOWN_CODES } from "../src/net/refusals";
import { MAX_NODES, MAX_PROGRAM_BYTES } from "../src/next/editor/types";
import snapshot from "../src/rust_snapshot.json";
import { RUST } from "../src/tokens";

// W6: the hand-copied mirrors are dead — every constant the client compiles
// against the module is pinned to the Rust-emitted snapshot file. Drift is
// a red test on either side.

type Snap = typeof snapshot;
const snap = snapshot as Snap;

describe("rust snapshot pins", () => {
	it("pins the program caps to the Rust source", () => {
		expect(MAX_NODES).toBe(snap.maxNodes);
		expect(MAX_PROGRAM_BYTES).toBe(snap.maxProgramBytes);
	});

	it("pins the refusal vocabulary to the Rust source", () => {
		for (const code of snap.refusalCodes) {
			expect(code in KNOWN_CODES, `${code} missing from KNOWN_CODES`).toBe(
				true,
			);
		}
		// The client table names nothing the module cannot emit.
		expect(Object.keys(KNOWN_CODES).sort()).toEqual(
			[...snap.refusalCodes].sort(),
		);
	});

	it("pins the runtime tuning mirror (tokens.RUST) to the snapshot", () => {
		expect(RUST.waveScale).toBe(snap.waveScale);
		expect(RUST.baseEnemyHp).toBe(snap.baseEnemyHp);
		expect(RUST.integrityMax).toBe(snap.integrityMax);
		expect(RUST.waveDurationTicks).toBe(snap.waveDurationTicks);
		expect(RUST.tickMs).toBe(snap.tickMs);
	});
});
