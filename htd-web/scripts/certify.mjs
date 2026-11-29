// The certification capture (027 R48): the re-strip that exercises the
// beats. One live world — boot two players through the door, stage, start
// (the plate's button is the real path), then run ≥ 90 s of combat while a
// real browser at each rig viewport photographs the screen: the pregame
// plate with its injected URL and code (R45), a scripted selection filling
// the viewer and the inspector mid-run, and the beat probes (kill, leak,
// wave flap fold, refill window) read off the DOM truth — not the canvas.
//
// The strips land beside the siege briefs and overwrite in place. Beats
// the window never saw fail the run: chrome-only certification is void.
//
// Usage (from htd-web, against a live loopback stack):
//   mise exec -- node scripts/certify.mjs --url http://127.0.0.1:8080 \
//     --code <join code> --seconds 100

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
// htd-web/scripts → the siege's strip directory beside the briefs.
const STRIPS_DIR = resolve(
	here,
	"../../../../.agents/work/htd-coop-recut/strips",
);

const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const index = args.indexOf(`--${name}`);
	return index === -1 || args[index + 1] === undefined
		? fallback
		: args[index + 1];
};

const base = flag("url", "http://127.0.0.1:8080");
const code = flag("code", "");
const seconds = Math.max(90, Number(flag("seconds", "100")));
const intervalMs = Math.max(500, Number(flag("interval-ms", "3000")));
const settleMs = Number(flag("settle-ms", "1500"));

const VIEWPORTS = [
	{ name: "1512x900", width: 1512, height: 900 },
	{ name: "1920x1080", width: 1920, height: 1080 },
];

/** The per-frame DOM probe: the wave line's flap + counters, the feed's
 *  row texts, the panels' fill. The beat probes read these, never the
 *  canvas. */
const probe = (page) =>
	page.evaluate(() => {
		const texts = (selector) =>
			[...document.querySelectorAll(selector)].map(
				(el) => el.textContent?.trim() ?? "",
			);
		const waveValues = texts(".wave-value");
		const waveFlap = document.querySelector(".wave-line .flap-cell");
		return {
			wave: waveFlap?.getAttribute("aria-label") ?? "",
			kills: waveValues[0] ?? "",
			deaths: waveValues[1] ?? "",
			time: waveValues[2] ?? "",
			feedRows: texts(".feed-row .feed-text"),
			banner: document
				.querySelector(".wave-banner")
				?.getAttribute("aria-label"),
			bannerSub: texts(".banner-sub"),
			viewerFilled: texts(".viewer .stat-value, .viewer-name, .viewer-kind"),
			inspectorFilled: texts(".inspector .stat-value"),
			pregame: document.querySelector(".pregame-plate") !== null,
			pregameLines: texts(".pregame-line"),
			navDoors: document.querySelectorAll(".nav-door").length,
			navTruth: texts(".nav-truth-text"),
			playerChips: texts(".players-row .player-chip"),
		};
	});

const toNumber = (text) => {
	const value = Number(text);
	return Number.isFinite(value) ? value : null;
};

const run = async () => {
	if (code.length === 0) {
		console.error("certify: --code is required — the plate injects it (R45)");
		process.exitCode = 2;
		return;
	}
	const browser = await chromium.launch({ headless: true });
	const beats = {
		kill: null,
		leak: null,
		waveFold: [],
		refill: null,
		selection: null,
		banner: [],
	};
	let lastWave = "";
	const notes = [];

	try {
		for (const [index, viewport] of VIEWPORTS.entries()) {
			const dir = resolve(STRIPS_DIR, viewport.name);
			await mkdir(dir, { recursive: true });
			const context = await browser.newContext({
				viewport: {
					width: viewport.width,
					height: viewport.height,
				},
				deviceScaleFactor: 1,
			});
			const page = await context.newPage();
			const url = `${base}/?url=${encodeURIComponent(base)}&code=${encodeURIComponent(code)}`;
			await page.goto(url, { waitUntil: "domcontentloaded" });
			await page.evaluate(() => document.fonts.ready);

			// The first viewport boots the world: it sees the pregame plate —
			// the injected lines must show, and the band must be bare — no
			// doors, no truth (R44/R45). A later viewport joins mid-run: the
			// F2 replay lays the baseline, the phase is already Running.
			const bootsTheWorld = index === 0;
			let pre = null;
			if (bootsTheWorld) {
				await page.waitForSelector(".pregame-plate", { timeout: 30_000 });
				await page.waitForTimeout(settleMs);
				pre = await probe(page);
				if (pre.navDoors !== 0 || pre.navTruth.length !== 0) {
					notes.push(
						`${viewport.name}: the pregame band is not bare (doors ${pre.navDoors}, truth ${pre.navTruth.join("/")}) — R44 void`,
					);
					process.exitCode = 1;
				}
				if (
					!pre.pregameLines.includes(base) ||
					!pre.pregameLines.includes(code)
				) {
					notes.push(
						`${viewport.name}: the plate lacks the injected URL/code lines — R45 void`,
					);
					process.exitCode = 1;
				}
			} else {
				await page.waitForSelector(".wave-line", { timeout: 30_000 });
				await page.waitForTimeout(settleMs);
			}

			const totalFrames = Math.ceil((seconds * 1000) / intervalMs);
			const manifest = {
				url,
				viewport: {
					width: viewport.width,
					height: viewport.height,
				},
				intervalMs,
				frames: totalFrames,
				startedAt: new Date().toISOString(),
				viewportName: viewport.name,
				captures: [],
				beats,
				notes,
			};

			// Frame 0: the pregame plate on the booting viewport, the running
			// field on a later one. Then the one mutation: start.
			const frame0 = bootsTheWorld ? "pregame" : "running";
			await page.screenshot({
				path: resolve(dir, "frame-000.png"),
			});
			manifest.captures.push({
				file: "frame-000.png",
				at: new Date().toISOString(),
				offsetMs: 0,
				phase: frame0,
			});
			if (bootsTheWorld && pre?.pregame) {
				const start = page.locator(".pregame-start");
				if (await start.isEnabled()) {
					await start.click();
				} else {
					notes.push(
						`${viewport.name}: the start button was disabled — the roster is empty; boot two players through the door first`,
					);
					process.exitCode = 1;
				}
			}

			// The run: ≥ 90 s of frames, probes between them. Mid-run, the
			// scripted selection: click the second player's chip so the
			// viewer and the inspector fill (R48 — chrome-only is void).
			let selected = false;
			let selectionProbes = 0;
			for (let i = 1; i <= totalFrames - 1; i += 1) {
				await page.waitForTimeout(intervalMs);
				const read = await probe(page);
				const at = new Date().toISOString();
				const offsetMs = i * intervalMs;

				// The scripted selection, ~a third into the window. The shell
				// renders on its own cadence: give the click a beat, then
				// re-probe before calling the beat dead.
				if (
					!selected &&
					offsetMs >= seconds * 300 &&
					read.playerChips.length > 1
				) {
					const chip = page.locator(".players-row .player-chip").nth(1);
					await chip.click();
					selected = true;
					beats.selection = { at, viewport: viewport.name };
				}
				if (selected) {
					await page.waitForTimeout(600);
					const filled = await probe(page);
					if (
						filled.viewerFilled.length === 0 ||
						filled.inspectorFilled.length === 0
					) {
						selectionProbes += 1;
						if (selectionProbes >= 3) {
							notes.push(
								`${viewport.name}: the selection never filled viewer and inspector — R48 void`,
							);
							process.exitCode = 1;
							selected = false;
						}
					} else {
						selectionProbes = 0;
					}
				}

				// The beat probes.
				const kills = toNumber(read.kills);
				const deaths = toNumber(read.deaths);
				if (beats.kill === null && kills !== null && kills >= 1) {
					beats.kill = { at, viewport: viewport.name };
				}
				if (beats.leak === null && deaths !== null && deaths >= 1) {
					beats.leak = { at, viewport: viewport.name };
				}
				if (
					read.wave.length > 0 &&
					lastWave.length > 0 &&
					read.wave !== lastWave &&
					!beats.waveFold.some((fold) => fold.wave === read.wave)
				) {
					beats.waveFold.push({ at, from: lastWave, wave: read.wave });
				}
				if (read.wave.length > 0) lastWave = read.wave;
				// The refill beat: spawn pulses fire on every spawn — the feed's
				// wave rows and the moving field prove the spawner ran. A world
				// row advancing with squads landed marks the window.
				if (
					beats.refill === null &&
					read.feedRows.some((t) => t.includes("cleared"))
				) {
					beats.refill = { at, viewport: viewport.name };
				}
				if (
					read.banner !== undefined &&
					!beats.banner.some(
						(b) => b.main === read.banner && b.viewport === viewport.name,
					)
				) {
					beats.banner.push({
						at,
						viewport: viewport.name,
						main: read.banner ?? "",
						sub: read.bannerSub.join(" "),
					});
				}

				const file = `frame-${String(i).padStart(3, "0")}.png`;
				await page.screenshot({ path: resolve(dir, file) });
				manifest.captures.push({
					file,
					at,
					offsetMs,
					wave: read.wave,
					kills: read.kills,
					deaths: read.deaths,
					time: read.time,
					banner: read.banner ?? null,
					selection: selected,
				});
			}

			await writeFile(
				resolve(dir, "manifest.json"),
				`${JSON.stringify(manifest, null, 2)}\n`,
			);
			console.log(
				`certify[${viewport.name}]: ${totalFrames} frames at ${intervalMs}ms → ${dir}`,
			);
			await context.close();
		}

		// The certification gate (R48): every beat seen, or the run is void.
		const missing = [];
		if (beats.kill === null) missing.push("kill");
		if (beats.leak === null) missing.push("leak-or-death");
		if (beats.waveFold.length === 0) missing.push("wave flap fold");
		if (beats.refill === null) missing.push("refill window");
		if (beats.selection === null) missing.push("selection");
		if (missing.length > 0) {
			console.error(`certify: beats missing — ${missing.join(", ")}`);
			process.exitCode = 1;
		} else {
			console.log(
				`certify: all beats seen — kill ${beats.kill?.at}, leak ${beats.leak?.at}, folds ${beats.waveFold.length}, selection ${beats.selection?.at}`,
			);
		}
		for (const note of notes) console.log(`note: ${note}`);
	} finally {
		await browser.close();
	}
};

await run();
