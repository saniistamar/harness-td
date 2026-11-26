// The Board's capture run (008 P7.4): next.html at the two rig viewports,
// plus the arrival and the composite scenarios. The script serves the dev
// build (`next.html` is not a build input — the production build still
// emits index.html only), drives real Chromium, and writes the captures to
// the siege's capture directory beside the briefs.
//
// Sequencing (the brief's fact to carry): the composite capture names
// `?perf=200`, whose seeding module lands in P8.4 (D2's one exception — it
// writes through the handlers' apply path in a production-excluded
// module). Until that seed lands, `?perf=200` renders the plain world, and
// the same holds for the arrival scenario (a mid-Surge world at wave ≥ 9
// with a prior restart needs the seed). Both scenarios therefore wait a
// bounded time for their state and capture whatever the honest face shows
// either way — the script never fails on the missing seed, and the captures
// become real the day P8.4 lands.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
// htd-web/scripts → the clone root → projects/ → the workshop root → the
// siege's capture directory beside the briefs.
const CAPTURES_DIR = resolve(
	here,
	"../../../../.agents/work/htd-fold/captures",
);

/** The scenarios wait this long for world state that only the P8.4 seed can
 *  produce; the honest face captures regardless. */
const SEED_WAIT_MS = 8_000;
/** The settle after load: fonts, the boot folds, the plate's ending. */
const SETTLE_MS = 1_500;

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

const run = async () => {
	await mkdir(CAPTURES_DIR, { recursive: true });
	const { server, port } = await serve();
	const base = `http://localhost:${port}`;
	const browser = await chromium.launch();
	const notes = [];

	try {
		const page = await browser.newPage({ viewport: DESKTOP });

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
		await page.goto(`${base}/next.html`, { waitUntil: "load" });
		await page.evaluate(() => document.fonts.ready);
		await page.waitForSelector(".board", { timeout: 15_000 });
		await page.waitForTimeout(SETTLE_MS);
		await page.screenshot({
			path: resolve(CAPTURES_DIR, "spectate-desktop.png"),
		});
		const spectateLive = !(await cannotReach());
		if (!spectateLive) {
			notes.push(
				"spectate: no world stack — the cannot-reach face; the live face needs the loopback stack or the P8.4 seed",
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
		// The banner is attribute-named (the cascade splits per letter; the
		// wave cell is attribute-only), so the probe reads the aria-label —
		// textContent never carries it. Guarded: the face captures either
		// way, and the note says which world it saw.
		const arrived =
			spectateLive &&
			(await page
				.waitForSelector('[aria-label="wave 9"]', { timeout: SEED_WAIT_MS })
				.then(() => true)
				.catch(() => false));
		if (!arrived) {
			notes.push(
				spectateLive
					? "arrival: connected but no live world reached wave 9 — the seed lands in P8.4"
					: "arrival: no connection at all — the cannot-reach face captured; a live stack (loopback or the P8.4 seed) is needed",
			);
		}
		await page.waitForTimeout(SETTLE_MS);
		await page.screenshot({
			path: resolve(CAPTURES_DIR, "arrival-desktop.png"),
		});

		// ---- the composite: a banner fold during ?perf=200 ----
		// The banner selector is the real check (the static board label
		// would match any text probe). Guarded: the perf field seeds in
		// P8.4, and the note tells "no seed yet" from "no connection".
		await page.goto(`${base}/next.html?perf=200`, { waitUntil: "load" });
		await page.evaluate(() => document.fonts.ready);
		const folded =
			spectateLive &&
			(await page
				.waitForSelector(".wave-banner.banner-show", { timeout: SEED_WAIT_MS })
				.then(() => true)
				.catch(() => false));
		if (!folded) {
			notes.push(
				spectateLive
					? "composite: world live but no banner fold during ?perf=200 — the perf seed lands in P8.4"
					: "composite: no connection at all — plain cannot-reach face; ?perf=200 seeds in P8.4",
			);
		}
		await page.waitForTimeout(SETTLE_MS);
		await page.screenshot({
			path: resolve(CAPTURES_DIR, "composite-banner-perf.png"),
		});

		await browser.close();
		const manifest = {
			capturedAt: new Date().toISOString(),
			viewports: { desktop: DESKTOP, mobile: MOBILE },
			captures: [
				"spectate-desktop.png",
				"spectate-mobile.png",
				"arrival-desktop.png",
				"composite-banner-perf.png",
			],
			notes,
		};
		await writeFile(
			resolve(CAPTURES_DIR, "manifest.json"),
			`${JSON.stringify(manifest, null, "\t")}\n`,
		);
		console.log(`captures → ${CAPTURES_DIR}`);
		for (const note of notes) console.log(`note: ${note}`);
	} finally {
		await browser.close().catch(() => {});
		await server.close();
	}
};

await run();
