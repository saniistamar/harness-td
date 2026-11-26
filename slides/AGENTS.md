# open-slide — Agent Guide

You are authoring **slides** in this repo. Every slide is arbitrary React code that you write.

## Package contract

This repo publishes its slides as a private package,
`@hikayatlabs/slides`; it does not deploy. A deck is one open-slide
slide directory.

Paths here are repo-relative unless marked package-relative.

- The package is `slides/package.json`: scoped name, private, and
  `exports: { "./decks/*": "./slides/*/index.tsx" }` (package-relative;
  repo-relative, the deck is `slides/slides/<id>/index.tsx`).
- Deck source: `slides/slides/<id>/index.tsx`; the id is the
  directory name, kebab-case.
- Literal `meta` with `title` and `createdAt`.
- The package's `package.json` owns the dependencies; the repo owner
  adds them, and a deck adds none of its own.
- Deck assets live under `<deck>/assets/`. The global `assets/` and
  `themes/` are local to this repo and do not travel; themes authored
  under `themes/` serve local deck work only.
- Local commands: `pnpm dev`, `pnpm build`, `pnpm preview`,
  `pnpm sync:skills`. No deploy command lives here.

## Hard rules

Paths here are package-relative: `slides/<id>/` is
`slides/slides/<id>/` from the repo root.

- Put your deck under `slides/<kebab-case-id>/`.
- The entry is `slides/<id>/index.tsx`.
- Put deck-specific images/videos/fonts under `slides/<id>/assets/`. The global `assets/` and `themes/` are local to this repo; a published deck keeps its assets inside its own directory.
- Do **not** touch `package.json`, `open-slide.config.ts`, or other decks; dependency changes are the repo owner's act.
- Do not add dependencies to a deck. The package's `package.json` owns them; use `@open-slide/core`, `react`, and the deps it declares.

## Which skill to use

- **Drafting a new deck** — use the `create-slide` skill. It walks through scoping questions, structure, and hand-off.
- **Applying inspector comments** (`@slide-comment` markers in a page) — use the `apply-comments` skill.
- **Creating or extracting a theme** — use the `create-theme` skill. Themes live as markdown under `themes/<id>.md` and are read by `create-slide` before authoring.
- **Resolving "this page" / "this element"** — when the user references the current slide or selection without naming it, consult the `current-slide` skill. It reads the dev server's `node_modules/.open-slide/current.json` to find which slide, page, and inspector-picked element they mean.
- **Writing a speech script / speaker notes** — use the framework's built-in feature: the `notes` export in the slide's `index.tsx`, index-aligned with the page array and shown in the presenter view. See the **Speaker notes** section of the `slide-authoring` skill. Never deliver a script as a markdown or text file.
- **Any other slide edit** — read the `slide-authoring` skill before writing. It is the technical reference for everything inside `slides/<id>/`: file contract, the 1920×1080 canvas, type scale, palette, layout, assets, self-review checklist, and anti-patterns. `create-slide` and `apply-comments` both defer to it for the *how*.

Keep this file short: hard rules only. All deeper guidance lives in the skills above.

## Updating skills

The skills above are managed by `@open-slide/core`. Do not edit them in place. To pull the latest versions:

```
pnpm up @open-slide/core
pnpm sync:skills
```

`pnpm dev` will also detect drift on startup and offer to sync. `pnpm sync:skills --dry-run` (via `pnpm exec open-slide sync:skills --dry-run`) previews changes without writing.
