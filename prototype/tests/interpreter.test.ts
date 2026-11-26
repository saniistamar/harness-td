import { describe, expect, it } from "vitest";
import { createRuntime, hotSwap, tickRuntime } from "../src/engine";
import { SPINNER } from "../src/examples";
import { compileOk, e, n, prog, reader, recorder } from "./helpers";

const tickN = (
	rt: ReturnType<typeof createRuntime>,
	k: number,
	host = { spawn: () => {} },
) => {
	const r = reader();
	for (let i = 0; i < k; i++) tickRuntime(rt, r, host);
};

describe("interpreter", () => {
	it("enters the first node on the first tick", () => {
		const rt = createRuntime(
			compileOk(
				prog(
					[n("s", "flow.start"), n("r", "flow.rotate", { deg: 90 })],
					[e("s", "next", "r", "in")],
				),
			),
		);
		tickN(rt, 1);
		expect(rt.frame?.nodeId).toBe("r");
		expect(rt.frame?.ticksLeft).toBe(6);
		expect(rt.heading).toBe(0);
	});

	it("applies rotate(deg) after its tick cost", () => {
		const rt = createRuntime(
			compileOk(
				prog(
					[n("s", "flow.start"), n("r", "flow.rotate", { deg: 90 })],
					[e("s", "next", "r", "in")],
				),
			),
		);
		tickN(rt, 6);
		expect(rt.heading).toBe(0); // still turning
		tickN(rt, 1);
		expect(rt.heading).toBe(90);
		expect(rt.frame).toBeNull();
		expect(rt.restarting).toBe(true);
	});

	it("blocks wait(t) ticks, then proceeds", () => {
		const rt = createRuntime(
			compileOk(
				prog(
					[
						n("s", "flow.start"),
						n("w", "flow.wait", { t: 3 }),
						n("r", "flow.rotate", { deg: 180 }),
					],
					[e("s", "next", "w", "in"), e("w", "next", "r", "in")],
				),
			),
		);
		tickN(rt, 3);
		expect(rt.frame?.nodeId).toBe("w");
		tickN(rt, 1);
		expect(rt.frame?.nodeId).toBe("r");
		expect(rt.frame?.ticksLeft).toBe(6);
	});

	it("routes if by its literal condition", () => {
		const body = (cond: boolean) =>
			prog(
				[
					n("s", "flow.start"),
					n("i", "flow.if", { cond }),
					n("a", "flow.rotate", { deg: 10 }),
					n("b", "flow.rotate", { deg: 20 }),
				],
				[
					e("s", "next", "i", "in"),
					e("i", "true", "a", "in"),
					e("i", "false", "b", "in"),
				],
			);
		const t = createRuntime(compileOk(body(true)));
		tickN(t, 2);
		expect(t.frame?.nodeId).toBe("a");
		const f = createRuntime(compileOk(body(false)));
		tickN(f, 2);
		expect(f.frame?.nodeId).toBe("b");
	});

	it("idles one tick at a dead end, then restarts at start", () => {
		const rt = createRuntime(
			compileOk(
				prog(
					[n("s", "flow.start"), n("w", "flow.wait", { t: 1 })],
					[e("s", "next", "w", "in")],
				),
			),
		);
		tickN(rt, 1);
		expect(rt.frame?.nodeId).toBe("w");
		tickN(rt, 1);
		expect(rt.frame).toBeNull();
		expect(rt.restarting).toBe(true);
		tickN(rt, 1);
		expect(rt.frame?.nodeId).toBe("w");
		expect(rt.restarting).toBe(false);
	});

	it("lets both if branches converge on one node", () => {
		const rt = createRuntime(
			compileOk(
				prog(
					[
						n("s", "flow.start"),
						n("i", "flow.if", { cond: false }),
						n("r1", "flow.rotate", { deg: 1 }),
						n("r2", "flow.rotate", { deg: 2 }),
						n("w", "flow.wait", { t: 2 }),
					],
					[
						e("s", "next", "i", "in"),
						e("i", "true", "r1", "in"),
						e("i", "false", "r2", "in"),
						e("r1", "next", "w", "in"),
						e("r2", "next", "w", "in"),
					],
				),
			),
		);
		tickN(rt, 8); // tick1 if begins, tick2 r2 begins, ticks 3..8 r2 turns, w begins
		expect(rt.frame?.nodeId).toBe("w");
		expect(rt.frame?.ticksLeft).toBe(2);
	});

	it("evaluates wired value graphs", () => {
		const rt = createRuntime(
			compileOk(
				prog(
					[
						n("s", "flow.start"),
						n("r", "flow.rotate"),
						n("c1", "value.constant", { value: 90 }),
						n("c2", "value.constant", { value: 30 }),
						n("sub", "value.sub"),
					],
					[
						e("s", "next", "r", "in"),
						e("sub", "out", "r", "deg"),
						e("c1", "out", "sub", "a"),
						e("c2", "out", "sub", "b"),
					],
				),
			),
		);
		tickN(rt, 7);
		expect(rt.heading).toBe(60);
	});

	it("reads world values (bearing − heading aim)", () => {
		const rt = createRuntime(
			compileOk(
				prog(
					[
						n("s", "flow.start"),
						n("r", "flow.rotate"),
						n("b", "value.bearing"),
						n("h", "value.heading"),
						n("sub", "value.sub"),
					],
					[
						e("s", "next", "r", "in"),
						e("sub", "out", "r", "deg"),
						e("b", "out", "sub", "a"),
						e("h", "out", "sub", "b"),
					],
				),
			),
		);
		const r = reader({ bearing: () => 200, heading: () => 20 });
		for (let i = 0; i < 7; i++) tickRuntime(rt, r, { spawn: () => {} });
		expect(rt.heading).toBe(180); // rotate(200 − 20)
	});

	it("fires the field projectile along the current heading", () => {
		const host = recorder();
		const rt = createRuntime(
			compileOk(
				prog(
					[
						n("s", "flow.start"),
						n("r", "flow.rotate", { deg: 90 }),
						n("f", "flow.fire", { projectile: "shell" }),
					],
					[e("s", "next", "r", "in"), e("r", "next", "f", "in")],
				),
			),
		);
		const r = reader();
		for (let i = 0; i < 11; i++) tickRuntime(rt, r, host);
		expect(host.fired).toEqual([{ projectile: "shell", heading: 90 }]);
	});

	it("runs the spinner example forever without error", () => {
		const rt = createRuntime(compileOk(SPINNER));
		const host = recorder();
		const r = reader();
		for (let i = 0; i < 500; i++) tickRuntime(rt, r, host);
		expect(host.fired.length).toBeGreaterThan(10);
		expect(rt.error).toBeNull();
	});
});

describe("hot swap", () => {
	const baseA = () =>
		compileOk(
			prog(
				[n("s", "flow.start"), n("w", "flow.wait", { t: 5 })],
				[e("s", "next", "w", "in")],
			),
		);
	const host = () => ({ spawn: () => {} });

	it("carries the in-flight frame when the node survives", () => {
		const rt = createRuntime(baseA());
		const r = reader();
		tickRuntime(rt, r, host()); // w begins, 5 ticks left
		const b = compileOk(
			prog(
				[
					n("s", "flow.start"),
					n("w", "flow.wait", { t: 9 }),
					n("r", "flow.rotate", { deg: 45 }),
				],
				[e("s", "next", "w", "in"), e("w", "next", "r", "in")],
			),
		);
		hotSwap(rt, b);
		tickRuntime(rt, r, host()); // swap applies this tick
		expect(rt.program).toBe(b);
		expect(rt.frame?.nodeId).toBe("w");
		expect(rt.frame?.ticksLeft).toBe(4); // kept counting down, did not restart
		for (let i = 0; i < 4; i++) tickRuntime(rt, r, host());
		expect(rt.frame?.nodeId).toBe("r"); // completed wait, flowed into the new node
	});

	it("resets to start when the current node is gone", () => {
		const rt = createRuntime(baseA());
		const r = reader();
		tickRuntime(rt, r, host());
		const b = compileOk(
			prog(
				[n("s2", "flow.start"), n("w2", "flow.wait", { t: 5 })],
				[e("s2", "next", "w2", "in")],
			),
		);
		hotSwap(rt, b);
		tickRuntime(rt, r, host());
		expect(rt.frame?.nodeId).toBe("w2");
		expect(rt.frame?.ticksLeft).toBe(5); // fresh entry, not carried
	});

	it("resets to start when the node id now names a different type", () => {
		const rt = createRuntime(baseA());
		const r = reader();
		tickRuntime(rt, r, host());
		const b = compileOk(
			prog(
				[n("s", "flow.start"), n("w", "flow.rotate", { deg: 10 })],
				[e("s", "next", "w", "in")],
			),
		);
		hotSwap(rt, b);
		tickRuntime(rt, r, host());
		expect(rt.frame?.nodeId).toBe("w");
		expect(rt.frame?.ticksLeft).toBe(6); // rotate cost, not the carried wait countdown
	});
});
