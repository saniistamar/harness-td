// App wiring: editor panel left (≤1/3 width), field right. The world lives
// in the WorldStore (rows only); the editor pushes programs through the
// public API; refusals render with their codes; the resume beat fades the
// field back in on (re)subscribe — never a mid-frame snap.

import { MOTION } from './tokens';
import { connect, api } from './net/client';
import type { Api } from './net/client';
import type { ClientHooks } from './net/client';
import type { DbConnection } from './module_bindings';
import type { Beam, Enemy, Module, Projectile, WaveState, World } from './module_bindings/types';
import { parseRefusals, refusalToIssue } from './net/refusals';
import { WorldStore, Viewport } from './state/world-store';
import { Library } from './state/library';
import { drawField } from './render/field';
import { Hud, sampleHighlight } from './render/hud';
import { Editor } from './editor/editor';
import { validate } from './editor/validate';
import { EXAMPLES, clearProgram } from './editor/programs';
import { NODE_TYPES } from './editor/registry';
import './style.css';

export function bootApp(root: HTMLElement): void {
  root.innerHTML = `
    <aside class="editor-panel" id="editor-panel">
      <div class="palette" id="palette"></div>
      <div class="editor-area-host" id="editor"></div>
      <div class="library" id="library"></div>
    </aside>
    <main class="play">
      <div class="hud" id="hud"></div>
      <div class="field-wrap">
        <canvas id="field"></canvas>
        <div class="resume-veil" id="resume-veil"><span>reconnecting — resume beat</span></div>
        <div class="toast-anchor" id="toast-anchor"></div>
      </div>
      <div class="controls" id="controls"></div>
    </main>`;

  const store = new WorldStore();
  const vp = new Viewport();
  const library = new Library();
  const veil = root.querySelector<HTMLElement>('#resume-veil')!;

  const canvas = root.querySelector<HTMLCanvasElement>('#field')!;
  const ctx = canvas.getContext('2d')!;
  const hud = new Hud(root.querySelector<HTMLElement>('#hud')!, root.querySelector<HTMLElement>('#toast-anchor')!);

  // ---- connection ----

  // The conn chip carries two lines of state: connection (from the SDK
  // lifecycle) and the selected-module label (from editor wiring). Either
  // can change independently; one renderer keeps the chip coherent.
  let connLine = 'connecting…';
  let moduleLine = '';
  let clientApi: Api | null = null;
  let selectedModuleId: number | null = null;
  let lastPushOk = true;
  let lastPrune = -Infinity;
  const renderConn = () => {
    moduleLine = selectedModuleId !== null ? `${labelFor(selectedModuleId)} · ${lastPushOk ? 'push armed' : 'push refused'}` : '';
    hud.setConnection(moduleLine ? `${moduleLine} · ${connLine}` : connLine, connLine.startsWith('connected'));
  };

  const hooks: ClientHooks = {
    onConnected: (identityHex) => {
      connLine = `connected ${identityHex.slice(0, 10)}…`;
      renderConn();
    },
    onDisconnected: (reason) => {
      connLine = `offline — ${reason}`;
      renderConn();
      veil.classList.add('show');
    },
    onApplied: () => {
      // Resume beat: fade back in over the fresh rows, never mid-frame snap.
      veil.classList.remove('show');
    },
    onSubscriptionError: (ctx) => {
      const message = ctx.event instanceof Error ? ctx.event.message : 'subscription error';
      connLine = `subscription error — ${message}`;
      renderConn();
    },
    onWorld: (w: World) => store.setWorld(w),
    onWaveState: (ws: WaveState) => store.setWaveState(ws),
    onModuleUpserted: (m: Module) => {
      const inserted = store.moduleUpserted(m);
      if (inserted) {
        // A fresh module (boot, placement, post-reset) takes the editor when
        // the current selection is gone; per-tick updates never reload it.
        if (selectedModuleId === null || !store.modules.has(selectedModuleId)) selectModule(m.id);
        syncModuleSelect();
      }
    },
    onModuleDeleted: (m: Module) => {
      store.moduleDeleted(m);
      if (selectedModuleId === m.id) {
        selectedModuleId = null;
        // The SDK may deliver a reset batch inserts-first; whatever order,
        // a cleared selection adopts the lowest live module right here.
        const first = firstModuleId();
        if (first !== null) selectModule(first);
      }
      syncModuleSelect();
    },
    onEnemyUpserted: (e: Enemy) => store.enemyUpserted(e),
    onEnemyDeleted: (e: Enemy) => store.enemyDeleted(e),
    onProjectileUpserted: (p: Projectile) => store.projectileUpserted(p),
    onProjectileDeleted: (p: Projectile) => store.projectileDeleted(p),
    onBeamInserted: (b: Beam) => store.beamInserted(b),
    onBeamDeleted: (b: Beam) => store.beamDeleted(b),
  };
  const conn: DbConnection = connect(hooks);
  clientApi = api(conn);

  // ---- editor ----

  const editorEl = root.querySelector<HTMLElement>('#editor')!;
  const editor = new Editor(editorEl);

  let pushTimer: number | undefined;
  editor.onChange = (p) => {
    const raw = JSON.stringify(p);
    const issues = validate(p, raw);
    editor.setStatus(issues);
    if (issues.length) return;
    // Light debounce: the server is authority; edits settle before the push.
    clearTimeout(pushTimer);
    pushTimer = window.setTimeout(() => void pushProgram(raw), MOTION.pushDebounceMs);
  };

  async function pushProgram(raw: string): Promise<void> {
    // A stale selection (module removed by a server-side reset) falls back
    // to the lowest live module id.
    const selected = selectedModuleId !== null && store.modules.has(selectedModuleId) ? selectedModuleId : null;
    const moduleId = selected ?? firstModuleId();
    if (!clientApi || moduleId === null) {
      editor.setStatus([{ code: 'E_NO_MODULE', message: 'no module to program yet' }]);
      return;
    }
    try {
      await clientApi.pushProgram(moduleId, raw);
      lastPushOk = true;
      editor.setStatus([]);
    } catch (err) {
      lastPushOk = false;
      const refusals = parseRefusals(err instanceof Error ? err.message : String(err));
      editor.setStatus(refusals.map(refusalToIssue));
      hud.showRefusals(refusals);
    }
    renderConn();
  }

  // ---- palette ----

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

  // ---- module select ----

  const controls = root.querySelector<HTMLElement>('#controls')!;
  const moduleSelect = document.createElement('select');
  moduleSelect.id = 'module-select';
  moduleSelect.addEventListener('change', () => selectModule(parseInt(moduleSelect.value, 10)));
  controls.append(moduleSelect);

  function firstModuleId(): number | null {
    const ids = [...store.modules.keys()].sort((a, b) => a - b);
    return ids.length ? ids[0] : null;
  }

  function selectModule(id: number): void {
    selectedModuleId = id;
    const m = store.modules.get(id);
    if (m?.row.programJson) {
      try {
        editor.loadProgram(JSON.parse(m.row.programJson), true); // silent: the row already runs it
      } catch {
        editor.setStatus([{ code: 'E_MALFORMED', message: `module ${id} program is not valid JSON` }]);
      }
    }
    renderConn();
  }

  function labelFor(id: number): string {
    const m = store.modules.get(id);
    const idle = m && !m.row.programJson;
    return `module ${id}${idle ? ' (idle)' : ''}`;
  }

  function syncModuleSelect(): void {
    const ids = [...store.modules.keys()].sort((a, b) => a - b);
    const current = selectedModuleId;
    moduleSelect.textContent = '';
    for (const id of ids) {
      const opt = document.createElement('option');
      opt.value = String(id);
      opt.textContent = labelFor(id);
      moduleSelect.append(opt);
    }
    if (current !== null && ids.includes(current)) moduleSelect.value = String(current);
    else if (ids.length) moduleSelect.value = String(ids[0]);
  }

  // ---- controls ----

  const button = (label: string, fn: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', fn);
    controls.append(b);
    return b;
  };

  const examples = document.createElement('select');
  examples.id = 'examples-select';
  for (const name of Object.keys(EXAMPLES)) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = `example: ${name}`;
    examples.append(opt);
  }
  examples.addEventListener('change', () => {
    editor.loadProgram(EXAMPLES[examples.value]);
    examples.selectedIndex = 0;
  });
  controls.append(examples);

  button('clear program', () => editor.loadProgram(clearProgram()));
  button('place module', () => {
    // Placement clamps server-side; the client proposes a ring point.
    const angle = Math.random() * Math.PI * 2;
    void clientApi?.placeModule(Math.cos(angle) * 400, Math.sin(angle) * 400)
      .catch((err: Error) => hud.showRefusals(parseRefusals(err.message)));
  });
  button('remove module', () => {
    const id = selectedModuleId ?? firstModuleId();
    if (id === null) return;
    void clientApi?.removeModule(id).catch((err: Error) => hud.showRefusals(parseRefusals(err.message)));
  });
  button('reset world', () => {
    void clientApi?.resetWorld().catch((err: Error) => hud.showRefusals(parseRefusals(err.message)));
  });

  const saveName = document.createElement('input');
  saveName.type = 'text';
  saveName.placeholder = 'program name';
  saveName.className = 'lib-name';
  controls.append(saveName);
  button('save', () => {
    const name = saveName.value.trim();
    if (!name) return;
    library.save(name, editor.getProgram());
    renderLibrary();
  });

  const libraryEl = root.querySelector<HTMLElement>('#library')!;
  function renderLibrary(): void {
    libraryEl.textContent = '';
    for (const entry of library.list()) {
      const row = document.createElement('div');
      row.className = 'library-row';
      const load = document.createElement('button');
      load.textContent = entry.name;
      load.title = `saved ${new Date(entry.savedAt).toLocaleTimeString()}`;
      load.addEventListener('click', () => {
        const res = library.load(entry.name);
        if (res.stale) {
          editor.setStatus([{ code: 'E_VERSION', message: `library program "${entry.name}" has a stale version — refusing to load` }]);
        } else if (res.entry) {
          editor.loadProgram(res.entry.program);
        }
      });
      const del = document.createElement('button');
      del.textContent = '×';
      del.className = 'lib-delete';
      del.title = 'delete';
      del.addEventListener('click', () => {
        library.remove(entry.name);
        renderLibrary();
      });
      row.append(load, del);
      libraryEl.append(row);
    }
  }
  renderLibrary();

  // ---- executing-node highlight: sampled ~5 Hz (D7) ----

  sampleHighlight(
    () => {
      const id = selectedModuleId ?? firstModuleId();
      const m = id !== null ? store.modules.get(id) : null;
      const node = m?.row.currentNode ?? '';
      return node || null;
    },
    (nodeId) => editor.setHighlight(nodeId),
  );

  // ---- the frame loop ----

  const frame = (now: number) => {
    resizeCanvas();
    vp.fit(canvas.clientWidth, canvas.clientHeight);
    drawField(ctx, store, vp, now);
    if (now - lastPrune >= MOTION.tickMs) {
      lastPrune = now;
      store.prune(now);
    }
    if (store.world) {
      hud.update(store.world.wave, store.world.integrity, store.world.resource, store.world.highestWave);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  function resizeCanvas(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
}
