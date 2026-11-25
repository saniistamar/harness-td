// The node editor — ported from prototype/src/editor/editor.ts (D7: port,
// don't reinvent) with the two P2 defect fixes:
//   D1 — wire-deletion hit-testing was dead: the interaction layer painted
//        over the wire SVG and blocked its pointer events. Fixed in CSS
//        (`pointer-events: none` on the layer, re-enabled per node) and here
//        (pinAt no longer toggles the SVG's pointer-events to see through).
//   D2 — palette spawns collided nodes and buried pins; new nodes now claim
//        free grid slots (editor/grid.ts).

import { nodeType, literalDefault } from './registry';
import { freeSlot, xyToCell, cellKey } from './grid';
import { PROGRAM_VERSION } from './types';
import type {
  EdgeJson,
  FieldValue,
  Issue,
  NodeType,
  PinDef,
  PinKind,
  PinRef,
  ProgramJson,
  NodeJson,
} from './types';

const NODE_W = 170;
const HEADER_H = 26;
const ROW_H = 22;
const EDGE_R = 7; // pin center inset from the node edge

type Entry = { id: string; json: NodeJson; def: NodeType; el: HTMLElement; cell: string };

export class Editor {
  onChange: (p: ProgramJson) => void = () => {};

  private root: HTMLElement;
  private svg: SVGSVGElement;
  private layer: HTMLElement;
  private statusEl: HTMLElement;
  private entries = new Map<string, Entry>();
  private edges: EdgeJson[] = [];
  private nextId = 1;
  private selectedNode: string | null = null;
  private selectedEdge = -1;
  private highlightId: string | null = null;
  private tempPath: SVGPathElement | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.classList.add('editor-area');
    this.root.tabIndex = 0;
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('id', 'wires');
    this.layer = document.createElement('div');
    this.layer.className = 'layer';
    this.statusEl = document.createElement('div');
    this.statusEl.className = 'editor-status';
    this.root.append(this.svg, this.layer, this.statusEl);
    this.root.addEventListener('keydown', (e) => this.onKey(e));
    this.setStatus([]);
  }

  // ---- program in/out ----

  getProgram(): ProgramJson {
    return {
      version: PROGRAM_VERSION,
      nodes: [...this.entries.values()].map((e) => e.json),
      edges: this.edges.map((e) => ({
        from: { ...e.from },
        to: { ...e.to },
      })),
    };
  }

  /** Load a graph. Explicit loads (examples, library, clear) emit and push;
   * row-driven loads pass silent — the server already runs that program,
   * pushing it back is a wasted round-trip that can flash a refusal during
   * a disconnect. */
  loadProgram(p: ProgramJson, silent = false): boolean {
    if (!p || p.version !== PROGRAM_VERSION || !Array.isArray(p.nodes) || !Array.isArray(p.edges)) return false;
    this.entries.clear();
    this.edges = p.edges.map((e) => ({ from: { ...e.from }, to: { ...e.to } }));
    let maxId = 0;
    for (const json of p.nodes) {
      let def: NodeType;
      try {
        def = nodeType(json.type);
      } catch {
        continue; // unknown types are dropped; validation reports them via compile
      }
      const m = /^n(\d+)$/.exec(json.id);
      if (m) maxId = Math.max(maxId, parseInt(m[1], 10));
      const cell = xyToCell(json.x, json.y);
      this.entries.set(json.id, {
        id: json.id,
        json,
        def,
        el: document.createElement('div'),
        cell: cellKey(cell.col, cell.row),
      });
    }
    this.nextId = maxId + 1;
    this.selectedNode = null;
    this.selectedEdge = -1;
    this.highlightId = null;
    this.render();
    if (!silent) this.emit();
    return true;
  }

  addNode(typeKey: string): void {
    const def = nodeType(typeKey);
    const id = `n${this.nextId++}`;
    const fields: Record<string, FieldValue> = {};
    for (const f of def.fields ?? []) fields[f.key] = f.default;
    for (const p of def.pins) {
      if (p.dir === 'in' && p.literal) fields[p.name] = literalDefault(typeKey, p.name);
    }
    // D2: claim a free grid slot — nodes never stack and pins stay reachable.
    const occupied = new Set([...this.entries.values()].map((e) => e.cell));
    const slot = freeSlot(occupied);
    const json: NodeJson = { id, type: typeKey, x: slot.x, y: slot.y, fields };
    this.entries.set(id, { id, json, def, el: document.createElement('div'), cell: cellKey(slot.col, slot.row) });
    this.render();
    this.emit();
  }

  setStatus(errors: Issue[]): void {
    this.statusEl.textContent = '';
    const invalid = new Set(errors.map((e) => e.nodeId).filter((v): v is string => !!v));
    for (const [id, e] of this.entries) e.el.classList.toggle('invalid', invalid.has(id));
    if (!errors.length) {
      const ok = document.createElement('span');
      ok.className = 'ok';
      ok.textContent = 'program valid — push armed';
      this.statusEl.append(ok);
      return;
    }
    for (const e of errors) {
      const div = document.createElement('div');
      div.className = 'err';
      div.textContent = e.nodeId ? `${e.code}: ${e.message} (${e.nodeId})` : `${e.code}: ${e.message}`;
      this.statusEl.append(div);
    }
  }

  setHighlight(id: string | null): void {
    if (id === this.highlightId) return;
    if (this.highlightId) this.entries.get(this.highlightId)?.el.classList.remove('executing');
    this.highlightId = id;
    if (id) this.entries.get(id)?.el.classList.add('executing');
  }

  // ---- internals ----

  private emit(): void {
    this.onChange(this.getProgram());
  }

  private pinPos(nodeId: string, pinName: string): { x: number; y: number } | null {
    const e = this.entries.get(nodeId);
    if (!e) return null;
    const i = e.def.pins.findIndex((p) => p.name === pinName);
    if (i < 0) return null;
    const p = e.def.pins[i];
    return {
      x: e.json.x + (p.dir === 'out' ? NODE_W - EDGE_R : EDGE_R),
      y: e.json.y + HEADER_H + i * ROW_H + ROW_H / 2,
    };
  }

  private render(): void {
    this.layer.textContent = '';
    for (const e of this.entries.values()) this.renderNode(e);
    this.renderWires();
  }

  private renderNode(e: Entry): void {
    const el = e.el;
    el.textContent = '';
    el.className = `node ${e.def.group}`;
    el.dataset.id = e.id;
    el.style.left = `${e.json.x}px`;
    el.style.top = `${e.json.y}px`;
    if (this.selectedNode === e.id) el.classList.add('selected');
    if (this.highlightId === e.id) el.classList.add('executing');

    const header = document.createElement('div');
    header.className = 'node-header';
    header.textContent = e.def.label;
    header.addEventListener('pointerdown', (ev) => this.startNodeDrag(e, ev));
    el.append(header);

    for (const p of e.def.pins) {
      const row = document.createElement('div');
      row.className = `row ${p.dir === 'out' ? 'out-row' : 'in-row'}`;
      const dot = document.createElement('span');
      dot.className = `pin ${p.dir} ${p.kind}`;
      dot.dataset.node = e.id;
      dot.dataset.pin = p.name;
      dot.dataset.dir = p.dir;
      dot.dataset.kind = p.kind;
      dot.addEventListener('pointerdown', (ev) => this.startWire(e, p, ev));
      row.append(dot);
      if (p.label || p.dir === 'in') {
        const label = document.createElement('span');
        label.className = 'row-label';
        label.textContent = p.label || p.name;
        row.append(label);
      }
      if (p.dir === 'in' && p.literal) {
        const wired = this.edges.some((q) => q.to.node === e.id && q.to.pin === p.name);
        const value = e.json.fields?.[p.name] ?? literalDefault(e.json.type, p.name);
        const ctrl = this.makeControl(
          p.kind === 'bool' ? 'bool' : 'number',
          value,
          wired,
          (v) => {
            e.json.fields ??= {};
            e.json.fields[p.name] = v;
            this.emit();
          },
        );
        row.append(ctrl);
      }
      el.append(row);
    }

    for (const f of e.def.fields ?? []) {
      const row = document.createElement('div');
      row.className = 'row in-row';
      const label = document.createElement('span');
      label.className = 'row-label';
      label.textContent = f.label;
      const value = e.json.fields?.[f.key] ?? f.default;
      const kind = f.kind === 'enum' ? 'enum' : f.kind === 'bool' ? 'bool' : 'number';
      const ctrl = this.makeControl(kind, value, false, (v) => {
        e.json.fields ??= {};
        e.json.fields[f.key] = v;
        this.emit();
      }, f.options);
      row.append(label, ctrl);
      el.append(row);
    }

    el.addEventListener('pointerdown', () => this.selectNode(e.id));
    this.layer.append(el);
  }

  private makeControl(
    kind: 'number' | 'bool' | 'enum',
    value: FieldValue,
    wired: boolean,
    commit: (v: FieldValue) => void,
    options?: string[],
  ): HTMLElement {
    let ctrl: HTMLInputElement | HTMLSelectElement;
    if (kind === 'enum') {
      const sel = document.createElement('select');
      for (const o of options ?? []) {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = o;
        sel.append(opt);
      }
      sel.value = String(value);
      sel.addEventListener('change', () => commit(sel.value));
      ctrl = sel;
    } else if (kind === 'bool') {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = value === true;
      box.addEventListener('change', () => commit(box.checked));
      ctrl = box;
    } else {
      const num = document.createElement('input');
      num.type = 'number';
      num.step = 'any';
      num.value = String(value);
      num.addEventListener('change', () => {
        const v = parseFloat(num.value);
        commit(Number.isFinite(v) ? v : 0);
      });
      ctrl = num;
    }
    ctrl.disabled = wired;
    ctrl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    return ctrl;
  }

  private selectNode(id: string): void {
    this.selectedNode = id;
    this.selectedEdge = -1;
    this.applySelection();
  }

  private applySelection(): void {
    for (const [id, e] of this.entries) e.el.classList.toggle('selected', this.selectedNode === id);
    this.svg.querySelectorAll('.wire').forEach((w) => {
      const i = parseInt((w as SVGPathElement).dataset.edge ?? '-1', 10);
      w.classList.toggle('selected', i === this.selectedEdge);
    });
  }

  private startNodeDrag(e: Entry, ev: PointerEvent): void {
    ev.preventDefault();
    this.selectNode(e.id);
    const startX = ev.clientX;
    const startY = ev.clientY;
    const origX = e.json.x;
    const origY = e.json.y;
    const target = ev.target as HTMLElement;
    target.setPointerCapture(ev.pointerId);
    const move = (m: PointerEvent) => {
      e.json.x = origX + (m.clientX - startX);
      e.json.y = origY + (m.clientY - startY);
      e.el.style.left = `${e.json.x}px`;
      e.el.style.top = `${e.json.y}px`;
      this.renderWires();
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      // The node moved onto a new grid cell: claim it (releasing the old is
      // implicit — the occupied set is recomputed from cells on each spawn).
      const cell = xyToCell(e.json.x, e.json.y);
      e.cell = cellKey(cell.col, cell.row);
      this.emit();
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  }

  private startWire(e: Entry, p: PinDef, ev: PointerEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    const ref: PinRef = { node: e.id, pin: p.name };
    if (p.dir === 'out' && p.kind === 'exec') this.dropEdges('from', ref);
    if (p.dir === 'in' && p.kind !== 'exec') this.dropEdges('to', ref);

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', 'wire temp');
    this.svg.append(path);
    this.tempPath = path;
    const target = ev.target as HTMLElement;
    target.setPointerCapture(ev.pointerId);
    const fixedDir = p.dir;
    const pinKind = p.kind;

    const move = (m: PointerEvent) => {
      const a = this.pinPos(ref.node, ref.pin);
      if (!a) return;
      const b = this.toLocal(m.clientX, m.clientY);
      path.setAttribute('d', this.wirePath(fixedDir === 'out' ? a : b, fixedDir === 'out' ? b : a));
    };
    const up = (u: PointerEvent) => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      path.remove();
      this.tempPath = null;
      const dropped = this.pinAt(u.clientX, u.clientY);
      if (!dropped) return;
      const targetEntry = this.entries.get(dropped.node);
      if (!targetEntry) return;
      const tp = targetEntry.def.pins.find((q) => q.name === dropped.pin);
      if (!tp || tp.dir === fixedDir || tp.kind !== pinKind) return;
      const from = fixedDir === 'out' ? ref : { node: dropped.node, pin: dropped.pin };
      const to = fixedDir === 'out' ? { node: dropped.node, pin: dropped.pin } : ref;
      this.edges.push({ from, to });
      this.render();
      this.emit();
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  }

  /** D1: the node layer no longer intercepts pointer events, so the topmost
   * element at the drop point is whatever the user actually sees — a pin, a
   * wire hit path, or background. No SVG pointer-events toggling needed. */
  private pinAt(cx: number, cy: number): PinRef | null {
    const el = document.elementFromPoint(cx, cy)?.closest('.pin') as HTMLElement | null;
    if (!el) return null;
    return { node: el.dataset.node!, pin: el.dataset.pin! };
  }

  private toLocal(cx: number, cy: number): { x: number; y: number } {
    const r = this.root.getBoundingClientRect();
    return { x: cx - r.left, y: cy - r.top };
  }

  private wirePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
    const dx = Math.min(120, Math.max(30, Math.abs(b.x - a.x) / 2));
    return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
  }

  private dropEdges(side: 'from' | 'to', ref: PinRef): void {
    const before = this.edges.length;
    this.edges = this.edges.filter((e) => !(e[side].node === ref.node && e[side].pin === ref.pin));
    if (this.edges.length !== before) {
      this.render();
      this.emit();
    }
  }

  private renderWires(): void {
    for (const child of [...this.svg.children]) {
      if (child !== this.tempPath) child.remove();
    }
    this.edges.forEach((e, i) => {
      const a = this.pinPos(e.from.node, e.from.pin);
      const b = this.pinPos(e.to.node, e.to.pin);
      if (!a || !b) return;
      const kind = this.pinKind(e.from);
      const d = this.wirePath(a, b);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('class', `wire ${kind}${i === this.selectedEdge ? ' selected' : ''}`);
      path.dataset.edge = String(i);
      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('d', d);
      hit.setAttribute('class', 'wire-hit');
      hit.dataset.edge = String(i);
      hit.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        this.selectedEdge = i;
        this.selectedNode = null;
        this.applySelection();
      });
      this.svg.append(path, hit);
    });
  }

  private pinKind(ref: PinRef): PinKind {
    const e = this.entries.get(ref.node);
    return e?.def.pins.find((p) => p.name === ref.pin)?.kind ?? 'exec';
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
    const t = ev.target as HTMLElement;
    if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
    if (this.selectedNode) {
      this.entries.delete(this.selectedNode);
      this.edges = this.edges.filter((e) => e.from.node !== this.selectedNode && e.to.node !== this.selectedNode);
      if (this.highlightId === this.selectedNode) this.highlightId = null;
      this.selectedNode = null;
      this.render();
      this.emit();
    } else if (this.selectedEdge >= 0 && this.selectedEdge < this.edges.length) {
      this.edges.splice(this.selectedEdge, 1);
      this.selectedEdge = -1;
      this.render();
      this.emit();
    }
  }
}
