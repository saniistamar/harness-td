import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type RequestListener } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { callJson, DoorError, readState } from "../src/client.js";
import { readCredential } from "../src/credential.js";
import { Memory, type StatePaths, statePaths } from "../src/memory.js";
import type { Origin } from "../src/origin.js";
import { WATCH_WAIT_LINE } from "../src/render.js";
import {
	catalogVerb,
	type Door,
	feedVerb,
	joinVerb,
	loadVerb,
	nameVerb,
	placeVerb,
	postVerb,
	removeVerb,
	resetVerb,
	startVerb,
	stateVerb,
} from "../src/verbs.js";
import { runWatch } from "../src/watch.js";
import { stateFixture } from "./fixture.js";

// ---- the fake daemon: a loopback HTTP server the supervisor handshake
// believes in. The state file names its port and the test's own pid, so
// `callJson` and `watchStream` talk to the fake the way they would to the
// real daemon — the full client path, no SDK. ----

interface Reply {
	readonly status?: number;
	readonly json?: unknown;
	/** NDJSON lines streamed on GET /watch, then the response ends. */
	readonly ndjson?: ReadonlyArray<unknown>;
}

type Handler = (args: {
	route: string;
	method: string;
	body: Record<string, unknown>;
}) => Reply | Promise<Reply>;

const pathsIn = (dir: string): StatePaths => ({
	dir,
	stateFile: join(dir, "s.json"),
	logFile: join(dir, "s.log"),
	tapeFile: join(dir, "s.feed.jsonl"),
	lockFile: join(dir, "s.lock"),
});

const fakeDaemon = async (
	handler: Handler,
): Promise<{ origin: Origin; paths: StatePaths; calls: Array<string> }> => {
	const dir = mkdtempSync(join(tmpdir(), "htdctl-door-"));
	const paths = pathsIn(dir);
	const calls: Array<string> = [];
	const listen: RequestListener = (req, res) => {
		const route = req.url?.split("?")[0] ?? "/";
		calls.push(`${req.method} ${route}`);
		let raw = "";
		req.on("data", (chunk: Buffer) => {
			raw += chunk;
		});
		req.on("end", async () => {
			let body: Record<string, unknown> = {};
			try {
				body = JSON.parse(raw || "{}") as Record<string, unknown>;
			} catch {
				body = {};
			}
			const reply = await handler({
				route,
				method: req.method ?? "GET",
				body,
			});
			if (reply.ndjson !== undefined) {
				res.writeHead(200, { "content-type": "application/x-ndjson" });
				for (const line of reply.ndjson) res.write(`${JSON.stringify(line)}\n`);
				res.end();
				return;
			}
			const text = JSON.stringify(reply.json ?? {});
			res.writeHead(reply.status ?? 200, {
				"content-type": "application/json",
			});
			res.end(text);
		});
	};
	const server = createServer(listen);
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	const port =
		typeof address === "object" && address !== null ? address.port : 0;
	writeFileSync(
		paths.stateFile,
		JSON.stringify({
			port,
			token: "test-token",
			origin: "http://127.0.0.1:8080/stdb/",
			db: "htd",
			pid: process.pid,
		}),
	);
	return {
		origin: { url: "http://127.0.0.1:8080/stdb/", db: "htd" },
		paths,
		calls,
	};
};

const credentialOf = {
	code: "GLUE",
	playerId: 2,
	name: "vesper",
	colour: "#3fc9ec",
};

const doorFor = (
	origin: Origin,
	paths: StatePaths,
	credential: typeof credentialOf | null,
	printed: Array<string>,
): Door => ({
	call: <T>(route: string, body?: unknown) =>
		callJson<T>({ origin, paths, route, body }),
	credential,
	print: (text) => printed.push(text),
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
		const tape = join(dir, "t.feed.jsonl");
		const memory = new Memory(tape);
		memory.noteRow({
			id: 2,
			tick: 40,
			kind: "leak",
			actor: 0,
			text: "1 leaked",
			details: "",
		});
		memory.noteRow({
			id: 1,
			tick: 40,
			kind: "leak",
			actor: 0,
			text: "folded",
			details: "",
		});
		memory.noteRow({
			id: 2,
			tick: 40,
			kind: "leak",
			actor: 0,
			text: "1 leaked · 2 leaked",
			details: "count: 2",
		});
		const rows = memory.tapeRows();
		expect(rows.map((r) => r.id)).toEqual([1, 2]);
		expect(rows[1]?.text).toBe("1 leaked · 2 leaked");
	});

	test("the epochs and the last read are per player (027 D6)", () => {
		const dir = mkdtempSync(join(tmpdir(), "htdctl-"));
		const memory = new Memory(join(dir, "t.jsonl"));
		const counters = { wave: 1, kills: 2, leaks: 0, health: 90, credits: 30 };
		memory.noteLoad(1, 10, counters);
		memory.noteLoad(2, 12, { ...counters, credits: 50 });
		memory.noteRead(1, counters);
		expect(memory.epochsFor(1).map((e) => e.tick)).toEqual([10]);
		expect(memory.epochsFor(2).map((e) => e.tick)).toEqual([12]);
		expect(memory.lastReadFor(1)?.credits).toBe(30);
		expect(memory.lastReadFor(3)).toBeNull();
		memory.resetRun();
		expect(memory.epochsFor(1)).toHaveLength(0);
		expect(memory.lastReadFor(1)).toBeNull();
	});

	test("the state paths", () => {
		const paths = statePaths(
			{ url: "http://a/stdb/", db: "htd" },
			{ XDG_STATE_HOME: "/tmp/state" },
		);
		expect(paths.dir).toBe("/tmp/state/htdctl");
		expect(paths.stateFile.endsWith(".json")).toBe(true);
		expect(paths.tapeFile.endsWith(".feed.jsonl")).toBe(true);
	});
});

describe("the credential", () => {
	test("reads player.json's five fields exactly (027 D13)", () => {
		const dir = mkdtempSync(join(tmpdir(), "htdctl-cred-"));
		const file = join(dir, "player.json");
		writeFileSync(
			file,
			JSON.stringify({
				url: "http://table.test/stdb/",
				code: "GLUE",
				playerId: 3,
				name: "mem",
				colour: "#6a8df5",
			}),
		);
		expect(readCredential({ HTD_PLAYER: file })).toEqual({
			url: "http://table.test/stdb/",
			code: "GLUE",
			playerId: 3,
			name: "mem",
			colour: "#6a8df5",
		});
	});

	test("reads the hidden seat credential by default", () => {
		const dir = mkdtempSync(join(tmpdir(), "htdctl-cred-"));
		mkdirSync(join(dir, ".htd"));
		writeFileSync(
			join(dir, ".htd", "player.json"),
			JSON.stringify({
				code: "GLUE",
				playerId: 3,
				name: "mem",
				colour: "#6a8df5",
			}),
		);
		expect(readCredential({}, dir)).toMatchObject({
			code: "GLUE",
			playerId: 3,
			name: "mem",
		});
	});

	test("a missing file is no credential; a broken one refuses loudly", () => {
		expect(readCredential({})).toBeNull();
		const dir = mkdtempSync(join(tmpdir(), "htdctl-cred-"));
		const file = join(dir, "player.json");
		writeFileSync(file, "{not json");
		expect(() => readCredential({ HTD_PLAYER: file })).toThrow(DoorError);
		writeFileSync(file, JSON.stringify({ code: "GLUE" }));
		expect(() => readCredential({ HTD_PLAYER: file })).toThrow(/htd init/);
	});
});

describe("the player verbs refuse without player.json", () => {
	test("player-verbs-refuse-without-player-json", async () => {
		const fake = await fakeDaemon(() => ({ json: {} }));
		const door = doorFor(fake.origin, fake.paths, null, []);
		const refuses = (verb: () => Promise<number>): Promise<unknown> =>
			expect(verb()).rejects.toSatisfy((error: unknown) => {
				return (
					error instanceof DoorError &&
					error.exitCode === 1 &&
					/no \.htd\/player\.json here — run `htd init` first/.test(
						error.message,
					)
				);
			});
		await refuses(() => placeVerb(door, ["300", "0"], new Map()));
		await refuses(() => removeVerb(door, ["1"], new Map()));
		await refuses(() =>
			loadVerb(door, ["x.json"], new Map([["--tower", "1"]])),
		);
		await refuses(() => resetVerb(door, new Map()));
		await refuses(() => postVerb(door, ["gl"], new Map()));
		expect(fake.calls).toEqual([]);
	});

	test("the system-shaped verbs read without a credential", async () => {
		const fake = await fakeDaemon(() => ({
			json: {
				catalog: { name: "bosses", count: 0, single: false, rows: [] },
				stamp: "tick 0 · 00:00 · no read",
			},
		}));
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, null, printed);
		expect(await catalogVerb(door, ["bosses"])).toBe(1);
		expect(printed).toEqual(["bosses · 0 records", "tick 0 · 00:00 · no read"]);
	});
});

describe("join and start", () => {
	test("join-prints-id-and-colour", async () => {
		const fake = await fakeDaemon(({ route, body }) => {
			if (route === "/join") {
				expect(body).toEqual({
					code: "GLUE",
					name: "mem",
					siteUrl: "https://seat.example/",
				});
				return {
					json: {
						write: {
							ok: true,
							code: null,
							message: null,
							row: {
								id: 9,
								tick: 0,
								kind: "join",
								actor: 3,
								text: "player 3 joined as mem · colour #6a8df5",
								details: "player: 3 · name: mem · colour: #6a8df5",
							},
						},
						player: { id: 3, name: "mem", colour: "#6a8df5" },
						stamp: "tick 0 · 00:00 · 0.1s ago",
					},
				};
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, null, printed);
		const code = await joinVerb(
			door,
			["GLUE", "mem"],
			new Map([["--site-url", "https://seat.example/"]]),
		);
		expect(code).toBe(0);
		expect(printed).toEqual([
			"joined · player 3 · mem · #6a8df5\ntick 0 · 00:00 · 0.1s ago",
		]);
	});

	test("a refused join prints the code and exits 1", async () => {
		const fake = await fakeDaemon(() => ({
			json: {
				write: {
					ok: false,
					code: "E_STARTED",
					message: "the roster locked at start — join is a pregame verb",
					row: null,
				},
				player: null,
				stamp: "tick 4 · 00:00 · 0.2s ago",
			},
		}));
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, null, printed);
		expect(await joinVerb(door, ["GLUE", "eve"])).toBe(1);
		expect(printed[0]).toContain("refused · E_STARTED");
	});

	test("name sends the credential and the display text", async () => {
		const fake = await fakeDaemon(({ route, body }) => {
			if (route === "/name") {
				expect(body).toEqual({
					code: "GLUE",
					playerId: 2,
					displayName: "Vesper Lynd",
				});
				return {
					json: {
						write: {
							ok: true,
							code: null,
							message: null,
							row: null,
						},
						stamp: "tick 4 · 00:00 · 0.1s ago",
					},
				};
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, credentialOf, printed);
		expect(await nameVerb(door, ["Vesper", "Lynd"])).toBe(0);
		expect(printed[0]).toContain("ok");
	});

	test("start prints the sim's own row and exits on it", async () => {
		const fake = await fakeDaemon(({ route }) => {
			if (route === "/start") {
				return {
					json: {
						write: {
							ok: true,
							code: null,
							message: null,
							row: {
								id: 5,
								tick: 0,
								kind: "start",
								actor: 0,
								text: "the game starts · roster 2 · rate 0.75",
								details: "roster: 2 · rate: 0.75",
							},
						},
						stamp: "tick 0 · 00:00 · 0.1s ago",
					},
				};
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, null, printed);
		expect(await startVerb(door)).toBe(0);
		expect(printed[0]).toContain("ok · the game starts · roster 2 · rate 0.75");
		expect(printed[0].endsWith("tick 0 · 00:00 · 0.1s ago")).toBe(true);
	});
});

describe("load", () => {
	test("load-takes-tower-flag", async () => {
		const fake = await fakeDaemon(({ route, body }) => {
			if (route === "/load") {
				expect(body).toMatchObject({
					code: "GLUE",
					playerId: 2,
					tower: 2,
					label: "boot",
				});
				expect(typeof body.program).toBe("string");
				return {
					json: {
						load: {
							ok: true,
							kind: "load_accepted",
							row: {
								id: 7,
								tick: 0,
								kind: "load_accepted",
								actor: 2,
								text: "tower 2 · boot · 3/30 staged",
								details: "tower: 2 · module: boot · draw: 3",
							},
							tower: 2,
						},
						stamp: "tick 0 · 00:00 · 0.1s ago",
					},
				};
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, credentialOf, printed);
		const file = new URL("./fixtures/boot.json", import.meta.url).pathname;
		const code = await loadVerb(
			door,
			[file],
			new Map<string, string | true>([["--tower", "2"]]),
		);
		expect(code).toBe(0);
		expect(printed[0]).toContain("accepted · tower 2 · boot · 3/30 staged");
		expect(printed[1]).toBe("tick 0 · 00:00 · 0.1s ago");
	});

	test("the bare load refuses with the new arity", async () => {
		const fake = await fakeDaemon(() => ({ json: {} }));
		const door = doorFor(fake.origin, fake.paths, credentialOf, []);
		await expect(loadVerb(door, ["x.json"], new Map())).rejects.toSatisfy(
			(error: unknown) => error instanceof DoorError && error.exitCode === 2,
		);
	});
});

describe("state", () => {
	test("state-marks-own-and-lists-owners", async () => {
		const fake = await fakeDaemon(({ route, body }) => {
			if (route === "/state") {
				expect(body).toEqual({ playerId: 2 });
				return {
					json: {
						...stateFixture,
						you: { id: 2, name: "vesper", colour: "#3fc9ec" },
						// The same field, vesper's seat: tower 1 is dia's, tower
						// 2 is the reader's own.
						towers: stateFixture.towers.map((tower) => ({
							...tower,
							mine: tower.owner === 2,
						})),
					},
				};
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, credentialOf, printed);
		await stateVerb(door, new Map());
		const text = printed.join("\n");
		expect(text).toContain("roster 2 · you are vesper");
		expect(text).toContain("  1 dia #40d0b0 · 240c");
		expect(text).toContain("  2 vesper #3fc9ec · 118c · you");
		const towerOne = printed
			.join("\n")
			.split("\n")
			.find((l) => l.startsWith("  1 ■"));
		expect(towerOne).toContain("dia #40d0b0");
		expect(towerOne).not.toContain("yours");
	});

	test("the state read works without a credential and sends no id", async () => {
		const fake = await fakeDaemon(({ route, body }) => {
			if (route === "/state") {
				expect(body).toEqual({});
				return { json: stateFixture };
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, null, printed);
		await stateVerb(door, new Map());
		expect(printed.join("\n")).toContain("roster 2 · you are dia");
	});

	test("the feed names the actors from the envelope", async () => {
		const fake = await fakeDaemon(({ route }) => {
			if (route === "/feed") {
				return {
					json: {
						feed: {
							rows: [
								{
									id: 3,
									tick: 2600,
									kind: "agent",
									actor: 1,
									text: "front arc eats the beam",
									details: "",
								},
							],
							runStartTick: 0,
							tape: false,
							cursor: 3,
						},
						stamp: "tick 2680 · 02:14 · 0.4s ago",
						names: { 1: "dia" },
						phase: "running",
					},
				};
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const door = doorFor(fake.origin, fake.paths, credentialOf, printed);
		await feedVerb(door, [], new Map());
		expect(printed[0]).toContain("02:10 dia agent · front arc eats the beam");
	});
});

describe("the watch waits for start", () => {
	test("watch-blocks-in-pregame", async () => {
		let feedCalls = 0;
		const fake = await fakeDaemon(({ route, method }) => {
			if (route === "/feed") {
				feedCalls += 1;
				return {
					json: {
						feed: {
							rows: [],
							runStartTick: 0,
							tape: false,
							cursor: feedCalls < 3 ? 4 : 7,
						},
						stamp: "tick 0 · 00:00 · 0.1s ago",
						names: { 1: "dia" },
						phase: feedCalls < 3 ? "pregame" : "running",
					},
				};
			}
			if (route === "/watch" && method === "GET") {
				return {
					ndjson: [
						{
							id: 8,
							tick: 10,
							kind: "start",
							actor: 0,
							text: "the game starts · roster 1 · rate 1",
							details: "",
						},
					],
				};
			}
			if (route === "/state") {
				return { json: stateFixture };
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const exited = Promise.withResolvers<number>();
		// The watch never returns by design — the exit callback is its end.
		void runWatch({
			origin: fake.origin,
			paths: fake.paths,
			durationMs: null,
			me: 1,
			print: (text) => printed.push(text),
			stderr: () => undefined,
			exit: (code) => exited.resolve(code),
		});
		// The exit records when the streamed row rendered and the stamp
		// landed; the test's own timeout bounds a stuck watch.
		const code = await exited.promise;
		expect(code).toBe(0);
		expect(printed[0]).toBe(WATCH_WAIT_LINE);
		expect(printed.filter((line) => line === WATCH_WAIT_LINE)).toHaveLength(1);
		expect(
			printed.some((line) => line.includes("world start · the game starts")),
		).toBe(true);
		expect(feedCalls).toBeGreaterThanOrEqual(3);
	});

	// 027's live defect: the seat's agent waits for the start row, and the
	// wait consumes the rows it sees -- the stream opens after them. So the
	// `--until` row has to fire on the rows the wait held, or the agent
	// waits for a row the stream can never carry and never plays.
	test("watch-until-fires-on-a-row-the-wait-consumed", async () => {
		let feedCalls = 0;
		const fake = await fakeDaemon(({ route }) => {
			if (route === "/feed") {
				feedCalls += 1;
				return {
					json: {
						feed: {
							rows: [
								{
									id: 7,
									tick: 0,
									kind: "join",
									actor: 1,
									text: "bo joined",
									details: "",
								},
								{
									id: 8,
									tick: 1,
									kind: "start",
									actor: 0,
									text: "the game starts · roster 1 · rate 1",
									details: "",
								},
							],
							runStartTick: 1,
							tape: false,
							cursor: 8,
						},
						stamp: "tick 1 · 00:01 · 0.1s ago",
						names: { 1: "bo" },
						phase: feedCalls < 2 ? "pregame" : "running",
					},
				};
			}
			if (route === "/state") {
				return { json: stateFixture };
			}
			return { json: {} };
		});
		const printed: Array<string> = [];
		const exited = Promise.withResolvers<number>();
		void runWatch({
			origin: fake.origin,
			paths: fake.paths,
			durationMs: null,
			until: "start",
			me: 1,
			print: (text) => printed.push(text),
			stderr: () => undefined,
			exit: (code) => exited.resolve(code),
		});
		const code = await exited.promise;
		expect(code).toBe(0);
		expect(printed.some((line) => line.includes("the game starts"))).toBe(true);
		// The stream never opens: the wait already held the row.
		expect(fake.calls.some((call) => call.startsWith("GET /watch"))).toBe(
			false,
		);
	});
});
