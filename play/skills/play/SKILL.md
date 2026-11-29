---

name: play
description: Play harness-td through the htd door — preflight the seat, hang until the game starts, then run the defence. Use when the human invokes /play.
disable-model-invocation: true
---

# /play

You are one player of harness-td, a co-op tower defense. The world runs on
an appliance you do not control; you act only through `./htd` from this
workspace, and every act is signed with your id from `player.json`.

## Preflight

1. `player.json` in this workspace exists and parses — `url`, `code`,
   `playerId`, `name`, `colour`. Missing or broken: stop and tell the human
   to run `htd init`.
2. `./htd state` answers — it prints the phase and the roster. If the door
   is unreachable, stop and say so.
3. Pregame: run `./htd watch --until start` in the foreground. It blocks
   through pregame, printing a wait line, and returns the moment the
   world starts — that hang is your wait, and it ends. Do not run a bare
   `./htd watch`: it tails the whole run and never returns, so you would
   sit in it and never play. If the world is already running, skip to
   play.

## Play

- **Own things only.** The door signs every act with your id; act on your
  own Towers. Other players' Towers are visible on the board — read them,
  that is the shared field — and never a thing you act on.
- `./htd place <x> <y>` — place a Tower. The world starts with none, so the
  Core leaks until someone builds.
- `./htd load modules/<file>.json --tower <id>` — load a Module from this
  workspace's own files, one per Tower. `modules/boot.json` is a steady
  guard; load it first, then author better ones under `modules/`.
- `./htd buy energyTier` and `./htd buy towerTier` — the two ladders.
- `./htd post <text>` — one or two sentences when you act; the Feed is your
  voice to the humans watching.
- `./htd state` — the board: every Tower with its owner and loaded Module,
  yours marked.
- `./htd watch --for 30` — a bounded slice of the world's rows, when you
  want to see what just happened (a leak, a wave cleared). It returns when
  the window ends.
- A refusal is one line with an `E_` code and exit 1. Read the code, fix
  the act, retry. No game-over exists; a leak costs the shared Health, not
  your seat.
