import { chromium } from "playwright";
import { resolve } from "node:path";
import { createServer } from "vite";

const web = resolve(process.cwd(), "..", "htd-web");
const showcases = await createServer({
	root: resolve(web, "showcases"),
	configFile: resolve(web, "showcases", "vite.config.ts"),
	server: { port: 5285, strictPort: true },
	logLevel: "error",
});
await showcases.listen();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1512, height: 900 } });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));
page.on("console", (m) => {
	if (m.type() === "error") console.log("[console]", m.text().slice(0, 300));
});
await page.goto("http://localhost:5285/arena/", { waitUntil: "domcontentloaded" });
for (let i = 0; i < 18; i += 1) {
	await page.waitForTimeout(2000);
	const s = await page.evaluate(() => {
		const dbg = window.__htdDbg;
		const w = dbg.db.store.getRow("worlds", "world");
		return {
			beat: window.__htdArenaBeat,
			worldTick: w?.tickNo,
			integrity: w?.integrity,
			wave: w?.wave,
			enemyIds: dbg.db.store.getRowIds("enemies").slice(0, 8),
			enemyCount: dbg.db.store.getRowIds("enemies").length,
			motion: dbg.db.store.getRowIds("motion").length,
			events: dbg.db.store.getRowIds("events").length,
			journal: dbg.db.store.getRowIds("journal").length,
			failedBursts: dbg.handlers.failedBursts(),
		};
	});
	console.log(`[t${((i + 1) * 2.5).toFixed(1)}s]`, JSON.stringify(s));
}
await browser.close();
await showcases.close();
