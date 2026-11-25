// HUD chips: wave, integrity, resource, kills (lifetime), income/min
// (rolling 30 s), highest wave, restarts — plus the wave-timer bar, the
// connection line, the W10 event grammar (wave banner, archetype debut,
// loss flash) and the refusal toast.
//
// W1: ONE warning-threshold system — WARNING.warn/danger drive both the
// chip coloring and the tower ring. A missing world row renders "—" (W7),
// never defaults.

import { MOTION, RUST, WARNING } from '../tokens';
import type { Refusal } from '../net/refusals';

const CHIPS = ['wave', 'integrity', 'resource', 'kills', 'income', 'highest', 'restarts'] as const;
type Chip = (typeof CHIPS)[number];

/** Rolling income window: resource samples over the last 30 s. */
const INCOME_WINDOW_MS = 30_000;

export class Hud {
  private values = new Map<Chip, HTMLElement>();
  private statusEl: HTMLElement;
  private toastEl: HTMLElement;
  private bannerEl: HTMLElement;
  private bannerSubEl: HTMLElement;
  private bannerTimer: number | undefined;
  private flashEl: HTMLElement;
  private flashTimer: number | undefined;
  private toastTimer: number | undefined;
  private lastChip: Record<Chip, string> = { wave: '', integrity: '', resource: '', kills: '', income: '', highest: '', restarts: '' };
  private lastConn = '';
  private timerFill: HTMLElement;
  private lastTimerPct = -1;
  /** Resource samples for the rolling income rate (W14): (time, gain). */
  private samples: Array<{ t: number; resource: number; gain: number }> = [];
  private lastSampleAt = 0;

  constructor(root: HTMLElement, toastRoot: HTMLElement, fieldWrap: HTMLElement) {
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

    // W13/W14: the wave-timer chip — a bar driven by wave_ticks_left.
    const timerChip = document.createElement('div');
    timerChip.className = 'chip timer-chip';
    const timerLabel = document.createElement('b');
    timerLabel.textContent = 'wave timer';
    const timerBar = document.createElement('div');
    timerBar.className = 'timer-bar';
    this.timerFill = document.createElement('i');
    timerBar.append(this.timerFill);
    timerChip.append(timerLabel, timerBar);
    root.append(timerChip);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'chip conn';
    root.append(this.statusEl);

    // W10 event grammar: the banner (wave N / archetype debut) and the
    // loss flash overlay live over the field.
    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'wave-banner';
    const bannerText = document.createElement('span');
    bannerText.dataset.banner = 'main';
    this.bannerSubEl = document.createElement('span');
    this.bannerSubEl.className = 'banner-sub';
    this.bannerEl.append(bannerText, this.bannerSubEl);
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'loss-flash';
    fieldWrap.append(this.bannerEl, this.flashEl);

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'refusal-surface';
    this.toastEl.setAttribute('role', 'alert');
    toastRoot.append(this.toastEl);
  }

  /** W7: no world row (or a not-yet-applied subscription) renders "—" —
   * the HUD never invents defaults. */
  update(w: {
    wave: number;
    integrity: number;
    resource: number;
    highestWave: number;
    /** u64 on the row — bigint. */
    kills: number | bigint;
    /** u64 on the row — bigint. */
    restarts: number | bigint;
    waveTicksLeft: number;
  } | null, now: number): void {
    if (!w) {
      for (const key of CHIPS) this.setChip(key, '—');
      this.lastSampleAt = 0;
      this.setTimer(0);
      return;
    }
    this.setChip('wave', String(w.wave));
    this.setChip('integrity', `${Math.round(w.integrity)}`);
    this.setChip('resource', `${Math.floor(w.resource)}`);
    this.setChip('kills', String(w.kills));
    this.setChip('highest', String(w.highestWave));
    this.setChip('restarts', String(w.restarts));
    this.setChip('income', this.incomePerMin(w.resource, now));
    // W1: the ONE threshold system drives the chip bands.
    const pct = (w.integrity / RUST.integrityMax) * 100;
    const value = this.values.get('integrity')!;
    value.classList.toggle('warn', pct <= WARNING.warn && pct > WARNING.danger);
    value.classList.toggle('danger', pct <= WARNING.danger);
    this.setTimer((w.waveTicksLeft / RUST.waveDurationTicks) * 100);
  }

  /** Rolling per-minute resource inflow over the last 30 s (W14). Gains
   *  only — spending (placements, moves) and resets are not negative
   *  income; the chip measures what the defense earns. */
  private incomePerMin(resource: number, now: number): string {
    if (this.lastSampleAt === 0 || now - this.lastSampleAt >= 1000) {
      const prev = this.samples[this.samples.length - 1];
      const gain = prev ? Math.max(0, resource - prev.resource) : 0;
      this.samples.push({ t: now, resource, gain });
      this.lastSampleAt = now;
    }
    while (this.samples.length > 1 && now - this.samples[0].t > INCOME_WINDOW_MS) this.samples.shift();
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const dtMin = (last.t - first.t) / 60_000;
    if (dtMin <= 0) return '—';
    let gains = 0;
    for (const s of this.samples) gains += s.gain;
    return `+${Math.round(gains / dtMin)}`;
  }

  private setTimer(pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    const bucket = Math.round(clamped); // skip DOM writes for sub-1% drift
    if (bucket === this.lastTimerPct) return;
    this.lastTimerPct = bucket;
    this.timerFill.style.width = `${clamped}%`;
  }

  private setChip(key: Chip, text: string): void {
    if (this.lastChip[key] === text) return;
    this.lastChip[key] = text;
    this.values.get(key)!.textContent = text;
  }

  /** W11: the conn chip only touches the DOM when its text truly changes. */
  setConnection(text: string, ok: boolean): void {
    if (this.lastConn === text) return;
    this.lastConn = text;
    this.statusEl.textContent = text;
    this.statusEl.style.color = ok ? 'var(--ok)' : 'var(--warn)';
  }

  /** W10/R3: the wave banner — wave N on change, an archetype debut line
   * under it when the shield first spawns. Fades in over bannerFadeMs
   * (≤ 400 ms), holds at full opacity for bannerHoldMs, then fades out. */
  showBanner(main: string, sub?: string): void {
    this.bannerEl.querySelector('[data-banner="main"]')!.textContent = main;
    this.bannerSubEl.textContent = sub ?? '';
    this.bannerEl.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.remove('show');
      this.bannerTimer = undefined;
    }, MOTION.bannerFadeMs + MOTION.bannerHoldMs);
  }

  /** W10: the loss flash — a red beat across the field when a wave restarts. */
  flashLoss(): void {
    this.flashEl.classList.add('show');
    clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => {
      this.flashEl.classList.remove('show');
      this.flashTimer = undefined;
    }, MOTION.lossFlashMs);
  }

  showRefusals(refusals: Refusal[]): void {
    this.toastEl.textContent = '';
    for (const r of refusals) {
      const line = document.createElement('div');
      line.className = 'refusal-line';
      if (r.validation) {
        const badge = document.createElement('span');
        badge.className = 'refusal-code';
        badge.textContent = r.code;
        line.append(badge);
      }
      const text = document.createElement('span');
      text.textContent = r.node ? `${r.text} (${r.node})` : r.text;
      line.append(text);
      this.toastEl.append(line);
    }
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
      this.toastTimer = undefined;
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
