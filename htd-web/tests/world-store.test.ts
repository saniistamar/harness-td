import { describe, expect, it } from 'vitest';
import { WorldStore, Viewport } from '../src/state/world-store';
import type { Enemy, Module } from '../src/module_bindings/types';

let nowMs = 1000;
const clock = () => ++nowMs * 100;

function enemy(id: number, x: number, y: number, kind = 'chaser', hp = 3): Enemy {
  return { id: BigInt(id), identity: {}, kind, x, y, hp, r: kind === 'tank' ? 14 : 10, speed: 0.6 } as unknown as Enemy;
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

  it('spawns a kill burst on enemy delete', () => {
    const store = new WorldStore({}, clock);
    store.enemyUpserted(enemy(3, 50, 60));
    store.enemyDeleted(enemy(3, 50, 60));
    expect(store.enemies.has(3n)).toBe(false);
    expect(store.bursts).toEqual([{ x: 50, y: 60, stamp: store.bursts[0].stamp }]);
    expect(store.bursts).toHaveLength(1);
  });

  it('prunes aged effects', () => {
    const store = new WorldStore({}, clock);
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

  it('mirrors max hp from wave scaling and archetype', () => {
    const store = new WorldStore({}, clock);
    store.setWorld({
      identity: {},
      integrity: 100,
      resource: 30,
      wave: 3,
      highestWave: 3,
      tickNo: 0,
      rngState: 1,
      nextId: 1,
      nextModuleId: 1,
      spawnInterval: 40,
      enemyHp: 3,
      enemySpeed: 0.6,
      lastTickAt: {},
      pauseSkips: 0,
      restarts: 0,
    } as never);
    // chaser at wave 3: 3 * 1.15^2 * 1 = 3.9675; tank: ×3; swarm: ×0.5
    expect(store.maxHp(enemy(1, 0, 0, 'chaser'))).toBeCloseTo(3 * 1.15 * 1.15, 6);
    expect(store.maxHp(enemy(2, 0, 0, 'tank'))).toBeCloseTo(3 * 1.15 * 1.15 * 3, 6);
    expect(store.maxHp(enemy(3, 0, 0, 'swarm'))).toBeCloseTo(3 * 1.15 * 1.15 * 0.5, 6);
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
});
