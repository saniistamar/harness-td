import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { readState } from "../src/client.js";
import { Memory, type StatePaths, statePaths } from "../src/memory.js";

const pathsIn = (dir: string): StatePaths => ({
	dir,
	stateFile: join(dir, "s.json"),
	logFile: join(dir, "s.log"),
	tapeFile: join(dir, "s.journal.jsonl"),
	lockFile: join(dir, "s.lock"),
});

describe("the state handshake", () => {
	test("an absent, empty, or malformed state file reads as no daemon", () => {
		const dir = mkdtempSync(join(tmpdir(), "htdctl-"));
		const paths = pathsIn(dir);
		expect(readState(paths)).toBeNull();
		writeFileSync(paths.stateFile, "");
		expect(readState(paths)).toBeNull();
		writeFileSync(paths.stateFile, "{not json");
		expect(readState(paths)).toBeNull();
		writeFileSync(paths.stateFile, JSON.stringify({ port: 1, token: "x" }));
		expect(readState(paths)).toBeNull();
	});

	test("a dead pid reads as no daemon", () => {
		const dir = mkdtempSync(join(tmpdir(), "htdctl-"));
		const paths = pathsIn(dir);
		writeFileSync(
			paths.stateFile,
			JSON.stringify({
				port: 1,
				token: "x",
				pid: 999_999_999,
				origin: "x",
				db: "htd",
			}),
		);
		expect(readState(paths)).toBeNull();
	});
});

describe("the daemon's memory", () => {
	test("the tape keeps the last version of a folded row and sorts by id", () => {
		const dir = mkdtempSync(join(tmpdir(), "htdctl-"));
		const tape = join(dir, "t.journal.jsonl");
		const memory = new Memory(tape);
		memory.noteRow({ id: 2, tick: 40, kind: "leak", text: "1 leaked" });
		memory.noteRow({ id: 1, tick: 40, kind: "leak", text: "folded" });
		memory.noteRow({
			id: 2,
			tick: 40,
			kind: "leak",
			text: "1 leaked · 2 leaked",
		});
		const rows = memory.tapeRows();
		expect(rows.map((r) => r.id)).toEqual([1, 2]);
		expect(rows[1]?.text).toBe("1 leaked · 2 leaked");
	});

	test("a reset boundary clears the epochs and the last read", () => {
		const dir = mkdtempSync(join(tmpdir(), "htdctl-"));
		const memory = new Memory(join(dir, "t.jsonl"));
		memory.noteLoad(10, {
			wave: 1,
			kills: 2,
			leaks: 0,
			integrity: 90,
			resource: 30,
		});
		memory.noteRead({
			wave: 1,
			kills: 2,
			leaks: 0,
			integrity: 90,
			resource: 30,
		});
		memory.resetRun();
		expect(memory.epochs).toHaveLength(0);
		expect(memory.lastRead).toBeNull();
	});
});

describe("the state paths", () => {
	test("one dir per origin under XDG_STATE_HOME", () => {
		const paths = statePaths(
			{ url: "http://a/stdb/", db: "htd" },
			{ XDG_STATE_HOME: "/tmp/state" },
		);
		expect(paths.dir).toBe("/tmp/state/htdctl");
		expect(paths.stateFile.endsWith(".json")).toBe(true);
		expect(paths.tapeFile.endsWith(".journal.jsonl")).toBe(true);
	});
});
