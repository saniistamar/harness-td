// The certification capture (027 R48/R49/R50): the re-strip that exercises
// the beats and PIXEL-VALIDATES them from the frame's OWN screenshot. One
// session per viewport: the harness boots its own world from PREGAME
// (republishes the sim with cleared data, claims the loopback, mints the
// code, joins two players, stages two towers with the boot Module, and the
// plate's button starts the run — the browser's one mutation), runs combat
// past the archetype wave and wave 6's clear, then STARVES the field
// (removes the towers) so a leak-burst collapse lands with the Health band
// fired at ≤ 50. A real browser at each rig viewport photographs the screen.
//
// DOM truth alone no longer passes a beat: a banner beat asserts painted
// flap pixels in its own crop at its frame; the archetype and wave-6-clear
// beats (R50) assert their own pixels too, or carry the sim-plan reason in
// notes[] when the plan chose no shield-wall squad / wave 6 never cleared.
// The selection beat asserts the inspector's plate filled; the Health band
// beat asserts the amber-deep and danger hues at the Health read. notes[]
// carries anomalies instead of silence: kills frozen > 30s, death bursts,
// health rises in a death burst, banners emitted but never pixel-validated,
// doubled wave folds.
//
// The strips land beside the siege briefs and overwrite in place. Beats
// the window never saw fail the run: chrome-only certification is void.
//
// Usage (from htd-web, against a live loopback stack):
//   mise exec -- node scripts/certify.mjs --url http://127.0.0.1:8080 \
//     --stdb http://127.0.0.1:3000 --code <join code> --seconds 100 \
//     --starve-ms 195000 --max-seconds 600

import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { inflateSync } from "node:zlib";
import { chromium } from "playwright";

const execFileP = promisify(execFile);

const here = dirname(fileURLToPath(import.meta.url));
// htd-web/scripts → the repo root (the sim, the boot Module); strips land
// in the clone's scratch unless HTD_STRIPS_DIR says otherwise.
const REPO_ROOT = resolve(here, "../..");
const STRIPS_DIR = process.env.HTD_STRIPS_DIR
	? resolve(process.env.HTD_STRIPS_DIR)
	: resolve(here, "../../.agents/work/strips");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const index = args.indexOf(`--${name}`);
	return index === -1 || args[index + 1] === undefined
		? fallback
		: args[index + 1];
};
const hasFlag = (name) => args.includes(`--${name}`);

const base = flag("url", "http://127.0.0.1:8080");
const stdb = flag("stdb", "http://127.0.0.1:3000");
const code = flag("code", "");
const seconds = Math.max(90, Number(flag("seconds", "100")));
// R50: the window runs past the archetype wave and wave 6's clear before
// starvation — the collapse still lands, but after both beats had their
// chance. The cap bounds the two windows (one per viewport).
const starveMs = Math.max(60_000, Number(flag("starve-ms", "195000")));
const maxSeconds = Math.max(seconds, Number(flag("max-seconds", "600")));
const intervalMs = Math.max(500, Number(flag("interval-ms", "3000")));
const settleMs = Number(flag("settle-ms", "1500"));
const freshWorld = !hasFlag("no-fresh");

// The fixed local dev pair (proof.sh's): any 64-hex token claims an
// unclaimed database; the loopback claim is the dev path to the code.
const DEV_SEED_HEX =
	"a5f1c2d3e4b5968778695a4b3c2d1e0fa5f1c2d3e4b5968778695a4b3c2d1e0f";
const DEV_SYSTEM_TOKEN =
	"b3f1c2d3e4b5968778695a4b3c2d1e0fb3f1c2d3e4b5968778695a4b3c2d1e0f";

const VIEWPORTS = [
	{ name: "1512x900", width: 1512, height: 900 },
	{ name: "1920x1080", width: 1920, height: 1080 },
];

const call = async (reducer, argsList) => {
	const response = await fetch(`${stdb}/v1/database/htd/call/${reducer}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(argsList),
	});
	const text = await response.text();
	let body = null;
	try {
		body = text.length > 0 ? JSON.parse(text) : null;
	} catch {
		// A success can answer with an empty body; a refusal is JSON.
	}
	if (!response.ok) {
		throw new Error(
			`certify: ${reducer} refused (HTTP ${response.status}): ${text.slice(0, 200)}`,
		);
	}
	if (Array.isArray(body) && body[0] !== 0) {
		throw new Error(`certify: ${reducer} refused: ${JSON.stringify(body)}`);
	}
	return body;
};

/** The sim's own rows, for R50's honest reason when a beat never fired:
 *  a plan without shield-wall is the planner's choice, not the
 *  announcer's; a wave 6 clear absent from the sim is a wave that never
 *  cleared, not a missing rail row. */
const sqlRows = async (query) => {
	const response = await fetch(`${stdb}/v1/database/htd/sql`, {
		method: "POST",
		headers: { "Content-Type": "text/plain" },
		body: query,
	});
	const envelope = await response.json();
	const table = Array.isArray(envelope) ? envelope[0] : envelope;
	const columns = table.schema.elements.map((e) => e.name.some);
	return table.rows.map((row) =>
		Object.fromEntries(columns.map((name, index) => [name, row[index]])),
	);
};

/** Republishes the sim with cleared data — a fresh world, in pregame,
 *  unclaimed (027 R49: each session boots its own world). The corrected
 *  runbook: scripts/wasm-opt on PATH, HTD_SEED = the tests' dev seed.
 *  `-c=always` is one mise argument (a spaced `-c always` is swallowed). */
const freshPregameWorld = async () => {
	await execFileP(
		"mise",
		[
			"run",
			"spacetime",
			"publish",
			"-s",
			stdb,
			"--yes",
			"-c=always",
			"-p",
			join(REPO_ROOT, "htd-spacetime"),
			"htd",
		],
		{
			cwd: REPO_ROOT,
			env: {
				...process.env,
				HTD_SEED: DEV_SEED_HEX,
				PATH: `${join(REPO_ROOT, "scripts")}:${process.env.PATH ?? ""}`,
				MISE_QUIET: "1",
			},
			timeout: 300_000,
		},
	);
};

/** Join two players, place a tower each, load the boot Module — the staged
 *  pregame the plate's start button needs. */
const stageWorld = async () => {
	await call("claim_system", [DEV_SYSTEM_TOKEN]);
	await call("set_join_code", [DEV_SYSTEM_TOKEN, code]);
	await call("join", [code, "ada", ""]);
	await call("join", [code, "bo", ""]);
	await call("place_tower", [code, 1, 220, 60]);
	await call("place_tower", [code, 2, -220, -60]);
	const boot = await readFile(
		join(REPO_ROOT, "play/modules/boot.json"),
		"utf8",
	);
	await call("load_program", [code, 1, 1, boot, "boot"]);
	await call("load_program", [code, 2, 2, boot, "boot"]);
};

// ---- the PNG reader (playwright's screenshots, no dependencies) ----

/** Decodes a non-interlaced 8-bit PNG (colorType 6 RGBA or 2 RGB) into
 *  { width, height, data } with RGBA bytes. */
const pngPixels = (buffer) => {
	const view = new DataView(
		buffer.buffer,
		buffer.byteOffset,
		buffer.byteLength,
	);
	if (view.getUint32(0) !== 0x89504e47) {
		throw new Error("certify: the frame is not a PNG");
	}
	let offset = 8;
	let width = 0;
	let height = 0;
	let colorType = 6;
	const idat = [];
	while (offset < buffer.length) {
		const length = view.getUint32(offset);
		const type = buffer.toString("latin1", offset + 4, offset + 8);
		const start = offset + 8;
		if (type === "IHDR") {
			width = view.getUint32(start);
			height = view.getUint32(start + 4);
			const bitDepth = buffer[start + 8];
			colorType = buffer[start + 9];
			if (bitDepth !== 8 || buffer[start + 12] !== 0) {
				throw new Error("certify: unsupported PNG (bits/interlace)");
			}
			if (colorType !== 6 && colorType !== 2) {
				throw new Error("certify: unsupported PNG color type");
			}
		} else if (type === "IDAT") {
			idat.push(buffer.subarray(start, start + length));
		} else if (type === "IEND") {
			break;
		}
		offset = start + length + 4;
	}
	const channels = colorType === 6 ? 4 : 3;
	const stride = width * channels;
	const raw = inflateSync(Buffer.concat(idat));
	const data = new Uint8Array(width * height * 4);
	const bpp = channels;
	let position = 0;
	const prior = new Uint8Array(stride);
	const line = new Uint8Array(stride);
	for (let y = 0; y < height; y += 1) {
		const filter = raw[position];
		position += 1;
		for (let i = 0; i < stride; i += 1) {
			const rawByte = raw[position + i];
			const left = i >= bpp ? line[i - bpp] : 0;
			const up = prior[i];
			const upLeft = i >= bpp ? prior[i - bpp] : 0;
			let value;
			if (filter === 0) value = rawByte;
			else if (filter === 1) value = rawByte + left;
			else if (filter === 2) value = rawByte + up;
			else if (filter === 3) value = rawByte + ((left + up) >> 1);
			else {
				const p = left + up - upLeft;
				const pa = Math.abs(p - left);
				const pb = Math.abs(p - up);
				const pc = Math.abs(p - upLeft);
				value =
					rawByte + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft);
			}
			line[i] = value & 0xff;
		}
		position += stride;
		for (let x = 0; x < width; x += 1) {
			const source = x * channels;
			const target = (y * width + x) * 4;
			data[target] = line[source];
			data[target + 1] = line[source + 1];
			data[target + 2] = line[source + 2];
			data[target + 3] = channels === 4 ? line[source + 3] : 255;
		}
		prior.set(line);
	}
	return { width, height, data };
};

const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Counts pixels inside a crop matching a predicate over (r, g, b, lum). */
const countPixels = (img, rect, test) => {
	if (rect === null || rect.width < 2 || rect.height < 2) return 0;
	const x0 = Math.max(0, Math.floor(rect.x));
	const y0 = Math.max(0, Math.floor(rect.y));
	const x1 = Math.min(img.width, Math.ceil(rect.x + rect.width));
	const y1 = Math.min(img.height, Math.ceil(rect.y + rect.height));
	let count = 0;
	for (let y = y0; y < y1; y += 1) {
		for (let x = x0; x < x1; x += 1) {
			const at = (y * img.width + x) * 4;
			const r = img.data[at];
			const g = img.data[at + 1];
			const b = img.data[at + 2];
			if (test(r, g, b, luminance(r, g, b))) count += 1;
		}
	}
	return count;
};

/** The banner beat's pixel truth: flap plates (the surface mass) and the
 *  cascade's glyph ink inside the banner's own box. An emitted-but-blank
 *  banner shows the arena behind — no plate mass, no ink. */
const bannerPlatePixels = (img, rect) => ({
	plates: countPixels(img, rect, (_r, _g, _b, lum) => lum >= 28 && lum <= 90),
	ink: countPixels(img, rect, (_r, _g, _b, lum) => lum >= 170),
});

/** The Health read's band hues: the value text carries the band's own
 *  colour (ivory calm, amber-deep mid, danger low — DESIGN :271-272). */
const HUES = {
	ivory: [242, 228, 207],
	warn: [195, 127, 50],
	danger: [224, 106, 98],
};
const hueCount = (img, rect, [hr, hg, hb]) =>
	countPixels(
		img,
		rect,
		(r, g, b) =>
			Math.abs(r - hr) <= 30 &&
			Math.abs(g - hg) <= 30 &&
			Math.abs(b - hb) <= 30,
	);

const toNumber = (text) => {
	const value = Number(text);
	return Number.isFinite(value) ? value : null;
};

/** The per-frame DOM probe: the wave line's flap + counters, the feed's
 *  row texts, the panel fills, the band element, the rail geometry, and
 *  the crops the frame's OWN screenshot is validated against. */
const probe = (page) =>
	page.evaluate(() => {
		const texts = (selector) =>
			[...document.querySelectorAll(selector)].map(
				(el) => el.textContent?.trim() ?? "",
			);
		const rectOf = (selector) => {
			const box = document.querySelector(selector)?.getBoundingClientRect();
			return box === undefined
				? null
				: { x: box.x, y: box.y, width: box.width, height: box.height };
		};
		const waveValues = texts(".wave-value");
		const waveFlap = document.querySelector(".wave-line .flap-cell");
		const scroller = document.querySelector(".feed-scroll");
		const rows = [...document.querySelectorAll(".feed-row")];
		const firstRow = rows[0]?.getBoundingClientRect();
		const scrollBox = scroller?.getBoundingClientRect();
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
			viewerFilled: texts(
				".viewer .stat-value, .viewer-name, .viewer-kind, .viewer-owner",
			),
			inspectorFilled: texts(
				".inspector .stat-value, .inspector .stat-value-read",
			),
			pregame: document.querySelector(".pregame-plate") !== null,
			pregameLines: texts(".pregame-line"),
			// R44: the band renders bare — the element present, no contents.
			navBandChildren: document.querySelector(".navbar")?.childElementCount,
			playerChips: texts(".players-row .player-read"),
			railFollows:
				scroller != null &&
				scrollBox != null &&
				firstRow != null &&
				scroller.scrollHeight > scroller.clientHeight + 4 &&
				firstRow.top >= scrollBox.top - 1 &&
				firstRow.bottom <= scrollBox.bottom + 1,
			healthText: texts(".stats-row .stat .stat-value")[0] ?? "",
			bannerRect: rectOf(".wave-banner"),
			inspectorRect: rectOf(".inspector"),
			healthRect: rectOf(".stats-row .stat .stat-value"),
			// R50: the wave-6-clear row's own box, for pixel validation.
			wave6Rect: (() => {
				const row = [...document.querySelectorAll(".feed-row")].find((el) =>
					el
						.querySelector(".feed-text")
						?.textContent?.trim()
						.startsWith("wave 6 cleared"),
				);
				const box = row?.getBoundingClientRect();
				return box === undefined
					? null
					: { x: box.x, y: box.y, width: box.width, height: box.height };
			})(),
			wave6Cleared: [...document.querySelectorAll(".feed-row .feed-text")].some(
				(el) => el.textContent?.trim().startsWith("wave 6 cleared"),
			),
		};
	});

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
		selectionPixels: null,
		banner: [],
		bannerPixels: null,
		archetype: null,
		archetypeViews: [],
		wave6Views: [],
		archetypePixels: null,
		wave6Cleared: null,
		wave6Pixels: null,
		healthMidPixels: null,
		healthDangerPixels: null,
		deaths: null,
		railFollows: null,
	};
	const notes = [];
	const unvalidatedBanners = new Set();
	const doubledFolds = new Set();
	const bannerAttempts = new Map();
	let lastWave = "";
	let lastKills = null;
	let killsStableSince = null;
	let lastDeaths = 0;
	let lastHealth = null;
	let burstThisInterval = false;

	try {
		for (const viewport of VIEWPORTS) {
			const dir = resolve(STRIPS_DIR, viewport.name);
			await mkdir(dir, { recursive: true });
			if (freshWorld) {
				process.stdout.write(`certify[${viewport.name}]: fresh world…\n`);
				await freshPregameWorld();
				await stageWorld();
			}
			const context = await browser.newContext({
				viewport: { width: viewport.width, height: viewport.height },
				deviceScaleFactor: 1,
			});
			const page = await context.newPage();
			const url = `${base}/?url=${encodeURIComponent(base)}&code=${encodeURIComponent(code)}`;
			await page.goto(url, { waitUntil: "domcontentloaded" });
			await page.evaluate(() => document.fonts.ready);

			// The plate: the injected lines must show, the band must be bare
			// — the element present with no contents (R44/R45).
			await page.waitForSelector(".pregame-plate", { timeout: 30_000 });
			await page.waitForTimeout(settleMs);
			const pre = await probe(page);
			if (pre.navBandChildren !== 0) {
				notes.push(
					`${viewport.name}: the pregame band is not bare (children ${pre.navBandChildren}) — R44 void`,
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

			const manifest = {
				url,
				viewport: { width: viewport.width, height: viewport.height },
				intervalMs,
				startedAt: new Date().toISOString(),
				viewportName: viewport.name,
				captures: [],
				beats,
				notes,
			};

			// Frame 0: the pregame plate — then the one mutation: start.
			await page.screenshot({ path: resolve(dir, "frame-000.png") });
			manifest.captures.push({
				file: "frame-000.png",
				at: new Date().toISOString(),
				offsetMs: 0,
				phase: "pregame",
			});
			const start = page.locator(".pregame-start");
			if (await start.isEnabled()) {
				await start.click();
			} else {
				notes.push(
					`${viewport.name}: the start button was disabled — the staging failed to join two players`,
				);
				process.exitCode = 1;
			}

			// The run: frames at 3s until the collapse lands or the cap.
			const t0 = Date.now();
			const capMs = maxSeconds * 1000;
			let frameIndex = 1;
			let starved = false;
			let pixelRead = pre;
			while (true) {
				await page.waitForTimeout(intervalMs);
				const read = await probe(page);
				const at = new Date().toISOString();
				const offsetMs = frameIndex * intervalMs;
				pixelRead = read;

				// Starve the field once the combat beats have landed: the
				// towers are removed through the door (the browser's one
				// mutation is still start) and the leaks write the collapse.
				// A core death may already have cleared the field — that is
				// starved too, so a missing tower is not a harness failure.
				if (!starved && beats.kill !== null && offsetMs >= starveMs) {
					for (const [playerId, towerId] of [
						[2, 2],
						[1, 1],
					]) {
						try {
							await call("remove_tower", [code, playerId, towerId]);
						} catch {
							// Already gone.
						}
					}
					starved = true;
				}

				// The scripted selection, ~a third into the window. The shell
				// renders on its own cadence: give the click a beat, then
				// re-probe before calling the beat dead.
				if (
					beats.selection === null &&
					offsetMs >= seconds * 300 &&
					read.playerChips.length > 1
				) {
					await page.getByRole("button", { name: "modules" }).click();
					await page.locator(".modules-row").first().click();
					await page.getByRole("button", { name: "game" }).click();
					await page.waitForTimeout(600);
					pixelRead = await probe(page);
					beats.selection = { at, viewport: viewport.name };
					if (
						pixelRead.viewerFilled.length === 0 ||
						pixelRead.inspectorFilled.length === 0
					) {
						notes.push(
							`${viewport.name}: the selection never filled viewer and inspector — R48 void`,
						);
						process.exitCode = 1;
					}
				}

				// The beat probes.
				const kills = toNumber(read.kills);
				const deaths = toNumber(read.deaths);
				const health = toNumber(read.healthText);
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
				if (
					beats.refill === null &&
					read.feedRows.some((t) => t.includes("cleared"))
				) {
					beats.refill = { at, viewport: viewport.name };
				}
				if (deaths !== null && deaths >= 5 && beats.deaths === null) {
					beats.deaths = { at, viewport: viewport.name };
				}

				// The anomalies (R49: notes[], not silence).
				if (kills !== null && kills !== lastKills) {
					lastKills = kills;
					killsStableSince = Date.now();
				}
				if (
					killsStableSince !== null &&
					!starved &&
					Date.now() - killsStableSince > 30_000
				) {
					notes.push(`${viewport.name}: kills frozen at ${kills} for >30s`);
					killsStableSince = Date.now();
				}
				burstThisInterval = deaths !== null && deaths - lastDeaths >= 3;
				if (burstThisInterval) {
					notes.push(
						`${viewport.name}: death burst — ${deaths - lastDeaths} deaths in one interval`,
					);
				}
				if (deaths !== null) lastDeaths = deaths;
				if (
					burstThisInterval &&
					health !== null &&
					lastHealth !== null &&
					health > lastHealth
				) {
					notes.push(
						`${viewport.name}: health rose in a death burst (${lastHealth} → ${health})`,
					);
				}
				if (health !== null) lastHealth = health;
				for (const text of read.feedRows) {
					const cleared = text.match(/wave (\d+) cleared/);
					if (
						cleared !== null &&
						!doubledFolds.has(`${viewport.name}:${cleared[1]}`) &&
						text.indexOf(`wave ${cleared[1]} cleared`, 1) !== -1
					) {
						doubledFolds.add(`${viewport.name}:${cleared[1]}`);
						notes.push(
							`${viewport.name}: doubled wave fold — ${text.slice(0, 64)}`,
						);
					}
				}

				// The frame's OWN pixels: one screenshot, all crops. A second
				// clip screenshot could miss a banner that cleared between
				// the DOM read and the crop; the strip's frame is the truth.
				const file = `frame-${String(frameIndex).padStart(3, "0")}.png`;
				const frameShot = await page.screenshot({ path: resolve(dir, file) });
				const frameImg = pngPixels(frameShot);
				manifest.captures.push({
					file,
					at,
					offsetMs,
					wave: read.wave,
					kills: read.kills,
					deaths: read.deaths,
					time: read.time,
					health: read.healthText,
					banner: read.banner ?? null,
					selection: beats.selection !== null,
				});

				// The selection beat's pixel truth: the inspector plate filled.
				if (
					beats.selection !== null &&
					beats.selectionPixels === null &&
					beats.selection.viewport === viewport.name
				) {
					const ink = countPixels(
						frameImg,
						pixelRead.inspectorRect,
						(_r, _g, _b, lum) => lum >= 150,
					);
					if (ink >= 60) {
						beats.selectionPixels = { at, ink };
					} else {
						notes.push(
							`${viewport.name}: selection pixels missing (${ink} ink px)`,
						);
						process.exitCode = 1;
					}
				}

				// The banner beat: DOM truth AND painted flap pixels in the
				// banner's own crop. DOM truth alone no longer passes.
				const bannerRecorded =
					read.banner !== undefined &&
					!beats.banner.some(
						(b) => b.main === read.banner && b.viewport === viewport.name,
					);
				if (bannerRecorded) {
					beats.banner.push({
						at,
						viewport: viewport.name,
						main: read.banner ?? "",
						sub: read.bannerSub.join(" "),
					});
				}
				const bannerPending =
					read.banner != null &&
					read.banner !== "" &&
					(beats.bannerPixels === null ||
						beats.bannerPixels.main !== read.banner);
				if (bannerPending) {
					const attempts = (bannerAttempts.get(read.banner) ?? 0) + 1;
					bannerAttempts.set(read.banner, attempts);
					const counts = bannerPlatePixels(frameImg, read.bannerRect);
					if (counts.plates >= 300 && counts.ink >= 40) {
						if (
							beats.bannerPixels === null ||
							beats.bannerPixels.main !== read.banner
						) {
							beats.bannerPixels = {
								at,
								viewport: viewport.name,
								main: read.banner,
								...counts,
							};
						}
					} else if (attempts >= 2) {
						unvalidatedBanners.add(read.banner);
					}
				}

				// R50: the archetype's own beat — the same flap pixels, but
				// pinned to the banner that teaches the new enemy. Its
				// absence is explained from the sim's wave plans at the end
				// of the session (a plan choice, never the announcer's).
				if (
					read.banner === "new archetype: shield" &&
					!beats.archetypeViews.some((v) => v.viewport === viewport.name)
				) {
					beats.archetype ??= { at, viewport: viewport.name };
					const counts = bannerPlatePixels(frameImg, read.bannerRect);
					if (counts.plates >= 300 && counts.ink >= 40) {
						const beat = {
							at,
							viewport: viewport.name,
							...counts,
						};
						beats.archetypeViews.push(beat);
						beats.archetypePixels ??= beat;
					}
				}

				// R50: wave 6's cleared row — DOM truth AND the row's own
				// ink pixels, in the rail's viewport at rest.
				if (
					read.wave6Cleared &&
					!beats.wave6Views.some((v) => v.viewport === viewport.name)
				) {
					beats.wave6Cleared ??= { at, viewport: viewport.name };
					const ink = countPixels(
						frameImg,
						read.wave6Rect,
						(_r, _g, _b, lum) => lum >= 150,
					);
					if (ink >= 40) {
						const beat = { at, viewport: viewport.name, ink };
						beats.wave6Views.push(beat);
						beats.wave6Pixels ??= beat;
					}
				}

				// The Health band's pixel truth at the pinned thresholds
				// (027 R49: mid ≤ 85 amber-deep, danger ≤ 50).
				if (health !== null) {
					if (beats.healthMidPixels === null && health <= 85 && health > 50) {
						const rect = read.healthRect;
						const warn = hueCount(frameImg, rect, HUES.warn);
						const ivory = hueCount(frameImg, rect, HUES.ivory);
						if (warn >= 12 && ivory < warn) {
							beats.healthMidPixels = { at, health, warn };
						}
					}
					if (beats.healthDangerPixels === null && health <= 50) {
						const rect = read.healthRect;
						const danger = hueCount(frameImg, rect, HUES.danger);
						const ivory = hueCount(frameImg, rect, HUES.ivory);
						if (danger >= 12 && ivory < danger) {
							beats.healthDangerPixels = { at, health, danger };
						}
					}
				}

				// The rail's follow beat: once the rows overflow the rail, the
				// newest row must sit fully in viewport at rest.
				if (beats.railFollows === null && read.railFollows) {
					beats.railFollows = { at, viewport: viewport.name };
				}

				frameIndex += 1;
				const elapsed = Date.now() - t0;
				const collapsed =
					deaths !== null && deaths >= 5 && beats.healthDangerPixels !== null;
				if (elapsed >= capMs || (elapsed >= seconds * 1000 && collapsed)) {
					break;
				}
			}

			// R50: an unvalidated beat carries the sim's own reason. A
			// shield-wall squad that never appeared is the planner's choice;
			// a wave 6 that never cleared is a wave, not a rail defect. The
			// inverse (sim event landed, no pixels) IS a defect and fails.
			const spawns = await sqlRows("SELECT * FROM wave_spawns");
			const shieldWaves = [
				...new Set(
					spawns
						.filter((row) => String(row.squad).includes("shield"))
						.map((row) => row.wave),
				),
			];
			if (!beats.archetypeViews.some((v) => v.viewport === viewport.name)) {
				if (shieldWaves.length === 0) {
					notes.push(
						`${viewport.name}: archetype banner did not appear — the sim planned no shield-wall squad in this window`,
					);
				} else {
					notes.push(
						`${viewport.name}: shield-wall planned in wave ${shieldWaves.join("/")} but no painted archetype banner — announcer defect`,
					);
					process.exitCode = 1;
				}
			}
			const clears = await sqlRows(
				"SELECT * FROM feed WHERE kind = 'wave_clear'",
			);
			const wave6Cleared = clears.some((row) =>
				String(row.details).includes("wave: 6"),
			);
			if (!beats.wave6Views.some((v) => v.viewport === viewport.name)) {
				if (!wave6Cleared) {
					notes.push(
						`${viewport.name}: wave 6's cleared row did not appear — wave 6 never cleared in this window (last wave ${lastWave})`,
					);
				} else {
					notes.push(
						`${viewport.name}: wave 6 cleared sim-side but no in-viewport rail pixels — rail defect`,
					);
					process.exitCode = 1;
				}
			}

			await writeFile(
				resolve(dir, "manifest.json"),
				`${JSON.stringify(manifest, null, 2)}\n`,
			);
			console.log(
				`certify[${viewport.name}]: ${frameIndex} frames at ${intervalMs}ms → ${dir}`,
			);
			await context.close();
		}

		// The certification gate (R48/R49): every beat seen — and the
		// pixel-validated ones actually painted — or the run is void.
		const missing = [];
		if (beats.kill === null) missing.push("kill");
		if (beats.leak === null) missing.push("leak-or-death");
		if (beats.deaths === null) missing.push("deaths >= 5");
		if (beats.waveFold.length === 0) missing.push("wave flap fold");
		if (beats.refill === null) missing.push("refill window");
		if (beats.selection === null) missing.push("selection");
		if (beats.selectionPixels === null) missing.push("selection pixels");
		if (beats.bannerPixels === null) missing.push("banner pixels");
		if (beats.healthMidPixels === null) missing.push("health mid band pixels");
		if (beats.healthDangerPixels === null) {
			missing.push("health danger band pixels");
		}
		if (beats.railFollows === null) missing.push("rail follows newest row");
		if (missing.length > 0) {
			console.error(`certify: beats missing — ${missing.join(", ")}`);
			process.exitCode = 1;
		} else {
			console.log(
				`certify: R49 beats pixel-validated — banner "${beats.bannerPixels?.main}" (${beats.bannerPixels?.ink} ink px), selection ${beats.selectionPixels?.ink} ink px, mid band ${beats.healthMidPixels?.warn} px @ health ${beats.healthMidPixels?.health}, danger band ${beats.healthDangerPixels?.danger} px @ health ${beats.healthDangerPixels?.health}, rail followed at ${beats.railFollows?.at}`,
			);
			const describe = (views, label) =>
				`${label}: ${views.length === 0 ? "not-appearing (reason noted)" : views.map((v) => `${v.viewport} ${v.ink} ink px`).join(", ")}`;
			console.log(
				`certify: R50 beats per viewport — ${describe(beats.archetypeViews, "archetype")}; ${describe(beats.wave6Views, "wave 6 cleared")}`,
			);
		}
		for (const main of unvalidatedBanners) {
			console.log(
				`note: banner "${main}" emitted but its frames showed no painted flap pixels`,
			);
		}
		for (const note of notes) console.log(`note: ${note}`);
	} finally {
		await browser.close();
	}
};

await run();
