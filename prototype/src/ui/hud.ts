import type { Runtime } from '../engine/interpreter';
import type { World } from '../engine/sim';

const CHIPS = ['tick', 'kills', 'leaks', 'enemies', 'heading', 'node', 'status'] as const;

export class Hud {
  private els = new Map<string, HTMLElement>();

  constructor(root: HTMLElement) {
    for (const key of CHIPS) {
      const chip = document.createElement('div');
      chip.className = 'chip';
      const label = document.createElement('b');
      label.textContent = key;
      const value = document.createElement('span');
      value.id = `hud-${key}`;
      chip.append(label, value);
      root.append(chip);
      this.els.set(key, value);
    }
  }

  update(world: World, rt: Runtime): void {
    const set = (k: (typeof CHIPS)[number], v: string) => {
      this.els.get(k)!.textContent = v;
    };
    set('tick', String(world.tick));
    set('kills', String(world.kills));
    set('leaks', String(world.leaks));
    set('enemies', String(world.enemies.length));
    set('heading', `${Math.round(rt.heading)}°`);
    set('node', rt.frame ? (rt.program.nodes.get(rt.frame.nodeId)?.def.label ?? '?') : 'idle');
    const status = this.els.get('status')!;
    status.textContent = rt.error ?? 'ok';
    status.style.color = rt.error ? 'var(--error)' : 'var(--ok)';
  }
}
