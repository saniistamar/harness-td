import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pages = dirname(fileURLToPath(import.meta.url));
const repo = resolve(pages, "..");
const source = resolve(repo, "slides/slides");
const target = resolve(pages, "slides");
const manifest = JSON.parse(
	await readFile(resolve(pages, "decks.json"), "utf8"),
);

await rm(target, { recursive: true, force: true });

for (const deck of manifest.decks) {
	await cp(resolve(source, deck), resolve(target, deck), { recursive: true });
}

for (const file of manifest.files) {
	const destination = resolve(target, file);
	await mkdir(dirname(destination), { recursive: true });
	await cp(resolve(source, file), destination);
}
