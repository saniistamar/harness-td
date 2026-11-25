import { compileProgram, createRuntime, createWorld, leadBearing, makeHost, nearestEnemy, stepSim, tickRuntime } from '../engine';
import type { ProjectileKind } from '../engine/sim';
import type { ProgramJson, WorldReader } from '../engine/types';

// The headless scoring core, shared by the CLI and the test suite.

export const SITUATIONS: Record<string, { spawnEvery: number; enemyHp: number; enemySpeed: number }> = {
  stream: { spawnEvery: 40, enemyHp: 3, enemySpeed: 1.2 },
  rush: { spawnEvery: 20, enemyHp: 3, enemySpeed: 1.8 },
  tanks: { spawnEvery: 30, enemyHp: 8, enemySpeed: 1.0 },
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Row {
  program: string;
  situation: string;
  ticks: number;
  spawned: number;
  killed: number;
  leaked: number;
  error: string | null;
  shots: number;
  hits: number;
  firstKillTick: number | null;
}

export function runScenario(
  programName: string,
  program: ProgramJson,
  situationName: string,
  ticks: number,
  seed: number,
): Row {
  const sit = SITUATIONS[situationName];
  if (!sit) throw new Error(`unknown situation: ${situationName}`);
  const world = createWorld();
  Object.assign(world, sit);
  const rng = mulberry32(seed);
  const compiled = compileProgram(program);
  if (!compiled.ok) {
    throw new Error(`${programName} does not compile: ${compiled.errors.map((e) => e.message).join('; ')}`);
  }
  const rt = createRuntime(compiled.program);
  const host = makeHost(world);
  const reader: WorldReader = {
    heading: () => rt.heading,
    bearing: () => {
      const e = nearestEnemy(world);
      if (!e) return rt.heading;
      const deg = (Math.atan2(e.y - world.turret.y, e.x - world.turret.x) * 180) / Math.PI;
      return ((deg % 360) + 360) % 360;
    },
    leadBearing: (projectile) => leadBearing(world, projectile as ProjectileKind, rt.heading),
    distance: () => {
      const e = nearestEnemy(world);
      return e ? Math.hypot(e.x - world.turret.x, e.y - world.turret.y) : Infinity;
    },
    count: () => world.enemies.length,
    tick: () => world.tick,
    random: (min, max) => {
      const lo = Math.min(min, max);
      const hi = Math.max(min, max);
      return lo + rng() * (hi - lo);
    },
  };
  for (let i = 0; i < ticks; i++) {
    tickRuntime(rt, reader, host);
    stepSim(world, rt.heading);
  }
  const shots = Object.values(world.stats.shots).reduce((a, b) => a + b, 0);
  const hits = Object.values(world.stats.hits).reduce((a, b) => a + b, 0);
  return {
    program: programName,
    situation: situationName,
    ticks,
    spawned: world.kills + world.leaks + world.enemies.length,
    killed: world.kills,
    leaked: world.leaks,
    error: rt.error,
    shots,
    hits,
    firstKillTick: world.stats.firstKillTick,
  };
}
