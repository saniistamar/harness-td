# pages — the deployed handbook

Status: current. This folder is the GitHub Pages deployment unit. The
handbook is authored once, in `slides/`; this folder stages exactly
what is published.

## Contract

- Source: `slides/slides/handbook/index.tsx`.
- Shared design tokens: `slides/slides/harness-td-pie/tokens.ts`.
- Deploy manifest: `pages/decks.json`. Only the listed decks and files
  enter the Pages build.
- `pages/build.mjs` copies the manifest entries into `pages/slides/`
  (generated, gitignored) before `open-slide build`.
- The build runs in `pages/` with `pages/node_modules`; one React; no
  other decks.
- Base: `/harness-td/`.
- Deep link: copy `pages/dist/index.html` to `pages/dist/404.html` after
  the build.
- The live sprite is independent of this deployment.

## Layout

```text
pages/
  .gitignore
  build.mjs
  decks.json
  open-slide.config.ts
  package.json
  pnpm-lock.yaml
  tsconfig.json
  README.md
  slides/               # generated at build time; ignored
  dist/                 # generated; ignored
  node_modules/         # ignored
```

## Why copy, not symlink

A symlink or a re-export leaves the deck source under `slides/`. Its
`react` and `@open-slide/core` imports then resolve from
`slides/node_modules`, while the Pages runtime resolves from
`pages/node_modules`. Two Reacts. The open-slide plugin's directory scan
may also skip a symlinked deck. Copying into `pages/slides/` puts the
source under the Pages node_modules for the build; the source stays one
file in Git, and `pages/slides/` is ignored.

## Files

`decks.json`:

```json
{
  "decks": ["handbook"],
  "files": ["harness-td-pie/tokens.ts"]
}
```

`build.mjs`:

```js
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
```

`package.json` runs the copy before dev and build:

```json
"scripts": {
  "predev": "node build.mjs",
  "dev": "open-slide dev --no-skills-check",
  "prebuild": "node build.mjs",
  "build": "open-slide build",
  "preview": "open-slide preview --port 5173"
}
```

`open-slide.config.ts`:

```ts
import type { OpenSlideConfig } from "@open-slide/core";

const openSlideConfig: OpenSlideConfig = { base: "/harness-td/" };

export default openSlideConfig;
```

## Workflow

`.github/workflows/pages.yml` runs only this folder:

- checkout, mise, node and pnpm
- `configure-pages` with `enablement: true`
- `pnpm -C pages install --frozen-lockfile`
- `pnpm -C pages build`
- copy `index.html` to `404.html`
- upload `pages/dist`, deploy with `actions/deploy-pages`

The workflow has no deck list and no staging logic. `decks.json` is the
deployment list; `pages/dist` is the artifact.

## Local check

```sh
mise exec -- pnpm -C pages install --frozen-lockfile
mise exec -- pnpm -C pages build
cp pages/dist/index.html pages/dist/404.html
mise exec -- pnpm -C pages preview
```

Then `http://localhost:5173/harness-td/s/handbook`.

## URLs

- Pages: `https://saniistamar.github.io/harness-td/`
- Deck: `https://saniistamar.github.io/harness-td/s/handbook`

## Notes

- The full `slides` build is broken: `slides/slides/data.ts` imports the
  removed `data/game/tech-tree.json`, and `harness-td-content` and
  `harness-td-game` still use it. Do not add those decks to `decks.json`
  until they are retired or repaired.
- A custom domain changes the base to `/` and adds a `CNAME`.
- The first deploy needs Pages → Source: GitHub Actions. The workflow's
  `configure-pages` can enable it.
- The hosting URL is recorded outside `slides/`; the journal entry at
  rcc carries it.
