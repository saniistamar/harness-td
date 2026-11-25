import type { World } from '../engine/sim';

const COLORS: Record<string, string> = {
  bolt: '#53b6f0',
  shell: '#f8961e',
  beam: '#e0aaff',
};

export function drawField(ctx: CanvasRenderingContext2D, world: World): void {
  ctx.fillStyle = '#0c1016';
  ctx.fillRect(0, 0, world.width, world.height);

  ctx.strokeStyle = '#2a3542';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, world.laneY);
  ctx.lineTo(world.width, world.laneY);
  ctx.stroke();

  // the leak line
  ctx.strokeStyle = '#e5534b';
  ctx.beginPath();
  ctx.moveTo(world.width - 8, world.laneY - 14);
  ctx.lineTo(world.width - 8, world.laneY + 14);
  ctx.stroke();

  for (const b of world.beams) {
    ctx.globalAlpha = Math.max(0, b.ttl / 6);
    ctx.strokeStyle = COLORS.beam;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  for (const e of world.enemies) {
    ctx.fillStyle = '#e5534b';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c1016';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < Math.ceil(e.hp); i++) {
      ctx.fillRect(e.x - 8 + i * 6, e.y - e.r - 8, 4, 3);
    }
  }

  for (const p of world.projectiles) {
    ctx.fillStyle = COLORS[p.kind];
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.kind === 'shell' ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const t = world.turret;
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate((world.heading * Math.PI) / 180);
  ctx.fillStyle = '#9ef01a';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
