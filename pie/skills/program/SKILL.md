---
name: program
description: Author and debug harness-td turret programs. Use when writing a program JSON, reading a refusal, or comparing a program's draw against the energy pool.
---

# Programs

A module runs one program: a JSON graph of `flow.*` nodes (they execute)
and `value.*` nodes (pure reads and math), plus `weapon.*` nodes that
feed a fire or lead pin.

```json
{ "version": 1, "nodes": [{ "id": "n1", "type": "flow.start" }], "edges": [] }
```

`catalog nodes` is the live registry: every type, its energy, and its
fields. `catalog nodes <type>` prints one record. Trust the catalog over
memory.

## The rules that bite

- One flow node runs at a time. A node occupies the module for its cost in
  ticks; values are read once at entry.
- A dead-end exec pin idles one tick and restarts at `flow.start` — the
  loop idiom. Anything that must run once sits behind `flow.init` or an
  `if(tick < 1)` gate.
- `flow.move` walks the module to an absolute point over time. Movement
  is a program act; there is no move verb.
- Hot swap carries the in-flight frame by node id. Never reuse an id for a
  different type.
- Value cycles and exec self-loops are refused. Edges are typed.

## Energy

A program's draw is the sum of its nodes' catalog energy plus the record
energy of each weapon wired into a `flow.fire` or `value.lead` weapon pin
— both wired weapons draw whether the branch fires or not. The pool is
shared by every module: live programs plus staged candidates. `state`
prints `energy live/cap (+N staged)`. `E_ENERGY` is the refusal.

## Loading

```sh
htdctl load <module> my-defense.json
```

The file's basename is the label the journal carries. An accepted load
stages and swaps at the next tick; the row says `draw/cap staged`. A
refused load keeps the old program running and its row carries the codes:
`E_CYCLE`, `E_START_COUNT`, `E_MISSING_PIN`, `E_DUPLICATE_ID`,
`E_DECIDE_*`, `E_TOO_LARGE`, `E_ENERGY`. Read the code, fix the program,
load again.

## The oracle's question nodes

`decide.noul` (yes/no), `decide.choice` (one of your options), and
`decide.score` (a number in your bounds) consult the wave AI. They cost
40 ticks — ten to forty times a normal node — and one decide may pend per
module: the node stays occupied and polls until the answer hydrates or
200 occupied ticks (10 s) pass, when a hidden fallback draws and the world
flags `oracle_degraded`. `state` shows it as `mind oracle ok|degraded`
with the last answers' source and age (`jev` is a real answer,
`fallback` a timeout). `value.decision` reads the last score answer.
Write the question in `instructions`; keep the payload small — the wired
inputs serialize into it.

## Judging a program

`state` prints the last two epochs: the counters at each accepted load
(waves, kills, leaks, integrity, resource). A load that improved the run
shows it there. `journal --since <tick>` shows the world's answers
between loads — leaks, deaths, clears. The scorecard catalog is a
fixed-seed benchmark, not a live baseline; the live world is the read
that matters.
