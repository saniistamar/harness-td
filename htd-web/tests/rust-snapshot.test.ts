import { describe, expect, it } from "vitest";
import { MAX_NODES, MAX_PROGRAM_BYTES } from "../src/editor/types";
import snapshot from "../src/rust_snapshot.json";
import { KNOWN_CODES } from "../src/shell/refusals";
import { RUST } from "../src/tokens";

// W6: the hand-copied mirrors are dead — every constant the client compiles
// against the module is pinned to the Rust-emitted snapshot file. Drift is
// a red test on either side. 018 P6.1: the snapshot carries code constants
// ONLY — the wave reads the run row and the public rows, the enemies read
// data/game; the three frozen scalars are gone and stay gone.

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
		expect(RUST.integrityMax).toBe(snap.integrityMax);
		expect(RUST.tickMs).toBe(snap.tickMs);
	});

	it("carries the code constants only (018 P6.1)", () => {
		// The snapshot is the D7 surface: generatedFrom, the two caps, the
		// integrity max, the tick length, the selection vectors, and the
		// refusal vocabulary. The wave's curve params live in data/game —
		// a frozen scalar here would let a reader predict the wave again.
		expect(Object.keys(snap).sort()).toEqual(
			[
				"generatedFrom",
				"integrityMax",
				"maxNodes",
				"maxProgramBytes",
				"refusalCodes",
				"selectVectors",
				"tickMs",
			].sort(),
		);
		// The retired scalars never return.
		for (const key of ["waveScale", "baseEnemyHp", "waveDurationTicks"]) {
			expect(key in snap, `${key} retired from the snapshot`).toBe(false);
		}
	});
});
