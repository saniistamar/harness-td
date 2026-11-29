// The Board's capture run (008 P7.4, extended by P8.4): index.html (the
// root — since the P10.1 cutover the production entry IS the real app)
// at the two rig viewports, the arrival and the composite scenarios, the
// perf probe (`--perf N`: five seconds of advance+render wall durations
// against the seeded `?perf=N` world, median and p95 printed with the H1
// stamp), and the frame sequence (`--sequence N`: N frames at a fixed
// sim interval, plus the reduced-motion variant). The script serves the
// dev build (the production build emits index.html only), drives real
// Chromium, and writes to the siege's capture directory beside the
// briefs.
//
// Seeding (008 P8.4, landed): `?perf=N` seeds N synthetic entities through
// the handlers' apply path (dev-only dynamic import), so the arrival and
// composite captures go live against the seeded world; the notes record
// the seeded truth, and a missing seed is still captured honestly.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox } from "playwright";
import { createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
// htd-web/scripts → the clone root; captures land in the clone's scratch.
const CAPTURES_DIR = process.env.HTD_CAPTURES_DIR
	? resolve(process.env.HTD_CAPTURES_DIR)
	: resolve(here, "../../.agents/work/captures");

/** The scenarios wait this long for world state; the honest face captures
 *  regardless. */
const SEED_WAIT_MS = 8_000;
/** The settle after load: fonts, the boot folds, the plate's ending. */
const SETTLE_MS = 1_500;
/** The perf gate (008 P8.1): p95 of advance+render at 200 entities. */
const BUDGET_P95_MS = 8;
/** The perf probe measures five seconds of frames. */
const PERF_WINDOW_MS = 5_000;
/** The sequence's fixed sim stride — shorter than every beat it must
 *  catch (the 420 ms collapse spans ≥ 4 frames, the 300 ms kick lands in
 *  several; re-sit retune 6). */
const SEQUENCE_STEP_MS = 50;
/** The sequence anchor: fake-clock milliseconds after install, past the
 *  seed's first reissue, inside the drama windows. */
const SEQUENCE_ANCHOR_MS = 550;

const args = process.argv.slice(2);
const perfFlag = (() => {
	const index = args.indexOf("--perf");
	if (index === -1) return null;
	const value = Number(args[index + 1]);
	return Number.isFinite(value) && value > 0 ? value : null;
})();
const sequenceFlag = (() => {
	const index = args.indexOf("--sequence");
	if (index === -1) return null;
	const value = Number(args[index + 1]);
	return Number.isFinite(value) && value > 0 ? value : null;
})();

const DESKTOP = { width: 1512, height: 900 };
const MOBILE = { width: 390, height: 844 };

const serve = async () => {
	const server = await createServer({
		root: resolve(here, ".."),
		server: { port: 0, strictPort: false },
		logLevel: "error",
	});
	await server.listen();
	const address = server.httpServer.address();
	const port =
		typeof address === "object" && address !== null ? address.port : 0;
	return { server, port };
};

/** The GPU string off the page (H1's stamp rides the perf output). */
const gpuString = (page) =>
	page.evaluate(() => {
		const canvas = document.createElement("canvas");
		const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
		const ext = gl?.getExtension("WEBGL_debug_renderer_info");
		const renderer =
			ext && gl ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
		return String(renderer ?? "no-webgl");
	});

const cpuString = () => os.cpus()[0]?.model?.trim() ?? "unknown-cpu";

const waitForSeed = async (page, count) => {
	try {
		await page.waitForFunction((n) => globalThis.__htdPerfSeed === n, count, {
			timeout: SEED_WAIT_MS,
		});
		return true;
	} catch {
		return false;
	}
};

/** --perf N: five seconds of frames from the probe ring; prints the
 *  browser-stamped row (H1 stamp, median, p95); exits 1 outside the
 *  budget or when the seed missed (a near-empty field's p95 is a vacuous
 *  pass — retune 16). mode "play-both" (008 P9.4/R15a): the DEV ?both=1
 *  boot keeps the STAGE arena mounted beside the workspace, so the probe
 *  measures BOTH arenas together — the stress ceiling, never play mode's
 *  resting cost; the compact profile's frame share prints with it. */
const runPerf = async (
	base,
	browser,
	count,
	browserName,
	results,
	mode = "spectate",
) => {
	const url =
		mode === "play-both"
			? `${base}/index.html?perf=${count}&both=1`
			: `${base}/index.html?perf=${count}`;
	const context = await browser.newContext({ viewport: DESKTOP });
	const page = await context.newPage();
	await page.goto(url, { waitUntil: "load" });
	await page.evaluate(() => document.fonts.ready);
	const seeded = await waitForSeed(page, count);
	if (!seeded) {
		await context.close();
		console.error(
			`perf[${browserName}:${mode}]: the ?perf=${count} seed never landed — refusing to measure an empty field`,
		);
		process.exitCode = 1;
		return;
	}
	// The truth about the entity count: the seed clamps to its token.
	const seededCount = await page.evaluate(() => globalThis.__htdPerfSeed ?? 0);
	if (mode === "play-both") {
		// Both mounts must be live, or the row is not the both-arenas truth.
		await page.waitForSelector('[id="arena-stage"] canvas', {
			timeout: 15_000,
		});
		await page.waitForSelector('[id="arena-mini"] canvas', {
			timeout: 15_000,
		});
		await page.waitForSelector(".editor-area", { timeout: 15_000 });
	} else {
		await page.waitForSelector(".arena-mount canvas", {
			timeout: 15_000,
		});
	}
	await page.waitForTimeout(SETTLE_MS);
	const samples = [];
	const compactSamples = [];
	const t0 = Date.now();
	while (Date.now() - t0 < PERF_WINDOW_MS) {
		const chunk = await page.evaluate(() => {
			const probe = globalThis.__htdPerf;
			if (!probe) return { frames: [], compact: [] };
			const frames = probe.frames;
			probe.frames = [];
			const compact = probe.compact ?? [];
			probe.compact = [];
			return { frames, compact };
		});
		samples.push(...chunk.frames);
		compactSamples.push(...chunk.compact);
	}
	const gpu = await gpuString(page);
	const stamp = `host: H1 | cpu: ${cpuString()} | gpu: ${gpu}`;
	await context.close();
	if (samples.length === 0) {
		console.error(`perf[${browserName}:${mode}]: no frames recorded`);
		process.exitCode = 1;
		return;
	}
	const sorted = [...samples].sort((a, b) => a - b);
	const at = (q) =>
		sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
	const median = at(0.5);
	const p95 = at(0.95);
	const entities =
		seededCount === count
			? `${count} entities`
			: `${seededCount} entities (requested ${count} — clamped by the seed's token)`;
	console.log(
		`perf[${browserName}:${mode}]: ${entities} | frames: ${samples.length} | median: ${median.toFixed(2)}ms | p95: ${p95.toFixed(2)}ms`,
	);
	// The compact profile's frame share prints from the probe (the P9.1
	// council's residual 3): the miniature's median against the combined
	// median, and its share of the sampled frames.
	if (compactSamples.length > 0) {
		const compactSorted = [...compactSamples].sort((a, b) => a - b);
		const compactMedian = compactSorted[Math.floor(compactSorted.length / 2)];
		const share = (compactSamples.length / samples.length) * 100;
		console.log(
			`  compact profile: frames ${compactSamples.length} (${share.toFixed(0)}% of sampled) | median ${compactMedian.toFixed(2)}ms vs combined ${median.toFixed(2)}ms`,
		);
	}
	console.log(stamp);
	console.log(
		`budget: p95 <= ${BUDGET_P95_MS}ms — ${p95 <= BUDGET_P95_MS ? "inside" : "MISSED"}`,
	);
	results.push({
		browser: browserName,
		mode,
		entities: seededCount,
		frames: samples.length,
		compactFrames: compactSamples.length,
		medianMs: Number(median.toFixed(2)),
		p95Ms: Number(p95.toFixed(2)),
		budget: p95 <= BUDGET_P95_MS ? "inside" : "missed",
		host: stamp,
		// Recorded, not skipped (retune 18): headless Firefox composites
		// WebGL and Canvas2D through software paths on this host — no flag
		// reaches the GPU here — so its row reads slower than its desktop
		// release would.
		...(browserName === "firefox"
			? {
					environment:
						"headless Firefox: software-composited canvas (layers.acceleration.force-enabled set; no GPU path in headless on H1) — recorded, not skipped",
					// R14: environment-limited, not a budget miss — the gate
					// skips this row; Firefox's true gate runs headed.
					environmentLimited: true,
				}
			: {}),
	});
	// The exit gate counts the environment-valid rows only (R14): Chrome
	// inside → exit 0; Chrome outside → exit 1. A headless-software
	// Firefox miss records, never fails.
	if (p95 > BUDGET_P95_MS && browserName === "chrome") process.exitCode = 1;
};

/** --sequence N: N frames at a fixed sim interval, plus the reduced-motion
 *  variant, against the seeded perf world. The playwright clock drives the
 *  sim (the arena reads performance.now through the injected clock). */
const runSequence = async (base, browser, frames, sequences) => {
	const variants = [
		{ name: "sequence", reducedMotion: "no-preference" },
		{ name: "sequence-reduced", reducedMotion: "reduce" },
	];
	for (const variant of variants) {
		const context = await browser.newContext({
			viewport: DESKTOP,
			reducedMotion: variant.reducedMotion,
		});
		const page = await context.newPage();
		await page.clock.install();
		await page.goto(`${base}/index.html?perf=200`, { waitUntil: "load" });
		await page.evaluate(() => document.fonts.ready);
		const seeded = await waitForSeed(page, 200);
		await page.waitForSelector(".arena-mount canvas", { timeout: 15_000 });
		const dir = resolve(CAPTURES_DIR, variant.name);
		await mkdir(dir, { recursive: true });
		// Strict stepping (re-sit retune 6): the clock pauses at the anchor
		// — firing the timers due on the way — and advances ONLY by the
		// stride per frame, so the beats land across frames instead of
		// under the screenshot round-trip's auto-advance. The anchor is
		// relative to the PAGE's clock right now (the installed clock
		// flows in real time until paused): +550 ms lands just before the
		// kill drama at +600, with the leak at +850 and the swap at
		// +1050 inside the 24-frame stride.
		const nowFake = await page.evaluate(() => Date.now());
		await page.clock.pauseAt(new Date(nowFake + SEQUENCE_ANCHOR_MS));
		// The self-enforcing probes (re-sit round 5): a frozen field can
		// never again photograph a pass — at least one frame must render a
		// hostile inside ring 250 at closing speed, and the Board's
		// kills/resource must never regress across the sequence.
		let maxClosing = 0;
		const counters = [];
		for (let i = 0; i < frames; i += 1) {
			await page.clock.runFor(SEQUENCE_STEP_MS);
			const read = await page.evaluate(() => ({
				closing: globalThis.__htdClosing ?? 0,
				counters: [...document.querySelectorAll(".counter-value")].map(
					(el) => el.textContent ?? "",
				),
			}));
			maxClosing = Math.max(maxClosing, read.closing);
			counters.push(read.counters);
			await page.screenshot({
				path: resolve(dir, `frame-${String(i + 1).padStart(2, "0")}.png`),
			});
		}
		const toNumber = (text) => {
			const value = Number(text);
			return Number.isFinite(value) ? value : null;
		};
		const kills = counters.map((row) => toNumber(row[3]));
		const resources = counters.map((row) => toNumber(row[1]));
		const monotone = (series) =>
			series.every(
				(value, index) =>
					index === 0 ||
					value === null ||
					series[index - 1] === null ||
					value >= series[index - 1],
			);
		if (maxClosing < 1) {
			console.error(
				`${variant.name}: the closing probe never fired — no hostile inside ring 250 rendered at closing speed during the window; the field is frozen`,
			);
			process.exitCode = 1;
		}
		if (!monotone(kills) || !monotone(resources)) {
			console.error(
				`${variant.name}: the Board's kills/resource regressed across the sequence (W10 probe)`,
			);
			process.exitCode = 1;
		}
		console.log(
			`${variant.name}: ${frames} frames at ${SEQUENCE_STEP_MS}ms from +${SEQUENCE_ANCHOR_MS}ms (seeded=${seeded}, closingProbePeak=${maxClosing}) → ${dir}`,
		);
		sequences.push({
			name: variant.name,
			frames,
			strideMs: SEQUENCE_STEP_MS,
			anchorMs: SEQUENCE_ANCHOR_MS,
			dir,
			seeded,
			closingProbePeak: maxClosing,
			browser: "chrome",
			host: `host: H1 | cpu: ${cpuString()}`,
		});
		await context.close();
	}
};

/** The default run: the four board captures, live against the seeded
 *  perf world where the scenario names it. */
const runCaptures = async (base, browser) => {
	const notes = [];
	const context = await browser.newContext({ viewport: DESKTOP });
	const page = await context.newPage();

	/** Whether the cannot-reach face is up — the honest boot face with
	 *  no backend to reach. */
	const cannotReach = async () => {
		try {
			await page.waitForFunction(
				() =>
					document.body?.textContent?.includes("cannot reach the world") ??
					false,
				undefined,
				{ timeout: 5_000 },
			);
			return true;
		} catch {
			return false;
		}
	};

	// ---- spectate, desktop: the honest boot face at 1512×900 ----
	await page.goto(`${base}/index.html`, { waitUntil: "load" });
	await page.evaluate(() => document.fonts.ready);
	await page.waitForSelector(".board", { timeout: 15_000 });
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({
		path: resolve(CAPTURES_DIR, "spectate-desktop.png"),
	});
	const spectateLive = !(await cannotReach());
	if (!spectateLive) {
		notes.push(
			"spectate: no world stack — the cannot-reach plate; the live face needs the loopback stack (the seeded ?perf=200 pages below run beside it)",
		);
	}

	// ---- spectate, mobile: the stacked rig at 390×844 ----
	await page.setViewportSize(MOBILE);
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({
		path: resolve(CAPTURES_DIR, "spectate-mobile.png"),
	});
	await page.setViewportSize(DESKTOP);

	// ---- the arrival (mid-Surge, wave ≥ 9, one prior restart) ----
	// The seed shapes this world (008 P8.4): the capture runs against
	// ?perf=200, and the banner probe reads the aria-label. The note
	// carries the seeded truth either way.
	await page.goto(`${base}/index.html?perf=200`, { waitUntil: "load" });
	await page.evaluate(() => document.fonts.ready);
	const seeded = await waitForSeed(page, 200);
	const arrived =
		seeded &&
		(await page
			.waitForSelector('[aria-label="wave 9"]', { timeout: SEED_WAIT_MS })
			.then(() => true)
			.catch(() => false));
	if (arrived) {
		notes.push(
			"arrival: seeded world live — wave 9, one restart, mid-Surge, 200 synthetic entities through the handlers",
		);
	} else {
		notes.push(
			seeded
				? "arrival: seed stamped but the wave banner never showed"
				: "arrival: the perf seed never landed — the capture shows the honest boot face",
		);
	}
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({
		path: resolve(CAPTURES_DIR, "arrival-desktop.png"),
	});

	// ---- the composite: a banner fold during ?perf=200 ----
	const folded =
		seeded &&
		(await page
			.waitForSelector(".wave-banner.banner-show", { timeout: SEED_WAIT_MS })
			.then(() => true)
			.catch(() => false));
	if (folded) {
		notes.push(
			"composite: the banner fold ran live over the seeded ?perf=200 field",
		);
	} else {
		notes.push(
			seeded
				? "composite: world live but no banner fold during ?perf=200 — the debut may already have latched"
				: "composite: the perf seed never landed — the capture shows the honest boot face",
		);
	}
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({
		path: resolve(CAPTURES_DIR, "composite-banner-perf.png"),
	});

	// ---- play, desktop: the workspace open on the live program (P9.4) ----
	// The gate is the one amber click; R15a: the stage arena unmounts and
	// the miniature mounts with the arena's one fade-in — the settle waits
	// out the fade. The editor loads the selected module's program
	// silently; the notes name the clock (screenshots judge no motion).
	await page.click(".board-gate");
	const workspaceUp = await page
		.waitForSelector(".workspace", { timeout: 15_000 })
		.then(() => true)
		.catch(() => false);
	if (!workspaceUp) {
		notes.push(
			"play: the workspace never mounted after the gate click — the capture is invalid",
		);
		process.exitCode = 1;
	}
	const miniUp = await page
		.waitForSelector('[id="arena-mini"] canvas', { timeout: 15_000 })
		.then(() => true)
		.catch(() => false);
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({
		path: resolve(CAPTURES_DIR, "play-desktop.png"),
	});
	notes.push(
		"play: the workspace open (strip, miniature, graph, shelf); the stage arena unmounted (R15a); the miniature mounted " +
			(miniUp ? "with its canvas live" : "WITHOUT a canvas — the mount failed"),
	);

	// ---- play, mobile: the stacked workspace at 390×844 ----
	await page.setViewportSize(MOBILE);
	await page.waitForTimeout(SETTLE_MS);
	await page.screenshot({
		path: resolve(CAPTURES_DIR, "play-mobile.png"),
	});
	await page.setViewportSize(DESKTOP);
	notes.push(
		"play captures: screenshots on the WALL clock — no motion judged (the seed's drama timers ride wall time; the dual-clock note)",
	);

	await context.close();
	return notes;
};

const run = async () => {
	await mkdir(CAPTURES_DIR, { recursive: true });
	const { server, port } = await serve();
	const base = `http://localhost:${port}`;
	const chrome = await chromium.launch();
	const fx = await firefox.launch({
		firefoxUserPrefs: { "layers.acceleration.force-enabled": true },
	});
	const perfRows = [];
	const sequences = [];

	try {
		if (perfFlag !== null) {
			// Firefox joins the gate (retune 18): both rows stamped. Headless
			// Firefox ships canvas WITHOUT GPU compositing unless forced —
			// the recorded flag, not a skip.
			await runPerf(base, chrome, perfFlag, "chrome", perfRows);
			await runPerf(base, fx, perfFlag, "firefox", perfRows);
			// The play-mode stress row (P9.4/R15a): BOTH arenas together —
			// the capture rig's stress ceiling, chrome-gated like the exit.
			await runPerf(base, chrome, perfFlag, "chrome", perfRows, "play-both");
			await writeFile(
				resolve(CAPTURES_DIR, "perf.json"),
				`${JSON.stringify(
					{
						measuredAt: new Date().toISOString(),
						budgetP95Ms: BUDGET_P95_MS,
						// R14: the Chrome rows are the exit rows — the spectate
						// row is the P8 kick-inclusive gate, the play-both row
						// is P9.4's both-arenas stress ceiling; Firefox rows
						// are environment-limited (recorded), their true gate
						// runs headed.
						exitRow: "chrome",
						rows: perfRows,
					},
					null,
					"\t",
				)}\n`,
			);
		}
		if (sequenceFlag !== null) {
			await runSequence(base, chrome, sequenceFlag, sequences);
			await writeFile(
				resolve(CAPTURES_DIR, "sequences.json"),
				`${JSON.stringify({ capturedAt: new Date().toISOString(), dirs: sequences }, null, "\t")}\n`,
			);
		}
		if (perfFlag === null && sequenceFlag === null) {
			const notes = await runCaptures(base, chrome, perfRows, sequences);
			notes.push(
				"dramas on the capture clock: kill +600 ms, leak +850 ms, swap +1,050 ms after the seed; the sequence pauses at +550 ms then strides 50 ms — the kick spans frames ~6-11, the swap collapse frames ~11-19",
			);
			// The sidecars ride in the manifest when they exist (retune 20).
			const sidecar = async (name) => {
				try {
					return JSON.parse(
						await readFile(resolve(CAPTURES_DIR, name), "utf-8"),
					);
				} catch {
					return null;
				}
			};
			const manifest = {
				capturedAt: new Date().toISOString(),
				viewports: { desktop: DESKTOP, mobile: MOBILE },
				captures: [
					"spectate-desktop.png",
					"spectate-mobile.png",
					"arrival-desktop.png",
					"composite-banner-perf.png",
					"play-desktop.png",
					"play-mobile.png",
				],
				notes,
				perf: await sidecar("perf.json"),
				sequences: await sidecar("sequences.json"),
			};
			await writeFile(
				resolve(CAPTURES_DIR, "manifest.json"),
				`${JSON.stringify(manifest, null, "\t")}\n`,
			);
			console.log(`captures → ${CAPTURES_DIR}`);
			for (const note of notes) console.log(`note: ${note}`);
		}
	} finally {
		await chrome.close().catch(() => {});
		await fx.close().catch(() => {});
		await server.close();
	}
};

await run();
