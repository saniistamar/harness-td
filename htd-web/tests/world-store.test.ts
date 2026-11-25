import { describe, expect, it } from 'vitest';
import { WorldStore, Viewport } from '../src/state/world-store';
import { RUST } from '../src/tokens';
import type { Enemy, Module } from '../src/module_bindings/types';

let nowMs = 1000;
const clock = () => ++nowMs * 100;

function enemy(id: number, x: number, y: number, kind = 'chaser', hp = 3, spawnWave = 1): Enemy {
  return { id: BigInt(id), identity: {}, kind, x, y, hp, r: kind === 'tank' ? 14 : 10, speed: 0.6, spawnWave } as unknown as Enemy;
}

function module(id: number, x: number, y: number, mode = 'nearest'): Module {
  return {
    id,
    identity: {},
    x,
    y,
    heading: 0,
    targetMode: mode,
    programJson: '{"version":1}',
    pendingJson: '',
    frameNode: '',
    frameKey: '',
    frameTicks: 0,
    frameDeg: 0,
    frameT: 0,
    frameCond: false,
    frameProjectile: 'bolt',
    frameMode: 'nearest',
    frameTx: 0,
    frameTy: 0,
    restarting: false,
    latch: '[]',
    currentNode: '',
  } as unknown as Module;
}

function worldRow(tickNo: number, wave = 1): never {
  return {
    identity: {},
    integrity: 100,
    resource: 30,
    wave,
    highestWave: wave,
    tickNo: BigInt(tickNo),
    rngState: 1,
    nextId: 1,
    nextModuleId: 1,
    spawnInterval: 40,
    enemyHp: 3,
    enemySpeed: 0.8,
    lastTickAt: {},
    pauseSkips: 0,
    restarts: 0,
    kills: 0,
    waveKills: 0,
    waveTicksLeft: 1200,
  } as never;
}

describe('world store interpolation', () => {
  it('inserts at rest and lerps between two server states', () => {
    const store = new WorldStore({}, clock);
    store.enemyUpserted(enemy(1, 100, 0));
    nowMs = 1100; // the row that moved it
    store.enemyUpserted(enemy(1, 110, 0));
    const view = store.enemies.get(1n)!;
    expect([view.prevX, view.curX]).toEqual([100, 110]);

    // Half a tick after the update: halfway along the vector.
    const pos = WorldStore.position(view, 1, view.stamp + 25);
    expect(pos.x).toBeCloseTo(105, 5);
    expect(pos.y).toBe(0);

    // A full tick later: resting exactly on the new row.
    expect(WorldStore.position(view, 1, view.stamp + 50).x).toBeCloseTo(110, 5);
    // Clamp: alpha never runs ahead of the tick budget.
    expect(WorldStore.position(view, 1, view.stamp + 500).x).toBeCloseTo(110, 5);
  });

  it('lerps over the real server tick span (W9): dropped updates play at 1×', () => {
    const store = new WorldStore({}, clock);
    store.setWorld(worldRow(100));
    store.enemyUpserted(enemy(1, 100, 0));
    // Three ticks pass with no updates (a dropped batch), then the row lands.
    store.setWorld(worldRow(103));
    nowMs = 1100;
    store.enemyUpserted(enemy(1, 130, 0)); // 30 units over 3 ticks
    const view = store.enemies.get(1n)!;
    expect(view.spanTicks).toBe(3);

    // One server tick's worth of wall time after the update: a third of the
    // distance — not half (the old fixed-50ms window played this at 2×).
    const pos = WorldStore.position(view, 1, view.stamp + 50);
    expect(pos.x).toBeCloseTo(110, 5);
    // The full span: resting exactly on the new row.
    expect(WorldStore.position(view, 1, view.stamp + 150).x).toBeCloseTo(130, 5);
    // Clamped: never ahead of the rows.
    expect(WorldStore.position(view, 1, view.stamp + 5000).x).toBeCloseTo(130, 5);
  });

  it('rests on cur when the world is stale (paused world never drifts)', () => {
    const store = new WorldStore({}, clock);
    store.enemyUpserted(enemy(1, 0, 5));
    const view = store.enemies.get(1n)!;
    expect(WorldStore.position(view, 1, 1e12)).toEqual({ x: 0, y: 5 });
  });

  it('estimates velocity from the stored pair', () => {
    const store = new WorldStore({}, clock);
    store.enemyUpserted(enemy(2, 10, 10));
    store.enemyUpserted(enemy(2, 13, 9));
    expect(WorldStore.velocity(store.enemies.get(2n)!)).toEqual({ vx: 3, vy: -1 });
  });

  it('prunes aged effects', () => {
    const store = new WorldStore({}, clock);
    store.setLive(true);
    store.enemyUpserted(enemy(4, 1, 2));
    const view = store.enemies.get(4n)!;
    store.enemyDeleted(enemy(4, 1, 2));
    const burst = store.bursts[0];
    store.prune(Math.max(view.stamp, burst.stamp) + 10_000);
    expect(store.bursts).toHaveLength(0);
    expect(store.spawnPulses).toHaveLength(0);
  });

  it('keeps module positions strictly from rows', () => {
    const store = new WorldStore({}, clock);
    store.moduleUpserted(module(1, 200, 0));
    const view = store.modules.get(1)!;
    expect(WorldStore.position(view, 1, view.stamp + 50)).toEqual({ x: 200, y: 0 });
    // A move tick lands in rows; the view follows the row, never an intent.
    store.moduleUpserted(module(1, 190, 5));
    expect(WorldStore.position(view, 0.5, view.stamp + 25)).toEqual({ x: 195, y: 2.5 });
  });
});

describe('application-mode gating (W8)', () => {
  it('starts silent: the first subscription batch spawns no pulses or bursts', () => {
    const store = new WorldStore({}, clock);
    expect(store.live).toBe(false);
    store.enemyUpserted(enemy(1, 10, 10));
    store.enemyUpserted(enemy(2, 20, 20));
    store.enemyDeleted(enemy(1, 10, 10));
    expect(store.spawnPulses).toHaveLength(0);
    expect(store.bursts).toHaveLength(0);
    expect(store.enemies.size).toBe(1); // rows still land
  });

  it('resumed delete batches remove silently until onApplied', () => {
    const store = new WorldStore({}, clock);
    store.setLive(true);
    store.enemyUpserted(enemy(5, 30, 30));
    // A reconnect: effects silence, then the reset batch deletes rows.
    store.setLive(false);
    store.enemyDeleted(enemy(5, 30, 30));
    expect(store.bursts).toHaveLength(0);
    // Applied again: live-tick events fire — the insert pulses, the delete bursts.
    store.setLive(true);
    store.enemyUpserted(enemy(6, 40, 40));
    store.enemyDeleted(enemy(6, 40, 40));
    expect(store.bursts).toHaveLength(1);
    expect(store.spawnPulses).toHaveLength(2); // enemy 5 pulsed while live, then 6
  });
});

describe('client mirrors', () => {
  it('selects the target like ModuleReader::select', () => {
    const store = new WorldStore({}, clock);
    store.moduleUpserted(module(1, 200, 0));
    const mod = store.modules.get(1)!.row;

    // nearest to the module (200,0)
    store.enemyUpserted(enemy(1, 210, 0, 'chaser', 5));
    store.enemyUpserted(enemy(2, 100, 0, 'chaser', 1));
    expect(store.selectedTarget(mod)?.id).toBe(1n);

    // strongest = highest hp
    const strongestMod = { ...mod, targetMode: 'strongest' } as Module;
    expect(store.selectedTarget(strongestMod)?.id).toBe(1n);

    // advanced = closest to the tower
    const advancedMod = { ...mod, targetMode: 'advanced' } as Module;
    expect(store.selectedTarget(advancedMod)?.id).toBe(2n);

    // ties break on lower id
    store.enemyUpserted(enemy(3, 210, 0, 'chaser', 5));
    expect(store.selectedTarget(strongestMod)?.id).toBe(1n);
  });

  it('prices max hp from the SPAWN wave (W7), not the render wave', () => {
    const store = new WorldStore({}, clock);
    store.setWorld(worldRow(50, 5)); // the render-time wave is 5 — a decoy
    // chaser spawned in wave 1: 3 × 1.30^0 = 3; the old render-time mirror
    // would have priced 3 × 1.30^4 ≈ 8.57 — the rings lied at boundaries.
    expect(store.maxHp(enemy(1, 0, 0, 'chaser', 3, 1))).toBeCloseTo(3, 6);
    // chaser spawned in wave 2: 3 × 1.30
    expect(store.maxHp(enemy(2, 0, 0, 'chaser', 4, 2))).toBeCloseTo(3 * RUST.waveScale, 6);
    // tank spawned in wave 8: 3 × 1.30^7 × 3
    expect(store.maxHp(enemy(3, 0, 0, 'tank', 60, 8))).toBeCloseTo(3 * Math.pow(RUST.waveScale, 7) * 3, 6);
    // shield spawned in wave 8: 3 × 1.30^7 × 8 — the biggest row on the field
    expect(store.maxHp(enemy(4, 0, 0, 'shield', 150, 8))).toBeCloseTo(3 * Math.pow(RUST.waveScale, 7) * 8, 6);
    // swarm, wave 3: 3 × 1.30^2 × 0.5
    expect(store.maxHp(enemy(5, 0, 0, 'swarm', 3, 3))).toBeCloseTo(3 * Math.pow(RUST.waveScale, 2) * 0.5, 6);
  });
});

describe('viewport', () => {
  it('centers the tower and scales the arena to fit', () => {
    const vp = new Viewport();
    vp.fit(1000, 500);
    expect(vp.cx).toBe(500);
    expect(vp.cy).toBe(250);
    expect(vp.scale).toBeCloseTo(500 / (2 * (800 + 110)), 6);
    // Tower center maps to the canvas center; rim lands inside.
    expect(vp.toScreenX(0)).toBe(500);
    expect(vp.toScreenY(0)).toBe(250);
    expect(vp.toScreenX(800)).toBeLessThan(1000);
    // y-up: positive world y maps above center.
    expect(vp.toScreenY(100)).toBeLessThan(250);
    expect(vp.len(100)).toBeCloseTo(100 * vp.scale, 9);
  });

  it('round-trips screen points through world space (W12 click-to-place)', () => {
    const vp = new Viewport();
    vp.fit(1000, 500);
    const sx = vp.toScreenX(321.5);
    const sy = vp.toScreenY(-87.25);
    expect(vp.toWorldX(sx)).toBeCloseTo(321.5, 6);
    expect(vp.toWorldY(sy)).toBeCloseTo(-87.25, 6);
  });
});
