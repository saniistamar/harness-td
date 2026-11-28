// A real-time frame strip for web UI work (2026-11-28). Unlike capture.mjs's
// fake-clock `--sequence`, this samples the *live* page at a fixed wall-clock
// stride so the reviewer can see the board breathe: folds, banners, flashes,
// scroll follow and any layout that drifts between states. It writes one PNG
// per frame plus a manifest with the wall-clock offsets.
//
// Usage (from htd-web, through the repo host):
//   mise exec -- pnpm run capture:timeline -- --url http://localhost:5173/ \
//     --out .impeccable/review/timeline/desktop --frames 12 --interval-ms 500
//   mise exec -- pnpm run capture:timeline -- --width 390 --height 844 \
//     --out .impeccable/review/timeline/mobile
// The dev server (or a preview of the built SPA) must already be running.

import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);

const flag = (name, fallback) => {
	const index = args.indexOf(`--${name}`);
	return index === -1 || args[index + 1] === undefined
		? fallback
		: args[index + 1];
};

const url = flag("url", "http://localhost:5173/");
const out = resolve(flag("out", ".impeccable/review/timeline"));
const frames = Math.max(1, Number(flag("frames", "12")));
const intervalMs = Math.max(50, Number(flag("interval-ms", "500")));
const width = Number(flag("width", "1512"));
const height = Number(flag("height", "900"));
const browser = await chromium.launch({
	headless: true,
	args: ["--disable-gpu"],
});
const settleMs = Math.max(0, Number(flag("settle-ms", "2000")));
const waitText = flag("wait-text", "");

try {
	const page = await browser.newPage({
		viewport: { width, height },
		deviceScaleFactor: 1,
	});
	await page.goto(url, { waitUntil: "domcontentloaded" });
	if (waitText.length > 0) {
		await page.waitForFunction(
			(text) => document.body.textContent.includes(text),
			waitText,
			{ timeout: 30_000 },
		);
	}
	await page.waitForTimeout(settleMs);
	await mkdir(out, { recursive: true });

	const manifest = {
		url,
		viewport: { width, height },
		intervalMs,
		frames,
		startedAt: new Date().toISOString(),
		captures: [],
	};
	for (let i = 0; i < frames; i += 1) {
		const at = new Date().toISOString();
		const file = `frame-${String(i).padStart(3, "0")}.png`;
		await page.screenshot({ path: resolve(out, file), fullPage: true });
		manifest.captures.push({ file, at, offsetMs: i * intervalMs });
		if (i < frames - 1) await page.waitForTimeout(intervalMs);
	}
	await writeFile(
		resolve(out, "manifest.json"),
		`${JSON.stringify(manifest, null, 2)}\n`,
	);
	console.log(`${frames} frames at ${intervalMs}ms → ${out}`);
} finally {
	await browser.close();
}
