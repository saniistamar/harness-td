#!/usr/bin/env node
// push-program.mjs — drive the htd module through the public SpacetimeDB API,
// headless. This script is the proof the push API is agent-usable: it
// connects anonymously, reads the boot program, hot-swaps a valid program,
// and asserts the module's structured refusals (E_CYCLE, E_TOO_LARGE) leave
// the old program running.
//
// Usage:
//   node scripts/push-program.mjs [--url <base>] [--db <name>]
//        [--module <id>] [--program <file>] [--reset]
//
//   --url      spacetime base, or an htd-server /stdb prefix
//              (default http://127.0.0.1:3001)
//   --db       database name (default htd6)
//   --module   module id to push to (default: sole module row after
//              --reset, else 1)
//   --program  JSON file to push (default: built-in sweeper example)
//   --reset    call reset_world first and assert the boot state
//
// Exit 0 iff every assertion passed.

import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
// The bindings are generated from the published module schema
// (`spacetime generate --lang typescript --import-extension ts`), then the
// module-side import specifier is rewritten to the client root: Node runs the
// .ts sources directly (type stripping), and 'spacetimedb/server' is the
// in-module runtime that cannot load outside SpacetimeDB's wasm host.
import { DbConnection } from './module_bindings/index.ts';

// ---- fixtures ------------------------------------------------------------
// The known boot program (htd-spacetime src/programs.rs SPINNER): fires
// through the tower line forever. Compared JSON-normalized against the row.
const BOOT_PROGRAM = {
  version: 1,
  nodes: [
    { id: 'n1', type: 'flow.start', x: 40, y: 180 },
    { id: 'n2', type: 'flow.rotate', x: 280, y: 160, fields: { deg: 180 } },
    { id: 'n3', type: 'flow.fire', x: 520, y: 160, fields: { projectile: 'bolt' } },
    { id: 'n4', type: 'flow.wait', x: 740, y: 160, fields: { t: 10 } },
  ],
  edges: [
    { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'next' }, to: { node: 'n3', pin: 'in' } },
    { from: { node: 'n3', pin: 'next' }, to: { node: 'n4', pin: 'in' } },
  ],
};

// The built-in push program (SWEEPER): sweeps and fires bolts. Deliberately
// different from boot so the hot-swap is observable.
const DEFAULT_PROGRAM = {
  version: 1,
  nodes: [
    { id: 'n1', type: 'flow.start', x: 40, y: 180 },
    { id: 'n2', type: 'flow.rotate', x: 280, y: 160, fields: { deg: 15 } },
    { id: 'n3', type: 'flow.fire', x: 520, y: 160, fields: { projectile: 'bolt' } },
  ],
  edges: [
    { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'next' }, to: { node: 'n3', pin: 'in' } },
  ],
};

// An invalid program: a value cycle (v1 reads v2, v2 reads v1). The module
// must refuse it with E_CYCLE and keep the old program running.
const CYCLE_PROGRAM = {
  version: 1,
  nodes: [
    { id: 's1', type: 'flow.start' },
    { id: 'v1', type: 'value.add' },
    { id: 'v2', type: 'value.add' },
  ],
  edges: [
    { from: { node: 'v1', pin: 'out' }, to: { node: 'v2', pin: 'a' } },
    { from: { node: 'v2', pin: 'out' }, to: { node: 'v1', pin: 'a' } },
  ],
};

const MAX_PROGRAM_BYTES = 65536;

// ---- args ----------------------------------------------------------------

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:3001' },
    db: { type: 'string', default: 'htd6' },
    module: { type: 'string' },
    program: { type: 'string' },
    reset: { type: 'boolean', default: false },
  },
});

// A spacetime base or an htd-server /stdb prefix: normalize to a ws(s) base
// ending in '/' so the SDK joins `v1/database/<name>/subscribe` correctly.
function toWsBase(raw) {
  const u = new URL(raw);
  if (u.protocol === 'http:') u.protocol = 'ws:';
  else if (u.protocol === 'https:') u.protocol = 'wss:';
  else if (!/^wss?:$/.test(u.protocol)) {
    throw new Error(`--url must be http(s)/ws(s), got ${raw}`);
  }
  if (!u.pathname.endsWith('/')) u.pathname += '/';
  return u.toString();
}

// ---- assertions ----------------------------------------------------------

const results = [];
function record(step, expected, observed, ok) {
  results.push({ step, expected, observed, ok: !!ok });
  const mark = ok ? 'ok' : 'FAIL';
  console.log(`  [${mark}] ${step}`);
  if (!ok) {
    console.log(`         expected: ${expected}`);
    console.log(`         observed: ${observed}`);
  }
}

function summarize() {
  const width = Math.max(...results.map((r) => r.step.length), 4);
  console.log('\n=== summary ===');
  console.log(`${'step'.padEnd(width)}  expected  observed  ok`);
  for (const r of results) {
    console.log(
      `${r.step.padEnd(width)}  ${String(r.expected).slice(0, 40).padEnd(8)}  ${String(r.observed).slice(0, 40).padEnd(8)}  ${r.ok ? 'yes' : 'NO'}`
    );
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} assertions passed`);
  return failed === 0 ? 0 : 1;
}

const norm = (s) => JSON.stringify(JSON.parse(s));

// Poll until `read` returns a value passing `pred`, or throw after timeout.
async function waitFor(desc, read, pred, timeoutMs = 2000, intervalMs = 50) {
  const deadline = Date.now() + timeoutMs;
  let last;
  for (;;) {
    last = read();
    if (pred(last)) return last;
    if (Date.now() > deadline) {
      const shown = JSON.stringify(last, (_, v) => (typeof v === 'bigint' ? v.toString() : v));
      throw new Error(`timeout after ${timeoutMs}ms waiting for ${desc} (last: ${shown})`);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

// Run `call`, expect it to reject, return the rejection message.
async function refusalOf(call) {
  try {
    await call();
  } catch (e) {
    return String(e.message ?? e);
  }
  return undefined; // resolved: no refusal
}

// ---- the probe -----------------------------------------------------------

async function main() {
  const wsBase = toWsBase(values.url);
  console.log(`push-program: base=${wsBase} db=${values.db} reset=${!!values.reset}`);

  const conn = DbConnection.builder().withUri(wsBase).withDatabaseName(values.db);

  const connected = new Promise((resolve, reject) => {
    conn.onConnect((_conn, identity) => resolve(identity));
    conn.onConnectError((_ctx, err) => reject(new Error(`connect failed: ${err.message}`)));
  });
  const c = conn.build();
  try {
    const identity = await waitFor(
      'onConnect',
      () => c.identity,
      (v) => v !== undefined,
      10_000
    ).catch(() => null) ?? (await connected, c.identity);
    record('connect: anonymous identity issued', 'identity', identity?.toHexString?.() ?? String(identity), !!identity);

    // Subscribe to the module tables; wait for the initial match to apply.
    let applied = false;
    c.subscriptionBuilder()
      .onApplied(() => {
        applied = true;
      })
      .onError((ctx) => {
        throw new Error(`subscription error: ${ctx.event?.message ?? 'unknown'}`);
      })
      .subscribe([
        'SELECT * FROM worlds',
        'SELECT * FROM wave_states',
        'SELECT * FROM modules',
        'SELECT * FROM enemies',
        'SELECT * FROM projectiles',
        'SELECT * FROM beams',
      ]);
    await waitFor('subscription applied', () => applied, (v) => v, 10_000);
    record('subscribe: module tables applied', 'applied', 'applied', true);

    const world = () => {
      const rows = [...c.db.worlds];
      if (rows.length !== 1) throw new Error(`expected exactly 1 world row, got ${rows.length}`);
      return rows[0];
    };
    const moduleRow = (id) => [...c.db.modules].find((m) => m.id === id);
    const tickAdvances = async (label) => {
      const a = world().tickNo;
      await new Promise((r) => setTimeout(r, 300));
      const b = world().tickNo;
      record(label, 'tickNo increases', `${a} -> ${b}`, b > a);
    };

    // Step: --reset (call reset_world first, assert the boot state).
    if (values.reset) {
      await c.reducers.resetWorld({});
      const w = await waitFor(
        'reset_world boot state',
        () => [...c.db.worlds][0],
        // restarts is u64 -> BigInt; compare accordingly.
        (r) => r.wave === 1 && r.integrity === 100 && r.restarts === 0n
      );
      record(
        'reset_world: wave 1, integrity 100, restarts 0',
        'wave=1 integrity=100 restarts=0',
        `wave=${w.wave} integrity=${w.integrity} restarts=${w.restarts}`,
        w.wave === 1 && w.integrity === 100 && w.restarts === 0n
      );
    }

    // Pick the target module: the sole row after --reset (reset re-creates
    // the boot module under a fresh, monotonic id), else --module (default 1,
    // the init preload on a fresh world).
    const modules = [...c.db.modules];
    const targetId =
      values.module !== undefined
        ? Number(values.module)
        : values.reset
          ? modules[0]?.id
          : 1;
    const mod = moduleRow(targetId);
    record(
      `module ${targetId} exists`,
      'row present',
      mod ? `id=${mod.id}` : `no module row ${targetId} (${modules.length} rows)`,
      !!mod
    );
    if (!mod) {
      process.exitCode = summarize();
      return;
    }

    // Step: read the module's current program; assert the known boot program.
    const current = mod.programJson;
    const bootOk =
      current.length > 0 &&
      (() => {
        try {
          return norm(current) === norm(JSON.stringify(BOOT_PROGRAM));
        } catch {
          return false;
        }
      })();
    record(
      'boot program is the known spinner',
      'version 1, start->rotate(180)->fire(bolt)->wait(10)',
      current.length === 0 ? 'empty program' : `${current.slice(0, 60)}…`,
      bootOk
    );

    // Step: push a DIFFERENT valid program; hot-swap lands within ~2 s.
    const nextProgram = values.program
      ? readFileSync(values.program, 'utf8').trim()
      : JSON.stringify(DEFAULT_PROGRAM);
    const before = world().tickNo;
    await c.reducers.pushProgram({ moduleId: mod.id, programJson: nextProgram });
    const swapped = await waitFor(
      'hot-swap lands',
      () => moduleRow(mod.id),
      (m) => m.programJson === nextProgram && m.pendingJson === ''
    );
    record(
      'push valid program: hot-swap lands',
      `programJson == pushed (${nextProgram.length}B)`,
      swapped.programJson.length === nextProgram.length ? `applied (${swapped.programJson.length}B)` : 'mismatch',
      swapped.programJson === nextProgram
    );
    record('push valid program: tick kept advancing', `tickNo > ${before}`, `tickNo ${world().tickNo}`, world().tickNo > before);

    // Step: push an invalid program (value cycle); assert E_CYCLE refusal and
    // that the old program still runs.
    const cycleRefusal = await refusalOf(() =>
      c.reducers.pushProgram({ moduleId: mod.id, programJson: JSON.stringify(CYCLE_PROGRAM) })
    );
    record(
      'push value cycle: refused with E_CYCLE',
      'refusal contains E_CYCLE',
      cycleRefusal === undefined ? 'no refusal (resolved)' : cycleRefusal.slice(0, 80),
      cycleRefusal !== undefined && cycleRefusal.includes('E_CYCLE')
    );
    const afterCycle = moduleRow(mod.id);
    record(
      'cycle refusal: old program still active',
      'programJson unchanged, pending empty',
      `programJson=${afterCycle.programJson.length}B pending=${afterCycle.pendingJson.length}B`,
      afterCycle.programJson === nextProgram && afterCycle.pendingJson === ''
    );
    await tickAdvances('cycle refusal: tick kept advancing');

    // Step: push an oversized program (> 64 KiB payload); assert E_TOO_LARGE.
    const oversized = JSON.stringify({
      version: 1,
      pad: 'x'.repeat(MAX_PROGRAM_BYTES + 1),
      nodes: [],
      edges: [],
    });
    const largeRefusal = await refusalOf(() =>
      c.reducers.pushProgram({ moduleId: mod.id, programJson: oversized })
    );
    record(
      'push oversized program: refused with E_TOO_LARGE',
      `refusal contains E_TOO_LARGE (${oversized.length}B payload)`,
      largeRefusal === undefined ? 'no refusal (resolved)' : largeRefusal.slice(0, 80),
      largeRefusal !== undefined && largeRefusal.includes('E_TOO_LARGE')
    );
    const afterLarge = moduleRow(mod.id);
    record(
      'oversize refusal: old program still active',
      'programJson unchanged',
      `programJson=${afterLarge.programJson.length}B`,
      afterLarge.programJson === nextProgram
    );

    process.exitCode = summarize();
  } finally {
    c.disconnect();
  }
}

main().catch((e) => {
  console.error(`push-program: fatal: ${e.message ?? e}`);
  console.error(e.stack ?? '');
  process.exit(2);
});
