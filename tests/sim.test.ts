import { describe, expect, it } from 'vitest';
import { createWorld, leadBearing, spawnProjectile, stepSim } from '../src/engine';

describe('world sim', () => {
  it('spawns enemies onto the lane and counts leaks', () => {
    const world = createWorld();
    stepSim(world, 0);
    expect(world.enemies.length).toBe(1);
    expect(world.enemies[0].y).toBe(world.laneY);
    for (let i = 0; i < 899; i++) stepSim(world, 0);
    expect(world.tick).toBe(900);
    expect(world.leaks).toBeGreaterThan(0);
  });

  it('lets bolts kill a stationary enemy (3 × 1 damage)', () => {
    const world = createWorld();
    world.enemySpeed = 0;
    world.spawnTimer = 10 ** 9;
    world.enemies.push({ id: 999, x: 480, y: 300, hp: 3, r: 10 });
    for (let i = 0; i < 3; i++) spawnProjectile(world, 'bolt', 90); // straight down
    for (let i = 0; i < 25; i++) stepSim(world, 90);
    expect(world.kills).toBe(1);
    expect(world.projectiles.length).toBe(0);
  });

  it('lets a shell splash kill two close enemies', () => {
    const world = createWorld();
    world.enemySpeed = 0;
    world.spawnTimer = 10 ** 9;
    world.enemies.push({ id: 1, x: 480, y: 300, hp: 3, r: 10 });
    world.enemies.push({ id: 2, x: 486, y: 300, hp: 3, r: 10 });
    spawnProjectile(world, 'shell', 90);
    for (let i = 0; i < 45; i++) stepSim(world, 90);
    expect(world.kills).toBe(2);
  });

  it('fires a beam instantly, within its range only', () => {
    const world = createWorld();
    world.enemySpeed = 0;
    world.spawnTimer = 10 ** 9;
    const near = { id: 1, x: 480, y: 300, hp: 3, r: 10 }; // 160 units away
    const far = { id: 2, x: 480, y: 400, hp: 3, r: 10 }; // 260 units away
    world.enemies.push(near, far);
    spawnProjectile(world, 'beam', 90);
    stepSim(world, 90);
    expect(near.hp).toBe(1);
    expect(far.hp).toBe(3);
    expect(world.beams.length).toBe(1);
    spawnProjectile(world, 'beam', 90);
    stepSim(world, 90);
    expect(world.kills).toBe(1); // near died
    expect(world.enemies).toEqual([far]);
  });

  it('solves the intercept for a +x mover', () => {
    const world = createWorld();
    world.spawnTimer = 10 ** 9;
    world.enemies.push({ id: 1, x: 600, y: 340, hp: 3, r: 10 });
    // rel=(120,200), enemy v=1.2 (+x), shell s=5 → intercept t≈54.5 ticks,
    // aim at (≈665, 340) → bearing ≈ 47.2°, well ahead of the direct 59°.
    expect(leadBearing(world, 'shell', 0)).toBeCloseTo(47.16, 1);
    expect(leadBearing(world, 'beam', 0)).toBeCloseTo(59.0, 1); // instant, no lead
  });

  it('counts shots, hits and the first kill tick', () => {
    const world = createWorld();
    world.enemySpeed = 0;
    world.spawnTimer = 10 ** 9;
    world.enemies.push({ id: 999, x: 480, y: 300, hp: 3, r: 10 });
    for (let i = 0; i < 3; i++) spawnProjectile(world, 'bolt', 90);
    for (let i = 0; i < 25; i++) stepSim(world, 90);
    expect(world.stats.shots.bolt).toBe(3);
    expect(world.stats.hits.bolt).toBe(3);
    expect(world.kills).toBe(1);
    expect(world.stats.firstKillTick).not.toBeNull();
  });
});
