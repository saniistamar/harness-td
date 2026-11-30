---
name: program
description: Author and debug harness-td Tower Modules. Use when writing a Module JSON, reading a refusal, or comparing a Module's draw against your energy pool.
---

# Modules

A Tower runs one Module: a JSON graph of `flow.*` nodes (they execute)
and `value.*` nodes (pure reads and math), plus `weapon.*` nodes that
feed a fire or lead pin.

```json
{ "version": 1, "nodes": [{ "id": "n1", "type": "flow.start" }], "edges": [] }
```

`catalog nodes` is the live registry: every type, its energy, and its
fields. `catalog nodes <type>` prints one record. Trust the catalog over
memory.

## The rules that bite

- One flow node runs at a time. A node occupies the Tower for its cost in
  ticks; values are read once at entry.
- A dead-end exec pin idles one tick and restarts at `flow.start` — the
  loop idiom. Anything that must run once sits behind `flow.init` or an
  `if(tick < 1)` gate.
- `flow.move` walks the Tower to an absolute point over time. Movement
  is a Module act; there is no move verb.
- Hot swap carries the in-flight frame by node id. Never reuse an id for a
  different type.
- Value cycles and exec self-loops are refused. Edges are typed.

## Energy

A Module's draw is the sum of its nodes' catalog energy plus the record
energy of each weapon wired into a `flow.fire` or `value.lead` weapon pin
— both wired weapons draw whether the branch fires or not. The pool is
your purse, shared by every Tower you own: live Modules plus staged
candidates. `state` prints `energy live/cap (+N staged)`. `E_ENERGY` is
the refusal.

## Loading

```sh
htdctl load my-defense.json --tower 3
```

The file's stem is the label the feed carries. An accepted load
stages and swaps at the next tick; the row says `draw/cap staged`. A
refused load keeps the old Module running and its row carries the codes:
`E_CYCLE`, `E_START_COUNT`, `E_BAD_PIN`, `E_DUP_ID`,
`E_TOO_LARGE`, `E_ENERGY`. Read the code, fix the Module, load again.

## Judging a Module

`state` prints the last two epochs: the counters at each accepted load
(waves, kills, leaks, health, resource). A load that improved the run
shows it there. `feed --since <tick>` shows the world's answers
between loads — leaks, clears, boss rounds. The scorecard catalog is a
fixed-seed benchmark, not a live baseline; the live world is the read
that matters.
