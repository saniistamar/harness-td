// The world as the renderer sees it: row caches for every public table,
// per-entity interpolation state (prev→cur over one 50 ms tick), transient
// effects (kill bursts, spawn pulses), and the mirrors the client computes
// for display (target selection, max HP). Placement/movement authority is
// the server: positions here are ROW VALUES, never client intent.

import type { Beam, Enemy, Module, Projectile, WaveState, World } from '../module_bindings/types';
import { ARENA, MOTION } from '../tokens';

export interface Interp {
  prevX: number;
  prevY: number;
  curX: number;
  curY: number;
  /** performance.now() of the row that set curX/curY. */
  stamp: number;
}

export interface EnemyView extends Interp {
  row: Enemy;
}

export interface ProjectileView extends Interp {
  row: Projectile;
}

export interface ModuleView extends Interp {
  row: Module;
}

export interface BeamView {
  row: Beam;
  /** performance.now() of the row — drives the fade. */
  stamp: number;
}

export interface Burst {
  x: number;
  y: number;
  stamp: number;
}

export interface EffectEvents {
  /** An enemy row was deleted (died or leaked) — the renderer draws its burst. */
  onEnemyGone?(e: Enemy): void;
  /** An enemy row appeared — the renderer pulses the spawn rim. */
  onEnemySpawned?(e: Enemy): void;
}

export class WorldStore {
  world: World | null = null;
  waveState: WaveState | null = null;

  readonly enemies = new Map<bigint, EnemyView>();
  readonly projectiles = new Map<bigint, ProjectileView>();
  readonly beams = new Map<string, BeamView>();
  readonly modules = new Map<number, ModuleView>();

  /** Newest-first transient kill bursts (renderer drains aged ones). */
  bursts: Burst[] = [];
  /** Spawn pulses at the rim, newest-first. */
  spawnPulses: Burst[] = [];

  private events: EffectEvents;
  /** Wall-clock clock — injectable for tests. */
  private now: () => number;

  constructor(events: EffectEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
  }

  // ---- row intake (subscription callbacks) ----

  setWorld(w: World): void {
    this.world = w;
  }

  setWaveState(ws: WaveState): void {
    this.waveState = ws;
  }

  enemyUpserted(e: Enemy): void {
    const existing = this.enemies.get(e.id);
    const t = this.now();
    if (existing) {
      existing.prevX = existing.curX;
      existing.prevY = existing.curY;
      existing.curX = e.x;
      existing.curY = e.y;
      existing.stamp = t;
      existing.row = e;
    } else {
      this.enemies.set(e.id, { prevX: e.x, prevY: e.y, curX: e.x, curY: e.y, stamp: t, row: e });
      this.spawnPulses.push({ x: e.x, y: e.y, stamp: t });
      this.events.onEnemySpawned?.(e);
    }
  }

  enemyDeleted(e: Enemy): void {
    this.enemies.delete(e.id);
    this.bursts.push({ x: e.x, y: e.y, stamp: this.now() });
    this.events.onEnemyGone?.(e);
  }

  projectileUpserted(p: Projectile): void {
    const existing = this.projectiles.get(p.id);
    const t = this.now();
    if (existing) {
      existing.prevX = existing.curX;
      existing.prevY = existing.curY;
      existing.curX = p.x;
      existing.curY = p.y;
      existing.stamp = t;
      existing.row = p;
    } else {
      this.projectiles.set(p.id, { prevX: p.x, prevY: p.y, curX: p.x, curY: p.y, stamp: t, row: p });
    }
  }

  projectileDeleted(p: Projectile): void {
    this.projectiles.delete(p.id);
  }

  moduleUpserted(m: Module): boolean {
    const existing = this.modules.get(m.id);
    const t = this.now();
    if (existing) {
      // Position lives in the row (placement/movement clamps server-side).
      existing.prevX = existing.curX;
      existing.prevY = existing.curY;
      existing.curX = m.x;
      existing.curY = m.y;
      existing.stamp = t;
      existing.row = m;
      return false;
    }
    this.modules.set(m.id, { prevX: m.x, prevY: m.y, curX: m.x, curY: m.y, stamp: t, row: m });
    return true;
  }

  moduleDeleted(m: Module): void {
    this.modules.delete(m.id);
  }

  beamInserted(b: Beam): void {
    this.beams.set(b.id.toString(), { row: b, stamp: this.now() });
  }

  beamDeleted(b: Beam): void {
    this.beams.delete(b.id.toString());
  }

  // ---- interpolation ----

  /** Render-space position between the last two server states. alpha 0 = prev, 1 = cur. */
  static position(v: Interp, alpha: number, now: number): { x: number; y: number } {
    // A fresh row fades its lerp over one tick; a stale pair (paused world)
    // rests fully on cur so the field never drifts ahead of the rows.
    const t = Math.min(1, Math.max(0, (now - v.stamp) / MOTION.tickMs));
    const a = Math.min(alpha, t);
    return {
      x: v.prevX + (v.curX - v.prevX) * a,
      y: v.prevY + (v.curY - v.prevY) * a,
    };
  }

  /** Velocity estimate in units/tick from the stored pair (0 when still). */
  static velocity(v: Interp): { vx: number; vy: number } {
    return { vx: v.curX - v.prevX, vy: v.curY - v.prevY };
  }

  /** Drop aged transient effects. */
  prune(now: number = this.now()): void {
    this.bursts = this.bursts.filter((b) => now - b.stamp < MOTION.burstMs);
    this.spawnPulses = this.spawnPulses.filter((p) => now - p.stamp < MOTION.spawnPulseMs);
  }

  // ---- client-side mirrors (display only) ----

  /** The enemy a module's target mode resolves to — mirror of world.rs
   * `ModuleReader::select` (strongest = max hp; advanced = closest to tower;
   * nearest = closest to the module; ties break on lower id). */
  selectedTarget(module: Module): Enemy | null {
    let best: Enemy | null = null;
    for (const e of this.enemies.values()) {
      const row = e.row;
      if (!best) {
        best = row;
        continue;
      }
      if (betterTarget(module.targetMode, row, best, module.x, module.y)) best = row;
    }
    return best;
  }

  /** Full HP for a row — mirror of world.rs `hp_at` × archetype multiplier. */
  maxHp(e: Enemy): number {
    const hpMult = e.kind === 'swarm' ? 0.5 : e.kind === 'tank' ? 3.0 : 1.0;
    const wave = this.world?.wave ?? 1;
    const base = this.world?.enemyHp ?? 3.0;
    return base * Math.pow(1.15, wave - 1) * hpMult;
  }
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

/** True when `candidate` beats `best` under the mode (server tie-break: lower id). */
function betterTarget(mode: string, candidate: Enemy, best: Enemy, mx: number, my: number): boolean {
  const cd = dist(candidate.x, candidate.y, mode === 'advanced' ? 0 : mx, mode === 'advanced' ? 0 : my);
  const bd = dist(best.x, best.y, mode === 'advanced' ? 0 : mx, mode === 'advanced' ? 0 : my);
  if (mode === 'strongest') {
    if (candidate.hp !== best.hp) return candidate.hp > best.hp;
  } else {
    if (cd !== bd) return cd < bd;
  }
  return candidate.id < best.id;
}

/** World→screen transform: the arena fills the canvas, tower centered,
 * y-up like the sim's math. */
export class Viewport {
  cx = 0;
  cy = 0;
  scale = 1;

  fit(width: number, height: number): void {
    this.cx = width / 2;
    this.cy = height / 2;
    const reach = ARENA.radius + ARENA.margin;
    this.scale = Math.min(width, height) / (2 * reach);
  }

  toScreenX(x: number): number {
    return this.cx + x * this.scale;
  }

  toScreenY(y: number): number {
    return this.cy - y * this.scale;
  }

  len(units: number): number {
    return units * this.scale;
  }
}
