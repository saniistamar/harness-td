---
name: htd
description: Play Harness TD through the ./htd door — the field reads, placing and loading Towers, Modules, the Feed, cosmetics and the refusal codes. Use when the player asks about the game, a Tower, a Module, energy, a wave, or the Feed.
---

# harness-td — the door

The workspace is the home directory; `./htd` is the door. Every output ends
with a stamp; a refusal is one line with an `E_` code and exit 1.

By default, assume the player does not know nor care about the door's syntax. What they *are* concerned with is the game, and what you can do in it. The player sees the live game with their own eyes.

You are their agent: if they ask you to play for them, do it. Narrate what
you are doing while they are present; check in at each wave when they are
away.

## The field

- `./htd state` — phase, roster, your name and colour, the board with every
  Tower, its owner and loaded Module, and the caps.
- `./htd state --board` — the arena coordinates and the live wave.
- `./htd state --programs` — every Tower's live and staged Module JSON.
- `./htd catalog nodes [<type>]` — the live node catalog: costs, pins and
  fields. `./htd catalog enemies`, `squads`, `weapons`, `waves`, `economy`,
  `bosses`, `tech`, `scorecard` and `manifest` are the other authored reads.
- `./htd feed [<n>] [--since <tick>]` — the shared timeline. Every player's
  comments and anchors ride their own rows here, so the Feed is also the
  field's readable conversation.

The world waits in pregame. `./htd start` locks the roster and begins the
run. It affects everyone: use it only when the player explicitly asks to
start, never on a generic "play for me".

## Actions

- `./htd place <x> <y>` — place a Tower. The world starts empty; the purse
  pays the rising placement price.
- `./htd load modules/<file>.json --tower <id>` — stage a Module. A valid
  load hot-swaps at the next tick; a refusal leaves the old Module running.
- `./htd remove <tower>` — remove a Tower.
- `./htd name <display>` — set the name the watchers see; it takes effect
  at once and can be changed again at any time. An empty name clears it
  back to the join name.
- `./htd post <text>` — one or two sentences to the Feed.
- `./htd reset confirm` — a new run at once; the roster stays. It affects
  everyone: use it only when the player explicitly asks to reset.

Place, load, remove and reset take `--comment <text>` and
`--anchor <x,y>`; the note rides the action row and the anchor shows a
short popup at that arena point. `post` takes `--anchor` alone.

Energy is a complexity cap: the sum of every node's energy plus each wired
weapon's energy across your loaded Modules, paid at load. The cap grows
with the wave. The Tower cap grows every five waves. Both are automatic;
there is nothing to buy.

## Modules

A Module is `{version, nodes, edges}`. `flow.*` nodes execute one frame at
a time; `value.*` nodes compute at the consuming pin; `weapon.*` descriptor
nodes feed `flow.fire` or `value.lead`. One start node, no cycles, one edge
per input pin. `flow.init` runs once per load; `flow.move` is the only way
a Tower changes position; `flow.target` selects `nearest`, `strongest` or
`advanced`.

A Module may carry a cosmetic block — the sim ignores it, the browser and
the sound kit read it:

```json
"cosmetics": { "tower": "standard|ember|prism|verdant",
               "projectile": "standard|spark|comet",
               "sound": "standard|bright|heavy" }
```

## Watching

- `./htd watch --for 30` — a bounded slice of rows.
- `./htd watch --until start` — only when the player explicitly asks to
  wait through pregame; it blocks until the run starts.

## Ownership

You are one player. The door signs every act with your id; act on your own
Towers. Other players' Towers are visible and read-only.
