# Editor playground

A dedicated Foldkit app around the real node editor in `../src/editor`. It
exists so the editor can be run, touched, and broken in isolation — no
SpacetimeDB connection, no world, no shell, no push path.

```sh
pnpm dev:editor      # http://localhost:5174
pnpm build:editor
pnpm preview:editor
```

The app mounts the same `Editor`, `Library`, `validate`, node registry, and
shipped examples the main client uses. It does not copy or reimplement the
editor.

## The bench

- **live props** — wave number drives the move-charge badge; the executing-node
  picker drives the green node outline.
- **rail** — simulates the shell's five editor statuses: live, pending,
  issues, idle, danger. Edits land at pending; invalid drafts show their
  validation issues and block the calm states.
- **draft** — node/edge/byte counts, the current validation issues, and the
  raw program JSON.
- **shelf** — add nodes, load shipped examples, save to and load from
  `localStorage`.

There is no server, so a valid edit stays at `pending` until the rail buttons
simulate an answer. That is deliberate: the playground exercises the editor,
not the module.
