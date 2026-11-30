#!/usr/bin/env node
// Seed the player-owned files the seat expects: AGENTS.md, SEAT.md, and a
// starter site. AGENTS.md and the site are preserved once they exist; the
// host-owned SEAT.md is regenerated on every install.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const value = (name) => {
	const index = process.argv.indexOf(name);
	return index >= 0 ? process.argv[index + 1] : undefined;
};

const home = value("--home");
const name = value("--name");
const publicUrl = (value("--public-url") ?? "").replace(/\/$/, "");

if (!home || !name) {
	console.error("usage: seed.mjs --home <dir> --name <name> [--public-url <url>]");
	process.exit(2);
}

const escapeHtml = (text) =>
	text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");

const write = (path, body) => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, body, { mode: 0o644 });
};

const config = join(home, ".config", "opencode");
mkdirSync(config, { recursive: true });

write(
	join(config, "SEAT.md"),
	`# Your seat

Player: ${name}
Public page: ${publicUrl || "the URL you used to open this chat, without /agent"}

Harness TD is co-op tower defense. Place towers, load modules, keep the core
alive. Your towers are yours; other players' towers are read-only. The world
waits in pregame; start locks the roster.

Run \`./htd state\` before acting; the \`htd\` skill has the exact door.
`,
);

const preferences = join(home, "AGENTS.md");
if (!existsSync(preferences)) {
	write(
		preferences,
		`# Player preferences

- Call me ${name}.
- Default to chatty: tell me what you're doing while you work.
- Ask before start or reset.
- You may change my site and modules.
`,
	);
}

const site = join(home, "site", "index.html");
if (!existsSync(site)) {
	write(
		site,
		`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(name)} · Harness TD</title>
<style>
  html, body { height: 100%; margin: 0; }
  body {
    display: grid;
    place-items: center;
    background: #1a1210;
    color: #f2e4cf;
    font: 16px/1.6 ui-monospace, monospace;
  }
  main { max-width: 34rem; padding: 2rem; }
  .eyebrow { color: #e0a24a; letter-spacing: .16em; font-size: .75rem; }
  h1 { margin: .4rem 0 1rem; font-size: clamp(2rem, 8vw, 4rem); }
  a { color: #e0a24a; }
</style>
<main>
  <p class="eyebrow">HARNESS TD</p>
  <h1>${escapeHtml(name)}</h1>
  <p>This is my seat. The game runs on the shared screen.</p>
  <p><a href="/agent/">Open the agent</a></p>
</main>
</html>
`,
	);
}
