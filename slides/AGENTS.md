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
- Deck source: `slides/slides/<id>/index.tsx`; the id is the directory
  name, kebab-case.
- The entry default-exports the page array and exports `meta` as a
  literal object with `title` and `createdAt`, plus `design` and any
  other named export the deck declares.
- A deck may keep `theme.ts`, `components/`, and `pages/` beside its
  entry. The entry stays the package export.
- The package's `package.json` owns the dependencies; the repo owner
  adds them, and a deck adds none of its own.
- Deck assets live under `<deck>/assets/`, imported relatively.
- Local commands: `pnpm dev`, `pnpm build`, `pnpm preview`. No deploy
  command lives here.
- Nothing in this folder names a consumer. Where the decks are hosted
  is recorded outside this folder.

## Hard rules

Paths here are package-relative: `slides/<id>/` is
`slides/slides/<id>/` from the repo root.

- Put your deck under `slides/<kebab-case-id>/`.
- The entry is `slides/<id>/index.tsx`.
- Put deck-specific images/videos/fonts under `slides/<id>/assets/`.
- Do **not** touch `package.json`, `open-slide.config.ts`, or other
  decks; dependency changes are the repo owner's act.
- Do not add dependencies to a deck. The package's `package.json`
  owns them; use `@open-slide/core`, `react`, and the deps it
  declares.
