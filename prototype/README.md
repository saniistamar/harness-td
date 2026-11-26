# harness-td — turret programs

First-pass prototype of the turret scripting engine: a visual node
language where one turret plays a lane defense by itself. The program
is data — plain JSON the game validates and interprets. No waves, no
progression: the field is a test rig for the language.

![stack](https://img.shields.io/badge/runtime-browser%20%2B%20vite-blue)

## Run

```sh
mise exec -- pnpm install
mise exec -- pnpm test      # engine suite
mise exec -- pnpm run dev   # http://localhost:5173
mise exec -- pnpm run build
```

## The language

A program is a graph of two node kinds. Flow nodes execute; value
nodes are pure functions.

### Flow nodes

| Node     | Ticks   | Inputs                                  | Exec out        |
| -------- | ------- | --------------------------------------- | --------------- |
| `start`  | 0       | —                                       | `next`          |
| `rotate` | 6       | `deg` (literal or wire)                 | `next`          |
| `fire`   | 4       | field `type`: `bolt` / `shell` / `beam` | `next`          |
| `wait`   | its `t` | `t` (literal or wire)                   | `next`          |
| `if`     | 1       | `cond` (literal or wire)                | `true`, `false` |

### Value nodes

Pure reads and math, evaluated on demand: `constant`, `turret
heading`, `enemy bearing`, `enemy lead` (intercept bearing for a
chosen projectile — solves the shot so programs don't need trig),
`enemy distance`, `enemy count`, `sim tick`, `random(min,max)`,
`+ − × ÷ mod`, `< > =`, `and or not`. Angles are degrees, `0` = east,
clockwise. Every value input accepts a typed literal **or** a wire —
a wire overrides the literal.

### Projectiles

| Type    | Damage | Behavior                        |
| ------- | ------ | ------------------------------- |
| `bolt`  | 1      | fast, single hit                |
| `shell` | 3      | slow, 45-unit splash            |
| `beam`  | 2      | instant hitscan, 220-unit range |

### Semantics

- One flow node runs at a time. A node with cost `c` occupies the
  turret for `c` ticks; on completion its effect lands and flow moves
  on in the same tick.
- Value inputs are read **once, at node entry**; the node completes
  with what it captured. An in-flight `rotate` ignores later edits to
  its wiring.
- A dead-end exec pin idles the turret one tick, then the program
  restarts at `start`. That is the loop construct.
- **Init-gate idiom:** anything that must run exactly once (like
  squaring up to the lane with `rotate(90)`) sits behind
  `if(tick < 1)` — a dead-end loop would re-run it every cycle.
- Unwired value inputs read `0` / `false`.
- Edges are typed (`exec` / `number` / `bool`). An exec out pin takes
  at most one wire; value inputs take at most one; exec inputs
  converge freely. Value cycles and exec self-loops are rejected.

### Hot swap

Programs are immutable data plus a tiny frame (current node, ticks
left, captured inputs). Edits compile in the editor; a valid program
hot-swaps at the next tick, carrying the in-flight frame by node
identity (same id, same type). If the node vanished or changed type,
the program restarts at `start`. An invalid program is refused and
the old one keeps running.

## Program JSON

```json
{
	"version": 1,
	"nodes": [
		{
			"id": "n1",
			"type": "flow.rotate",
			"x": 0,
			"y": 0,
			"fields": { "deg": 180 }
		}
	],
	"edges": [
		{
			"from": { "node": "n1", "pin": "next" },
			"to": { "node": "n2", "pin": "in" }
		}
	]
}
```

Node ids are stable across edits — hot swap maps the running frame by
id, so never reuse ids. `fields` holds literal pin values (`deg`,
`t`, `cond`) and node fields (`projectile`, `value`).

## The harness

`pnpm run sim` scores every example across three situations
(`stream` / `rush` / `tanks`: spawn rate, HP, speed), 3000 ticks,
deterministic seed:

```sh
mise exec -- pnpm run sim -- --program=guard --situation=rush
```

```
 program situation  spawn  kill  leak  leak%  shots  hits  acc%  1st kill
   guard    stream     75    69     0     0%    248    69   28%       119
   guard      rush    150   139     0     0%    438   189   43%       103
   guard     tanks    100    87     0     0%    487   328   67%       149
  sentry    stream     75    65     0     0%    598   130   22%       406
  ...
```

The scorecard is pinned as tests (`tests/harness.test.ts`): the
language is only whole while programs like `guard` and `sentry` hold
the lane.

## Examples

| Program   | Idea                                                            | Verdict                                                      |
| --------- | --------------------------------------------------------------- | ------------------------------------------------------------ |
| `guard`   | beam inside 220, lead-aimed shells inside 500, sweep when empty | 0 leaks everywhere — the flagship                            |
| `sentry`  | one gated beam straight down the lane                           | 0 leaks, slowest first kill                                  |
| `hunter`  | lead-aimed shells inside 450, else sweep                        | aces stream/tanks, collapses under `rush` swarms (69% leaks) |
| `sweeper` | continuous bolt sweep                                           | connects 24–32%, kills nothing — 1 damage chips 3 hp         |
| `spinner` | fires horizontally                                              | 0% — its bolts never cross the lane                          |

The examples are typed constants in `src/examples.ts`, compile-checked
and score-checked by the test suite.

## Map

| Path           | Holds                                                              |
| -------------- | ------------------------------------------------------------------ |
| `src/engine/`  | Registry, compiler, interpreter, sim — DOM-free, headless-testable |
| `src/editor/`  | The graph editor (plain DOM + SVG, zero deps)                      |
| `src/ui/`      | Field renderer, HUD, app shell, fixed-timestep loop                |
| `src/harness/` | Headless scenario scorer (`pnpm run sim`)                          |
| `tests/`       | Vitest suite over the engine + program scorecard                   |
