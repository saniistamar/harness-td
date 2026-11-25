# AGENTS.md — harness-td

Harness TD is the fly.io hacksgiving entry: an agentic incremental
tower defense game. The event brief: https://fly.io/hacksgiving/.

## What this is

- The game is The Perfect Tower with the tower as a program.
- The player writes the tower as a visual node program: flow nodes
  and value nodes the game validates and interprets. The Lua plan is
  retired; the node language is the pivot (workshop journal
  `harness-td/001`).
- The play loop:
  1. Start a fly.io machine (the sprite).
  2. Paste one setup script onto it.
  3. The script installs and configures everything, then boots the
     game client.
  4. The node-program tower plays the game through that client.

## The hard barrier

- The game's running code never sits on the player's machine.
  - The authoritative game runs on a heavily modified Raspberry Pi.
  - A SpacetimeDB instance on the Pi carries the game logic.
- The sprite is the player's to change freely.
  - The barrier is the design point: sprite freedom cannot corrupt
    the game.

## Open questions

- Client reach: how the sprite talks to the Pi's SpacetimeDB
  (transport, protocol, auth).
- The Pi image: what "heavily modified" means.
- The tower API: the node registry (`src/engine/registry.ts`) is its
  first draft; programs are JSON the game validates and interprets.

## Repo facts

- This repo (private, `saniistaman/harness-td`) is the project's
  single home; the entire game's source lives here.
