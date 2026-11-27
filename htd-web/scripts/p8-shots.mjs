// Throwaway capture for P8 verification: the arena showcase at the counter
// beat, the canvas showcase, and the product's stage (seeded dev boot).
// Screenshots ride the raw CDP capture (Playwright's own screenshot
// pre-wait wedges on the perpetually animating arena page; the CDP
// capture is the same pixels). Deleted after the run.
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const web = resolve(process.cwd(), "..", "htd-web");
const OUT = resolve(web, "..", "dist", "p8-captures");
await mkdir(OUT, { recursive: true });

const shot = async (page, path) => {
	const cdp = await page.context().newCDPSession(page);
	const data = await cdp.send("Page.captureScreenshot", { format: "png" });
	await writeFile(path, Buffer.from(data.data, "base64"));
	return path;
};

const showcases = await createServer({
	root: resolve(web, "showcases"),
	configFile: resolve(web, "showcases", "vite.config.ts"),
	server: { port: 5279, strictPort: true },
	logLevel: "error",
});
await showcases.listen();

const product = await createServer({
	root: web,
	server: { port: 5278, strictPort: true },
	logLevel: "error",
});
await product.listen();

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1512, height: 900 } });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));

// ---- the arena showcase at the counter beat ----
await page.goto("http://localhost:5279/arena/", { waitUntil: "domcontentloaded" });
let beatSeen = null;
for (let i = 0; i < 45; i += 1) {
	await page.waitForTimeout(1000);
	const s = await page
		.evaluate(() => ({
			beat: window.__htdArenaBeat,
			canvas: document.querySelectorAll("#arena-stage canvas").length,
		}))
		.catch((e) => ({ error: String(e).slice(0, 120) }));
	if (i % 4 === 0 || s.beat !== beatSeen) {
		console.log(`[poll ${i}s]`, JSON.stringify(s));
		beatSeen = s.beat;
	}
	if (s.beat === "counter") {
		// Let the wall walk in and the field fill toward the gate density.
		await page.waitForTimeout(6500);
		break;
	}
}
console.log("[arena shot]", await shot(page, resolve(OUT, "arena-counter.png")));
const beatNow = await page.evaluate(() => ({
	beat: window.__htdArenaBeat,
	beats: window.__htdArenaBeats?.map((b) => `${b.id}:${b.state}`).join(","),
	hostiles: document.querySelectorAll("#arena-stage canvas").length,
}));
console.log("[arena state]", JSON.stringify(beatNow));

// The death beat rides the same run: wait for the field to clear.
await page.waitForFunction(
	() => window.__htdArenaBeat === "replan" || window.__htdArenaBeat === "clear",
	null,
	{ timeout: 60000 },
);
await page.waitForTimeout(1200);
console.log("[death shot]", await shot(page, resolve(OUT, "arena-death.png")));

// ---- the canvas showcase ----
await page.goto("http://localhost:5279/canvas/", { waitUntil: "domcontentloaded" });
await page.waitForSelector(".cv-host .editor-area .node", { timeout: 20000 });
await page.waitForTimeout(1200);
console.log("[canvas shot]", await shot(page, resolve(OUT, "canvas-crops.png")));
const canvasNodes = await page.evaluate(
	() => document.querySelectorAll(".cv-host .node").length,
);
console.log("[canvas nodes]", canvasNodes);

// ---- the product's stage (the seeded dev boot) ----
await page.goto("http://localhost:5278/?perf=200", {
	waitUntil: "domcontentloaded",
});
await page.waitForSelector("#arena-stage canvas", { timeout: 30000 });
await page.waitForTimeout(9000);
console.log("[product shot]", await shot(page, resolve(OUT, "product-stage.png")));
const productState = await page.evaluate(() => ({
	world: document.querySelector(".board") !== null,
	stageCanvas: document.querySelectorAll("#arena-stage canvas").length,
}));
console.log("[product state]", JSON.stringify(productState));

await browser.close();
await showcases.close();
await product.close();
console.log("[done]", OUT);
