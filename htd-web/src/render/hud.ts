// HUD chips: wave, tower integrity, resource, highest wave — plus the
// connection line and the refusal toast. Text updates are cheap; the toast
// rides MOTION.toastMs.

import { MOTION } from '../tokens';
import type { Refusal } from '../net/refusals';

const CHIPS = ['wave', 'integrity', 'resource', 'highest'] as const;
type Chip = (typeof CHIPS)[number];

export class Hud {
  private values = new Map<Chip, HTMLElement>();
  private statusEl: HTMLElement;
  private toastEl: HTMLElement;
  private toastTimer: number | null = null;
  private last: Record<Chip, string> = { wave: '', integrity: '', resource: '', highest: '' };

  constructor(root: HTMLElement, toastRoot: HTMLElement) {
    for (const key of CHIPS) {
      const chip = document.createElement('div');
      chip.className = 'chip';
      const label = document.createElement('b');
      label.textContent = key;
      const value = document.createElement('span');
      value.dataset.hud = key;
      chip.append(label, value);
      root.append(chip);
      this.values.set(key, value);
    }
    this.statusEl = document.createElement('div');
    this.statusEl.className = 'chip conn';
    root.append(this.statusEl);

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'refusal-surface';
    this.toastEl.setAttribute('role', 'alert');
    toastRoot.append(this.toastEl);
  }

  setChip(key: Chip, text: string): void {
    if (this.last[key] === text) return;
    this.last[key] = text;
    this.values.get(key)!.textContent = text;
  }

  update(wave: number, integrity: number, resource: number, highest: number): void {
    this.setChip('wave', String(wave));
    this.setChip('integrity', `${Math.round(integrity)}`);
    this.setChip('resource', `${Math.floor(resource)}`);
    this.setChip('highest', String(highest));
    const warn = integrity <= MOTION.integrityWarn;
    this.values.get('integrity')!.classList.toggle('warn', warn);
  }

  setConnection(text: string, ok: boolean): void {
    this.statusEl.textContent = text;
    this.statusEl.style.color = ok ? 'var(--ok)' : 'var(--warn)';
  }

  showRefusals(refusals: Refusal[]): void {
    this.toastEl.textContent = '';
    for (const r of refusals) {
      const line = document.createElement('div');
      line.className = 'refusal-line';
      const badge = document.createElement('span');
      badge.className = 'refusal-code';
      badge.textContent = r.code;
      const text = document.createElement('span');
      text.textContent = r.node ? `${r.text} (${r.node})` : r.text;
      line.append(badge, text);
      this.toastEl.append(line);
    }
    this.toastEl.classList.add('show');
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
      this.toastTimer = null;
    }, MOTION.toastMs);
  }
}

/** D7: the executing-node highlight rides the subscription but is SAMPLED —
 * ~5 Hz display refresh, not per-tick flicker. Returns the interval handle. */
export function sampleHighlight(
  read: () => string | null,
  apply: (id: string | null) => void,
  intervalMs = MOTION.highlightMs,
): number {
  let last: string | null = null;
  return window.setInterval(() => {
    const cur = read();
    if (cur !== last) {
      last = cur;
      apply(cur);
    }
  }, intervalMs);
}
