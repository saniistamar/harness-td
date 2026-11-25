// Program examples — ports of htd-spacetime/src/programs.rs so the editor
// loads exactly what the server ships. CLEAR is the "clear program" idiom
// from the P3 contract notes: an EMPTY program refuses, so clearing is a
// start-only program (the module idles and restarts at start each tick).

import { PROGRAM_VERSION } from './types';
import type { ProgramJson } from './types';

const SPINNER = `{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 180 },
    { "id": "n2", "type": "flow.rotate", "x": 280, "y": 160, "fields": { "deg": 180 } },
    { "id": "n3", "type": "flow.fire", "x": 520, "y": 160, "fields": { "projectile": "bolt" } },
    { "id": "n4", "type": "flow.wait", "x": 740, "y": 160, "fields": { "t": 10 } }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } }
  ]
}`;

const SWEEPER = `{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 180 },
    { "id": "n2", "type": "flow.rotate", "x": 280, "y": 160, "fields": { "deg": 15 } },
    { "id": "n3", "type": "flow.fire", "x": 520, "y": 160, "fields": { "projectile": "bolt" } }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n3", "pin": "in" } }
  ]
}`;

const GUARD = `{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.if", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 20 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 20, "fields": { "projectile": "beam" } },
    { "id": "n5", "type": "flow.if", "x": 260, "y": 300 },
    { "id": "n6", "type": "flow.rotate", "x": 500, "y": 220 },
    { "id": "n7", "type": "flow.fire", "x": 740, "y": 220, "fields": { "projectile": "shell" } },
    { "id": "n8", "type": "flow.rotate", "x": 500, "y": 420, "fields": { "deg": 20 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 560 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 620, "fields": { "b": 300 } },
    { "id": "v3", "type": "value.lt", "x": 260, "y": 720, "fields": { "b": 500 } },
    { "id": "v4", "type": "value.lead", "x": 40, "y": 800, "fields": { "projectile": "shell" } },
    { "id": "v5", "type": "value.heading", "x": 40, "y": 880 },
    { "id": "v6", "type": "value.sub", "x": 500, "y": 680 },
    { "id": "v7", "type": "value.bearing", "x": 40, "y": 960 },
    { "id": "v9", "type": "value.sub", "x": 500, "y": 900 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "true" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "next" }, "to": { "node": "n7", "pin": "in" } },
    { "from": { "node": "n7", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n5", "pin": "false" }, "to": { "node": "n8", "pin": "in" } },
    { "from": { "node": "n8", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n2", "pin": "cond" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v3", "pin": "a" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "n5", "pin": "cond" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v6", "pin": "a" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "v6", "pin": "b" } },
    { "from": { "node": "v6", "pin": "out" }, "to": { "node": "n6", "pin": "deg" } },
    { "from": { "node": "v7", "pin": "out" }, "to": { "node": "v9", "pin": "a" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "v9", "pin": "b" } },
    { "from": { "node": "v9", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } }
  ]
}`;

const SENTRY = `{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.init", "x": 260, "y": 120 },
    { "id": "n9", "type": "flow.target", "x": 500, "y": 40, "fields": { "mode": "advanced" } },
    { "id": "n6", "type": "flow.if", "x": 260, "y": 300 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 220 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 220, "fields": { "projectile": "beam" } },
    { "id": "n5", "type": "flow.rotate", "x": 500, "y": 400, "fields": { "deg": 15 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 520 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 580, "fields": { "b": 300 } },
    { "id": "v3", "type": "value.bearing", "x": 40, "y": 660 },
    { "id": "v4", "type": "value.heading", "x": 40, "y": 740 },
    { "id": "v5", "type": "value.sub", "x": 500, "y": 620 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n9", "pin": "in" } },
    { "from": { "node": "n9", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n2", "pin": "after" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n6", "pin": "cond" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "v5", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v5", "pin": "b" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } }
  ]
}`;

const HUNTER = `{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.if", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 40 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 40, "fields": { "projectile": "shell" } },
    { "id": "n5", "type": "flow.rotate", "x": 500, "y": 260, "fields": { "deg": 20 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 420 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 480, "fields": { "b": 450 } },
    { "id": "v3", "type": "value.lead", "x": 40, "y": 560, "fields": { "projectile": "shell" } },
    { "id": "v4", "type": "value.heading", "x": 40, "y": 640 },
    { "id": "v5", "type": "value.sub", "x": 500, "y": 520 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n2", "pin": "cond" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "v5", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v5", "pin": "b" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } }
  ]
}`;

const MIXED = `{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.if", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 20 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 20, "fields": { "projectile": "shell" } },
    { "id": "n5", "type": "flow.rotate", "x": 500, "y": 220 },
    { "id": "n6", "type": "flow.fire", "x": 740, "y": 220, "fields": { "projectile": "beam" } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 360 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 420, "fields": { "b": 500 } },
    { "id": "v3", "type": "value.lead", "x": 40, "y": 500, "fields": { "projectile": "shell" } },
    { "id": "v4", "type": "value.heading", "x": 40, "y": 580 },
    { "id": "v5", "type": "value.sub", "x": 500, "y": 380 },
    { "id": "v6", "type": "value.bearing", "x": 40, "y": 660 },
    { "id": "v7", "type": "value.sub", "x": 500, "y": 480 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n2", "pin": "cond" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "v5", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v5", "pin": "b" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } },
    { "from": { "node": "v6", "pin": "out" }, "to": { "node": "v7", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v7", "pin": "b" } },
    { "from": { "node": "v7", "pin": "out" }, "to": { "node": "n5", "pin": "deg" } }
  ]
}`;

const RELOCATE = `{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.init", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.move", "x": 500, "y": 40, "fields": { "x": -300, "y": 0 } },
    { "id": "n4", "type": "flow.if", "x": 260, "y": 300 },
    { "id": "n5", "type": "flow.fire", "x": 500, "y": 220, "fields": { "projectile": "beam" } },
    { "id": "n6", "type": "flow.rotate", "x": 500, "y": 400, "fields": { "deg": 20 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 520 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 580, "fields": { "b": 220 } }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n2", "pin": "after" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "true" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "false" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n4", "pin": "cond" } }
  ]
}`;

function parse(src: string): ProgramJson {
  const p = JSON.parse(src) as ProgramJson;
  if (p.version !== PROGRAM_VERSION) throw new Error(`example program has stale version ${p.version}`);
  return p;
}

/** Name → parsed program. Order = menu order (naive first, flagship last). */
export const EXAMPLES: Record<string, ProgramJson> = {
  spinner: parse(SPINNER),
  sweeper: parse(SWEEPER),
  sentry: parse(SENTRY),
  hunter: parse(HUNTER),
  mixed: parse(MIXED),
  relocate: parse(RELOCATE),
  guard: parse(GUARD),
};

/** Start-only program: the "clear program" idiom — the module idles. */
export function clearProgram(): ProgramJson {
  return {
    version: PROGRAM_VERSION,
    nodes: [{ id: 'n1', type: 'flow.start', x: 24, y: 24 }],
    edges: [],
  };
}
