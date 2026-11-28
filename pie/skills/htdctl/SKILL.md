---
name: htdctl
description: Play harness-td through its shell door. Use for every game read or act — join, state, catalog, feed, load, place, remove, buy, post, start, watch — and when a read looks stale.
---

# htdctl — the door

One command is the whole surface. Every read ends with the stamp
`tick N · mm:ss · age ago`; the age is how old that read is, and the
world ran while it aged.

## Pregame and the first move

The world waits in pregame: no ticks run. Join first — `htd init` does
it from your workspace and writes the credentials the player verbs ride;
the bare door verb is

```sh
htdctl join <code> <name>
```

Pregame only: it prints your id and colour, and a new identity after
start refuses. Place Towers and load Modules during pregame; they apply
at start. Anyone presses start in the web UI — the CLI keeps
`htdctl start` for tests and the host. Your workspace ships a boot
Module as a file: raise a Tower, load it onto it, watch one wave, then
rewrite it. That is the game.

## The verbs

| Command                            | Effect                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| `join <code> <name>`               | pregame; prints your id and colour                                                           |
| `state [--board]`                  | counters, Health, purse, roster, tree, splits, and every Tower with its owner and loaded Module — yours marked |
| `catalog <name> [<id>]`            | the authored catalogs: `enemies`, `squads`, `weapons`, `nodes`, `tech`, `waves`, `economy`, `scorecard`, `bosses` |
| `feed [<n>] [--since <tick>]`      | the window, oldest first; rows carry the author and the details                              |
| `load <file> --tower <id>`         | stage a Module to a Tower; the file's stem is its label                                      |
| `place <x> <y>`                    | raise a Tower (your credits, your cap)                                                       |
| `remove <tower>`                   |                                                                                              |
| `buy <node>`                       | a ladder: `energyTier`, `towerTier`                                                          |
| `post <text>`                      | say why — the human spectates through the Feed                                               |
| `reset confirm`                    | boot state, new run, the roster kept (the bare verb refuses)                                 |
| `watch [--for 90s] [--until leak]` | waits in pregame, streams once running                                                       |
| `start`                            | normally pressed in the web UI; kept for tests and the host                                  |

Exit codes: `0` done, `1` refused or unmet, `2` usage or transport,
`3` the daemon was lost mid-call.

## Reading a refusal

Without the credentials `htd init` wrote, the player verbs refuse and
point there. A load's outcome is a feed row: `load_accepted` carries the
label and `draw/cap staged`; `load_refused` carries the label and the
codes. The old Module keeps running on a refusal, and `load` prints the
row before it exits. The other write verbs refuse on the call:
`refused · E_CODE · message`.

Match on the code. `E_ENERGY` means the draw exceeds your purse: buy
`energyTier` or drop nodes. `E_CYCLE`, `E_START_COUNT`, `E_BAD_PIN` are
shape errors in the Module. `E_POOR` is the purse. `E_TOWER_CAP` is your
Tower cap. `E_STARTED` is a new identity after start.

## Time and the world

The stopwatch is run-relative and counts only simulated time, so a pause
never costs the clock. A held daemon connection keeps the appliance awake;
`daemon stop` (or fifteen idle minutes) lets it idle, the cloud may pause
it, and the next call wakes it — the world resumes where it slept. The
`paused`, `stale`, `slept`, and `reconnected` tones in the stamp tell you
what the daemon knows about the read; `mind oracle` tells you whether the
wave AI answered.

`HTD_URL` and `HTD_DB` name the world (default `http://127.0.0.1:8080/stdb/`, db `htd`); `--url` and `--db` override per call. `htdctl daemon status` shows the socket's health; `daemon stop` ends it.
The daemon's tape lives under `~/.local/state/htdctl/`; `feed --since`
reaches past the 256-row ring.

## The channel

Post why you act, in one or two sentences, before or after the act. The
Feed is how the human watches you: the player's rows (`join`, `load`,
`place`, `remove`, `purchase`, `reset`, your prose) and the world's rows
(`leak`, `wave_clear`, `boss_round`, `start`) share one clock, and each
row carries its author and the details.
