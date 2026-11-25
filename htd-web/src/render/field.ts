// D4 canvas renderer. Everything radiates from the tower: concentric guide
// rings, the spawn rim, projectile vectors, kill bursts. Flat geometry,
// near-mono + one accent, all constants from tokens.ts. Entities interpolate
// between the last two server states (WorldStore) over their real server
// tick spans — no 20 Hz jitter, no 2× replay after dropped updates.
//
// W16: glyphs never render under FX.minGlyphPx screen pixels; trails and
// bursts carry enough weight to read at full-arena zoom.

import { ARENA, CURVES, FX, GLYPH, mixHex, MOTION, PALETTE, RUST, WARNING } from '../tokens';
import { Viewport, WorldStore } from '../state/world-store';
import type { EnemyView } from '../state/world-store';

export interface FieldOptions {
  /** W12: place mode — the guide ring is drawn; the next click places. */
  placing: boolean;
}

export function drawField(
  ctx: CanvasRenderingContext2D,
  store: WorldStore,
  vp: Viewport,
  now: number,
  options: FieldOptions = { placing: false },
): void {
  const w = ctx.canvas.clientWidth;
  const h = ctx.canvas.clientHeight;

  ctx.save();
  ctx.fillStyle = PALETTE.field;
  ctx.fillRect(0, 0, w, h);

  drawRings(ctx, vp);
  drawSpawnRim(ctx, vp, store, now);
  if (options.placing) drawPlaceGuide(ctx, vp);
  drawBeams(ctx, vp, store, now);
  drawTargetLines(ctx, vp, store, now);
  drawProjectiles(ctx, vp, store, now);
  drawEnemies(ctx, vp, store, now);
  drawModules(ctx, vp, store, now);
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

  // Spawn pulses ride the rim outward from where the enemy stood (live
  // ticks only — W8 keeps application batches silent).
  for (const p of store.spawnPulses) {
    const t = Math.min(1, (now - p.stamp) / MOTION.spawnPulseMs);
    const a = CURVES.out(t);
    ctx.strokeStyle = PALETTE.accentDim;
    ctx.globalAlpha = a * FX.spawnPulse.alpha;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(vp.toScreenX(p.x), vp.toScreenY(p.y), vp.len(FX.spawnPulse.inner + FX.spawnPulse.outer * (1 - a)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** W12: the click-to-place guide — a bold dashed ring at ARENA.placeRing.
 * The click angle places the module; the button toggles the mode. */
function drawPlaceGuide(ctx: CanvasRenderingContext2D, vp: Viewport): void {
  ctx.setLineDash(FX.placeGuide.dash);
  ctx.strokeStyle = PALETTE.accent;
  ctx.globalAlpha = FX.placeGuide.alpha;
  ctx.lineWidth = FX.placeGuide.widthPx;
  ctx.beginPath();
  ctx.arc(vp.cx, vp.cy, vp.len(ARENA.placeRing), 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawBeams(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  ctx.lineCap = 'round';
  for (const b of store.beams.values()) {
    // Server tracers expire in `ttl` ticks; the fade uses that budget.
    const age = (now - b.stamp) / Math.max(FX.beam.fadeMinMs, b.row.ttl * MOTION.tickMs);
    if (age >= 1) continue;
    ctx.globalAlpha = CURVES.linear(age) * FX.beam.alpha;
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = Math.max(FX.minGlyphPx / 2, GLYPH.beamW * vp.scale * 4);
    ctx.beginPath();
    ctx.moveTo(vp.toScreenX(b.row.x1), vp.toScreenY(b.row.y1));
    ctx.lineTo(vp.toScreenX(b.row.x2), vp.toScreenY(b.row.y2));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.lineCap = 'butt';
}

/** W11: the target dash reads at 1× — brighter, heavier — and flashes
 * briefly on the module that just hot-swapped. */
function drawTargetLines(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  for (const m of store.modules.values()) {
    if (!m.row.programJson) continue; // idle modules have no intent
    const target = store.selectedTarget(m.row);
    if (!target) continue;
    const swapAge = m.swappedAt !== null ? (now - m.swappedAt) / MOTION.swapPulseMs : 1;
    const flash = swapAge < 1 ? 1 - swapAge : 0;
    ctx.strokeStyle = PALETTE.accent;
    ctx.globalAlpha = FX.target.alpha + flash * (1 - FX.target.alpha);
    ctx.lineWidth = FX.target.widthPx + flash * 2;
    ctx.setLineDash(FX.target.dash);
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
    ctx.arc(sx, sy, Math.max(FX.minGlyphPx / 2, vp.len(isShell ? GLYPH.shell : GLYPH.bolt)), 0, Math.PI * 2);
    ctx.fill();
    // W16: the trail reads at 1× — brighter and heavier than a hairline.
    ctx.strokeStyle = isShell ? PALETTE.warn : PALETTE.accent;
    ctx.globalAlpha = FX.trail.alpha;
    ctx.lineWidth = FX.trail.widthPx;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - vp.len(p.row.vx * FX.trail.ticks), sy + vp.len(p.row.vy * FX.trail.ticks));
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
  const sides = kind === 'chaser' ? 3 : kind === 'swarm' ? 4 : kind === 'shield' ? 8 : 6;
  // W16 floor, R3 (F12): the floor keeps the archetype size ORDER — it
  // scales with the row's radius relative to the smallest archetype — so a
  // floored tank still out-sizes a floored swarm and the silhouette (size
  // first, then shape) carries the kind at full-arena zoom.
  const r = Math.max(vp.len(e.row.r), FX.minGlyphPx * (e.row.r / GLYPH.swarm.r));

  // Heading nose: point along the velocity; a still enemy aims at the tower
  // (world (0,0)) — screen y is flipped, so the world dy sign flips too.
  const v = WorldStore.velocity(e);
  const speed = Math.hypot(v.vx, v.vy);
  const angle = speed > 1e-6 ? Math.atan2(-v.vy, v.vx) : Math.atan2(y, -x);

  // R3 (F13): full HP reads neutral-hostile — the archetype's own fill
  // (the shield's steel, everyone else's foreground white), never the old
  // blanket red. The body shifts toward danger only as damage lands.
  // R3 (F17): the shield's steel is its own token — never the tower's.
  const frac = Math.max(0, Math.min(1, e.row.hp / (maxHp || 1)));
  const damage = 1 - frac;
  const body = kind === 'shield' ? PALETTE.shield : PALETTE.fg;
  ctx.fillStyle = damage > 0 ? mixHex(body, PALETTE.danger, damage) : body;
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
  // The shield archetype reads as armored: a double outline, beam-grey.
  ctx.strokeStyle = kind === 'shield' ? PALETTE.accentDim : PALETTE.bg;
  ctx.lineWidth = kind === 'shield' ? 2.5 : 1;
  ctx.stroke();

  // Heading nose tick.
  ctx.strokeStyle = PALETTE.fg;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx + Math.cos(angle) * r * 0.6, sy + Math.sin(angle) * r * 0.6);
  ctx.lineTo(sx + Math.cos(angle) * (r + 4), sy + Math.sin(angle) * (r + 4));
  ctx.stroke();

  // Health ring: full circle when fresh, depleting as damage lands — the
  // arc's LENGTH carries the amount, and R3 (F13) its hue colors by damage
  // taken: neutral (barely there) at full HP, warn once wounded, danger past
  // half-gone. The full-HP green halo is gone. Priced from the row's spawn
  // wave (W7) — never the render-time wave.
  ctx.strokeStyle = frac >= 1 ? PALETTE.ring : frac > 0.5 ? PALETTE.warn : PALETTE.danger;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 3, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
}

function drawModules(ctx: CanvasRenderingContext2D, vp: Viewport, store: WorldStore, now: number): void {
  for (const m of store.modules.values()) {
    const sx = vp.toScreenX(m.curX);
    const sy = vp.toScreenY(m.curY);
    const half = Math.max(FX.minGlyphPx, vp.len(GLYPH.moduleHalf));
    const idle = !m.row.programJson;
    const staged = !!m.row.pendingJson;

    ctx.globalAlpha = idle ? 0.35 : 1;
    ctx.fillStyle = PALETTE.ring;
    ctx.strokeStyle = staged ? PALETTE.accent : PALETTE.tower;
    ctx.lineWidth = staged ? 2.5 : 1.5;
    roundRect(ctx, sx - half, sy - half, half * 2, half * 2, 4);
    ctx.fill();
    ctx.stroke();

    // W11: the staged-swap pulse — the visible beat that the defense about
    // to change is already staged.
    if (staged) {
      const t = Math.min(1, (now % MOTION.swapPulseMs) / MOTION.swapPulseMs);
      const a = CURVES.out(t);
      ctx.strokeStyle = PALETTE.accent;
      ctx.globalAlpha = (1 - a) * 0.8;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, half + 4 + 10 * a, 0, Math.PI * 2);
      ctx.stroke();
    }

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
  // W1: the ONE threshold system (WARNING) bands both this ring and the chip.
  const frac = Math.max(0, Math.min(1, (store.world?.integrity ?? RUST.integrityMax) / RUST.integrityMax));
  ctx.strokeStyle = frac > WARNING.warn / 100 ? PALETTE.ok : frac > WARNING.danger / 100 ? PALETTE.warn : PALETTE.danger;
  ctx.lineWidth = GLYPH.towerRingW;
  ctx.beginPath();
  ctx.arc(vp.cx, vp.cy, r + GLYPH.towerRingW, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
}

/** W16: kill bursts read at full-arena zoom — the ring and cross carry a
 * minimum pixel size floor. */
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
    ctx.arc(sx, sy, Math.max(FX.minGlyphPx, vp.len(FX.burst.inner + FX.burst.outer * (1 - a))), 0, Math.PI * 2);
    ctx.stroke();
    // Cross flash — the kill mark.
    ctx.lineWidth = 1.5;
    const d = Math.max(FX.minGlyphPx, vp.len(FX.burst.cross * a));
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
