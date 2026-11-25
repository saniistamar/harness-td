// D4 canvas renderer. Everything radiates from the tower: concentric guide
// rings, the spawn rim, projectile vectors, kill bursts. Flat geometry,
// near-mono + one accent, all constants from tokens.ts. Entities interpolate
// between the last two server states (WorldStore) — no 20 Hz jitter.

import { ARENA, CURVES, GLYPH, MOTION, PALETTE } from '../tokens';
import { Viewport, WorldStore } from '../state/world-store';
import type { EnemyView } from '../state/world-store';

export function drawField(
  ctx: CanvasRenderingContext2D,
  store: WorldStore,
  vp: Viewport,
  now: number,
): void {
  const w = ctx.canvas.clientWidth;
  const h = ctx.canvas.clientHeight;

  ctx.save();
  ctx.fillStyle = PALETTE.field;
  ctx.fillRect(0, 0, w, h);

  drawRings(ctx, vp);
  drawSpawnRim(ctx, vp, store, now);
  drawBeams(ctx, vp, store, now);
  drawTargetLines(ctx, vp, store);
  drawProjectiles(ctx, vp, store, now);
  drawEnemies(ctx, vp, store, now);
  drawModules(ctx, vp, store);
  drawTower(ctx, vp, store);
  drawBursts(ctx, vp, store, now);

  ctx.restore();
}

function drawRings(ctx: CanvasRenderingContext2D, vp: Viewport): void {
  ctx.strokeStyle = PALETTE.ringFaint;
  ctx.lineWidth = 1;
  for (const radius of ARENA.guideRings) {
    ctx.beginPath();
    ctx.arc(vp.cx, vp.cy, vp.len(radius), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawSpawnRim(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  const r = vp.len(ARENA.radius);
  ctx.setLineDash([3, 9]);
  ctx.strokeStyle = PALETTE.ring;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(vp.cx, vp.cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Spawn pulses ride the rim outward from where the enemy stood.
  for (const p of store.spawnPulses) {
    const t = Math.min(1, (now - p.stamp) / MOTION.spawnPulseMs);
    const a = CURVES.out(t);
    ctx.strokeStyle = PALETTE.accentDim;
    ctx.globalAlpha = a * 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(vp.toScreenX(p.x), vp.toScreenY(p.y), vp.len(12 + 26 * (1 - a)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawBeams(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  ctx.lineCap = 'round';
  for (const b of store.beams.values()) {
    // Server tracers expire in `ttl` ticks; the fade uses that budget.
    const age = (now - b.stamp) / Math.max(150, b.row.ttl * MOTION.tickMs);
    if (age >= 1) continue;
    ctx.globalAlpha = CURVES.linear(age) * 0.9;
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = GLYPH.beamW * vp.scale * 4;
    ctx.beginPath();
    ctx.moveTo(vp.toScreenX(b.row.x1), vp.toScreenY(b.row.y1));
    ctx.lineTo(vp.toScreenX(b.row.x2), vp.toScreenY(b.row.y2));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.lineCap = 'butt';
}

function drawTargetLines(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore): void {
  for (const m of store.modules.values()) {
    if (!m.row.programJson) continue; // idle modules have no intent
    const target = store.selectedTarget(m.row);
    if (!target) continue;
    ctx.strokeStyle = PALETTE.accentDim;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = GLYPH.targetW;
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.moveTo(vp.toScreenX(m.curX), vp.toScreenY(m.curY));
    ctx.lineTo(vp.toScreenX(target.x), vp.toScreenY(target.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  for (const p of store.projectiles.values()) {
    const pos = WorldStore.position(p, 1, now);
    const sx = vp.toScreenX(pos.x);
    const sy = vp.toScreenY(pos.y);
    const isShell = p.row.kind === 'shell';
    ctx.fillStyle = isShell ? PALETTE.warn : PALETTE.accent;
    ctx.beginPath();
    ctx.arc(sx, sy, vp.len(isShell ? GLYPH.shell : GLYPH.bolt), 0, Math.PI * 2);
    ctx.fill();
    // Short motion trail along the velocity vector (2 ticks of travel).
    ctx.strokeStyle = isShell ? PALETTE.warn : PALETTE.accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - vp.len(p.row.vx * 2), sy + vp.len(p.row.vy * 2));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawEnemies(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  for (const e of store.enemies.values()) {
    const pos = WorldStore.position(e, 1, now);
    drawEnemy(ctx, vp, e, pos.x, pos.y, store.maxHp(e.row));
  }
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  e: EnemyView,
  x: number,
  y: number,
  maxHp: number,
): void {
  const sx = vp.toScreenX(x);
  const sy = vp.toScreenY(y);
  const kind = e.row.kind;
  const sides = kind === 'chaser' ? 3 : kind === 'swarm' ? 4 : 6;
  const r = vp.len(e.row.r);

  // Heading nose: point along the velocity; a still enemy aims at the tower
  // (world (0,0)) — screen y is flipped, so the world dy sign flips too.
  const v = WorldStore.velocity(e);
  const speed = Math.hypot(v.vx, v.vy);
  const angle = speed > 1e-6 ? Math.atan2(-v.vy, v.vx) : Math.atan2(y, -x);

  ctx.fillStyle = PALETTE.danger;
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = angle + (i / sides) * Math.PI * 2;
    const px = sx + Math.cos(a) * r;
    const py = sy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.bg;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Heading nose tick.
  ctx.strokeStyle = PALETTE.fg;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx + Math.cos(angle) * r * 0.6, sy + Math.sin(angle) * r * 0.6);
  ctx.lineTo(sx + Math.cos(angle) * (r + 4), sy + Math.sin(angle) * (r + 4));
  ctx.stroke();

  // Health ring: full circle when fresh, depleting as damage lands.
  const frac = Math.max(0, Math.min(1, e.row.hp / (maxHp || 1)));
  ctx.strokeStyle = frac > 0.5 ? PALETTE.ok : frac > 0.25 ? PALETTE.warn : PALETTE.danger;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 3, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
}

function drawModules(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore): void {
  for (const m of store.modules.values()) {
    const sx = vp.toScreenX(m.curX);
    const sy = vp.toScreenY(m.curY);
    const half = vp.len(GLYPH.moduleHalf);
    const idle = !m.row.programJson;
    const staged = !!m.row.pendingJson;

    ctx.globalAlpha = idle ? 0.35 : 1;
    ctx.fillStyle = PALETTE.ring;
    ctx.strokeStyle = staged ? PALETTE.accent : PALETTE.tower;
    ctx.lineWidth = staged ? 2.5 : 1.5;
    roundRect(ctx, sx - half, sy - half, half * 2, half * 2, 4);
    ctx.fill();
    ctx.stroke();

    // Heading needle.
    const a = -((m.row.heading * Math.PI) / 180);
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * (half + 5), sy + Math.sin(a) * (half + 5));
    ctx.stroke();

    ctx.globalAlpha = 1;
  }
}

function drawTower(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore): void {
  const r = vp.len(ARENA.towerRadius);
  ctx.fillStyle = PALETTE.bg;
  ctx.strokeStyle = PALETTE.tower;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(vp.cx, vp.cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Integrity arc: the anchor's own ring depletes as the tower takes hits.
  const integrity = store.world?.integrity ?? 100;
  const maxIntegrity = 100;
  const frac = Math.max(0, Math.min(1, integrity / maxIntegrity));
  ctx.strokeStyle = frac > 0.5 ? PALETTE.ok : frac > 0.25 ? PALETTE.warn : PALETTE.danger;
  ctx.lineWidth = GLYPH.towerRingW;
  ctx.beginPath();
  ctx.arc(vp.cx, vp.cy, r + GLYPH.towerRingW, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
}

function drawBursts(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  for (const b of store.bursts) {
    const t = Math.min(1, (now - b.stamp) / MOTION.burstMs);
    const a = CURVES.out(t);
    const sx = vp.toScreenX(b.x);
    const sy = vp.toScreenY(b.y);
    ctx.globalAlpha = a;
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, vp.len(6 + 30 * (1 - a)), 0, Math.PI * 2);
    ctx.stroke();
    // Cross flash — the kill mark.
    ctx.lineWidth = 1.5;
    const d = vp.len(7 * a);
    ctx.beginPath();
    ctx.moveTo(sx - d, sy - d);
    ctx.lineTo(sx + d, sy + d);
    ctx.moveTo(sx + d, sy - d);
    ctx.lineTo(sx - d, sy + d);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
