import { Editor } from '../editor/editor';
import { Hud } from './hud';
import { drawField } from './field';
import { NODE_TYPES } from '../engine/registry';
import {
  compileProgram,
  createRuntime,
  currentNode,
  createWorld,
  hotSwap,
  makeHost,
  nearestEnemy,
  resetRuntime,
  stepSim,
  tickRuntime,
  leadBearing as simLeadBearing,
} from '../engine';
import type { ProjectileKind } from '../engine/sim';
import type { WorldReader } from '../engine/types';
import { EXAMPLES } from '../examples';

const TICK_MS = 50; // 20 ticks per second at 1×

export function bootApp(root: HTMLElement): void {
  root.innerHTML = `
    <aside class="palette" id="palette"></aside>
    <div id="editor"></div>
    <section class="play">
      <div class="hud" id="hud"></div>
      <canvas id="field" width="960" height="540"></canvas>
      <div class="controls" id="controls"></div>
    </section>`;

  const world = createWorld();
  const host = makeHost(world);
  const compiled = compileProgram(EXAMPLES.guard);
  if (!compiled.ok) {
    throw new Error(`example guard failed to compile: ${compiled.errors.map((e) => e.message).join('; ')}`);
  }
  const rt = createRuntime(compiled.program);

  // The world as the value nodes see it.
  const reader: WorldReader = {
    heading: () => rt.heading,
    bearing: () => {
      const e = nearestEnemy(world);
      if (!e) return rt.heading;
      const deg = (Math.atan2(e.y - world.turret.y, e.x - world.turret.x) * 180) / Math.PI;
      return ((deg % 360) + 360) % 360;
    },
    leadBearing: (projectile) => simLeadBearing(world, projectile as ProjectileKind, rt.heading),
    distance: () => {
      const e = nearestEnemy(world);
      return e ? Math.hypot(e.x - world.turret.x, e.y - world.turret.y) : Infinity;
    },
    count: () => world.enemies.length,
    tick: () => world.tick,
    random: (min, max) => {
      const lo = Math.min(min, max);
      const hi = Math.max(min, max);
      return Math.random() * (hi - lo) + lo;
    },
  };

  const editorEl = root.querySelector<HTMLElement>('#editor')!;
  const editor = new Editor(editorEl);
  // Live editing: every valid edit hot-swaps into the running turret; an
  // invalid edit is refused by the compiler and the old program keeps running.
  editor.onChange = (p) => {
    const r = compileProgram(p);
    if (r.ok) {
      hotSwap(rt, r.program);
      editor.setStatus([]);
    } else {
      editor.setStatus(r.errors);
    }
  };
  editor.loadProgram(EXAMPLES.guard);

  const palette = root.querySelector<HTMLElement>('#palette')!;
  for (const group of ['flow', 'value'] as const) {
    const h = document.createElement('h3');
    h.textContent = group;
    palette.append(h);
    for (const t of NODE_TYPES.filter((t) => t.group === group)) {
      const b = document.createElement('button');
      b.textContent = t.label;
      b.addEventListener('click', () => editor.addNode(t.key));
      palette.append(b);
    }
  }

  const hud = new Hud(root.querySelector<HTMLElement>('#hud')!);
  const canvas = root.querySelector<HTMLCanvasElement>('#field')!;
  const ctx = canvas.getContext('2d')!;
  const controls = root.querySelector<HTMLElement>('#controls')!;

  const button = (label: string, fn: (ev: MouseEvent) => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', (ev) => fn(ev));
    controls.append(b);
    return b;
  };

  let paused = false;
  let speed = 1;
  const pauseBtn = button('pause', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'resume' : 'pause';
  });
  button('speed: 1×', (ev) => {
    speed = speed === 1 ? 4 : 1;
    (ev.currentTarget as HTMLButtonElement).textContent = `speed: ${speed}×`;
  });
  button('reset sim', () => {
    Object.assign(world, createWorld());
    resetRuntime(rt);
  });
  for (const [name, prog] of Object.entries(EXAMPLES)) {
    button(`load: ${name}`, () => editor.loadProgram(prog));
  }
  button('save json', () => {
    const blob = new Blob([JSON.stringify(editor.getProgram(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'turret-program.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.style.display = 'none';
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      editor.loadProgram(JSON.parse(await f.text()));
    } catch {
      editor.setStatus([{ message: 'file is not valid JSON' }]);
    }
    file.value = '';
  });
  controls.append(file);
  button('load json', () => file.click());

  let last = performance.now();
  let acc = 0;
  const frame = (now: number) => {
    acc += Math.min(200, now - last) * speed;
    last = now;
    let steps = 0;
    while (!paused && acc >= TICK_MS && steps < 12) {
      acc -= TICK_MS;
      tickRuntime(rt, reader, host);
      stepSim(world, rt.heading);
      steps++;
    }
    if (steps >= 12) acc = 0;
    drawField(ctx, world);
    hud.update(world, rt);
    editor.setHighlight(currentNode(rt));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
