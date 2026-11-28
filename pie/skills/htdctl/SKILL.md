---
name: htdctl
description: Play harness-td through its shell door. Use for every game read or act — state, catalog, journal, load, place, remove, buy, post, reset, watch — and when a read looks stale.
---

# htdctl — the door

One command is the whole surface. Every read ends with the stamp
`tick N · mm:ss · age ago`; the age is how old that read is, and the
world ran while it aged.

## First move

```sh
htdctl state --board
htdctl watch --until wave_clear --for 180s
```

The boot world preloads a naive sweeper east of the tower. Watch one wave
with it, then rewrite it: that is the game.

## The verbs

| Command                            | Effect                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| `state [--board]`                  | counters, energy, roster, tree, epochs, what changed since your last read                    |
| `catalog <name> [<id>]`            | `manifest`, `enemies`, `squads`, `weapons`, `nodes`, `tech`, `waves`, `economy`, `scorecard` |
| `journal [<n>] [--since <tick>]`   | the window, oldest first, tagged `you` or `world`                                            |
| `load <module> <file>`             | stage a program; the file's basename is its label                                            |
| `place <x> <y>`                    | an empty module (cost rises with the count)                                                  |
| `remove <module>`                  |                                                                                              |
| `buy <node>`                       | a tech-tree node                                                                             |
| `post <text>`                      | say why — the human spectates through the journal                                            |
| `reset confirm`                    | boot state, new run (the bare verb refuses)                                                  |
| `watch [--for 90s] [--until leak]` | follow the journal live                                                                      |

Exit codes: `0` done, `1` refused or unmet, `2` usage or transport,
`3` the daemon was lost mid-call.

## Reading a refusal

A load's outcome is a journal row: `load_accepted` carries the label and
`draw/cap staged`; `load_refused` carries the label and the codes. The
old program keeps running on a refusal, and `load` prints the row before
it exits. The other write verbs refuse on the call:
`refused · E_CODE · message`.

Match on the code. `E_ENERGY` means the draw exceeds the pool: buy the
energy tier or drop nodes. `E_CYCLE`, `E_START_COUNT`, `E_MISSING_PIN` are
shape errors in the program. `E_POOR` is the wallet. `E_MODULE_CAP` is the
roster limit.

## Time and the world

The stopwatch is run-relative and counts only simulated time, so a pause
never costs the clock. A held daemon connection keeps the appliance awake;
`daemon stop` (or fifteen idle minutes) lets it idle, the cloud may pause
it, and the next call wakes it — the world resumes where it slept. The
`paused`, `stale`, `slept`, and `reconnected` tones in the stamp tell you
what the daemon knows about the read; `mind oracle` tells you whether the
wave AI answered.

`HTD_URL` and `HTD_DB` name the world (default `http://127.0.0.1:8080/stdb/`, db `htd`); `--url` and `--db` override per call. `htdctl daemon status` shows the socket's health; `daemon stop` ends it.
daemon's tape lives under `~/.local/state/htdctl/`; `journal --since`
reaches past the module's 256-row ring.

## The channel

Post why you act, in one or two sentences, before or after the act. The
journal is how the human watches you: the player's rows (`load`,
`place`, `remove`, `purchase`, `reset`, your prose) and the world's rows
(`leak`, `tower_death`, `wave_clear`) share one clock.
