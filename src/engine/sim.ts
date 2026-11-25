import type { TurretHost } from './types';

// A deliberately small world: enemies walk one lane, the turret shoots them.
// No waves, no progression, no lives — the point is exercising the language.

export type ProjectileKind = 'bolt' | 'shell' | 'beam';

export interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  r: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: Exclude<ProjectileKind, 'beam'>;
  dmg: number;
  splash: number;
  ttl: number;
}

export interface BeamFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  ttl: number;
}

export interface World {
  tick: number;
  width: number;
  height: number;
  laneY: number;
  turret: { x: number; y: number };
  heading: number;
  enemies: Enemy[];
  projectiles: Projectile[];
  beams: BeamFx[];
  kills: number;
  leaks: number;
  spawnTimer: number;
  spawnEvery: number;
  enemySpeed: number;
  enemyHp: number;
  nextId: number;
  stats: WorldStats;
}

export interface WorldStats {
  shots: Record<string, number>;
  hits: Record<string, number>;
  firstKillTick: number | null;
}

interface ProjectileSpec {
  speed: number;
  dmg: number;
  splash: number;
  r: number;
  ttl: number;
}

export const PROJECTILES: Record<ProjectileKind, ProjectileSpec & { range?: number; width?: number }> = {
  bolt: { speed: 9, dmg: 1, splash: 0, r: 4, ttl: 240 },
  shell: { speed: 5, dmg: 3, splash: 45, r: 6, ttl: 240 },
  beam: { speed: 0, dmg: 2, splash: 0, r: 0, ttl: 0, range: 220, width: 12 },
};

export function createWorld(): World {
  return {
    tick: 0,
    width: 960,
    height: 540,
    laneY: 320,
    turret: { x: 480, y: 140 },
    heading: 0,
    enemies: [],
    projectiles: [],
    beams: [],
    kills: 0,
    leaks: 0,
    spawnTimer: 1,
    spawnEvery: 40,
    enemySpeed: 1.2,
    enemyHp: 3,
    nextId: 1,
    stats: { shots: { bolt: 0, shell: 0, beam: 0 }, hits: { bolt: 0, shell: 0, beam: 0 }, firstKillTick: null },
  };
}

export function makeHost(world: World): TurretHost {
  return {
    spawn(kind: string, headingDeg: number) {
      spawnProjectile(world, kind as ProjectileKind, headingDeg);
    },
  };
}

function beamHit(world: World, headingDeg: number): Enemy | null {
  const rad = (headingDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const spec = PROJECTILES.beam;
  let best: Enemy | null = null;
  let bestT = Infinity;
  for (const e of world.enemies) {
    const ex = e.x - world.turret.x;
    const ey = e.y - world.turret.y;
    const t = ex * dx + ey * dy;
    const perp = Math.abs(ex * dy - ey * dx);
    if (t > 0 && t <= spec.range! + e.r && perp <= spec.width! + e.r && t < bestT) {
      best = e;
      bestT = t;
    }
  }
  return best;
}

export function spawnProjectile(world: World, kind: ProjectileKind, headingDeg: number): void {
  const spec = PROJECTILES[kind];
  const rad = (headingDeg * Math.PI) / 180;
  world.stats.shots[kind]++;
  if (kind === 'beam') {
    const hit = beamHit(world, headingDeg);
    const range = spec.range!;
    const end = hit
      ? Math.hypot(hit.x - world.turret.x, hit.y - world.turret.y)
      : range;
    world.beams.push({
      x1: world.turret.x,
      y1: world.turret.y,
      x2: world.turret.x + Math.cos(rad) * end,
      y2: world.turret.y + Math.sin(rad) * end,
      ttl: 6,
    });
    if (hit) damage(world, hit, spec.dmg, kind);
    return;
  }
  world.projectiles.push({
    id: world.nextId++,
    x: world.turret.x,
    y: world.turret.y,
    vx: Math.cos(rad) * spec.speed,
    vy: Math.sin(rad) * spec.speed,
    kind,
    dmg: spec.dmg,
    splash: spec.splash,
    ttl: spec.ttl,
  });
}

function damage(world: World, e: Enemy, dmg: number, kind: string): void {
  world.stats.hits[kind]++;
  e.hp -= dmg;
  if (e.hp <= 0) {
    world.kills++;
    world.stats.firstKillTick ??= world.tick;
    world.enemies.splice(world.enemies.indexOf(e), 1);
  }
}

export function stepSim(world: World, heading: number): void {
  world.tick++;
  world.heading = heading;

  if (--world.spawnTimer <= 0) {
    world.spawnTimer = world.spawnEvery;
    world.enemies.push({ id: world.nextId++, x: -20, y: world.laneY, hp: world.enemyHp, r: 10 });
  }

  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    e.x += world.enemySpeed;
    if (e.x > world.width + 20) {
      world.leaks++;
      world.enemies.splice(i, 1);
    }
  }

  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.ttl--;
    if (p.ttl <= 0 || p.x < -40 || p.x > world.width + 40 || p.y < -40 || p.y > world.height + 40) {
      world.projectiles.splice(i, 1);
      continue;
    }
    const hit = world.enemies.find((e) => Math.hypot(e.x - p.x, e.y - p.y) <= e.r + PROJECTILES[p.kind].r);
    if (!hit) continue;
    if (p.splash > 0) {
      for (let j = world.enemies.length - 1; j >= 0; j--) {
        const e = world.enemies[j];
        if (Math.hypot(e.x - p.x, e.y - p.y) <= p.splash + e.r) damage(world, e, p.dmg, p.kind);
      }
    } else {
      damage(world, hit, p.dmg, p.kind);
    }
    world.projectiles.splice(i, 1);
  }

  for (let i = world.beams.length - 1; i >= 0; i--) {
    if (--world.beams[i].ttl <= 0) world.beams.splice(i, 1);
  }
}

/** Nearest enemy to the turret, or null. */
export function nearestEnemy(world: World): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - world.turret.x, e.y - world.turret.y);
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

/**
 * Bearing to intercept the nearest enemy with the given projectile, assuming
 * constant enemy velocity; the current heading when the world is empty or the
 * shot cannot reach. Beams are instant, so they lead not at all.
 */
export function leadBearing(world: World, projectile: ProjectileKind, headingDeg: number): number {
  const e = nearestEnemy(world);
  if (!e) return headingDeg;
  const deg = (rad: number) => ((rad * 180) / Math.PI + 360) % 360;
  const rel = { x: e.x - world.turret.x, y: e.y - world.turret.y };
  const direct = () => deg(Math.atan2(rel.y, rel.x));
  if (projectile === 'beam') return direct();
  const v = world.enemySpeed; // enemies walk +x only
  const s = PROJECTILES[projectile].speed;
  // |rel + v·t| = s·t  →  (v² − s²)t² + 2(rel·v)t + |rel|² = 0
  const a = v * v - s * s;
  const b = 2 * rel.x * v;
  const c = rel.x * rel.x + rel.y * rel.y;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return direct();
  const sq = Math.sqrt(disc);
  const t = [-b + sq, -b - sq]
    .map((n) => n / (2 * a))
    .filter((t) => Number.isFinite(t) && t > 0)
    .sort((x, y) => x - y)[0];
  if (t === undefined) return direct();
  return deg(Math.atan2(rel.y, rel.x + v * t));
}
