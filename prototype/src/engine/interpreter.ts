import { evalNode } from './values';
import type { CompiledProgram, TurretHost, WorldReader } from './types';

// The turret runs one flow node at a time. A node with cost c occupies the
// turret for c ticks; when it completes, its effect lands and flow moves to
// the next node in the same tick. Value inputs are read once, at entry, and
// the node completes with what it captured. An unwired exec pin ends the
// chain: the turret idles one tick, then the program restarts at start.

export interface Frame {
  nodeId: string;
  ticksLeft: number;
  deg: number;
  t: number;
  cond: boolean;
  projectile: string;
}

export interface Runtime {
  program: CompiledProgram;
  /** staged hot swap, applied at the next tick */
  pending: CompiledProgram | null;
  frame: Frame | null;
  /** dead-end idle: one tick of rest, then restart at start */
  restarting: boolean;
  heading: number;
  error: string | null;
}

export function createRuntime(program: CompiledProgram): Runtime {
  return { program, pending: null, frame: null, restarting: false, heading: 0, error: null };
}

/** Reset the turret state (heading, frame, idle) while keeping the program. */
export function resetRuntime(rt: Runtime): void {
  rt.heading = 0;
  rt.frame = null;
  rt.restarting = false;
  rt.pending = null;
  rt.error = null;
}

/**
 * Stage a swap. It applies at the start of the next tick: the running frame
 * carries over by node identity (same id AND same node type); otherwise the
 * program restarts at start. In-flight nodes always complete with the values
 * they captured before the swap.
 */
export function hotSwap(rt: Runtime, program: CompiledProgram): void {
  rt.pending = program;
}

export function currentNode(rt: Runtime): string | null {
  return rt.frame?.nodeId ?? null;
}

function wrap(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function capture(rt: Runtime, nodeId: string, world: WorldReader): Frame {
  const node = rt.program.nodes.get(nodeId)!;
  const frame: Frame = { nodeId, ticksLeft: node.def.ticks ?? 1, deg: 0, t: 1, cond: false, projectile: 'bolt' };
  const projField = node.json.fields?.['projectile'];
  if (typeof projField === 'string') frame.projectile = projField;
  try {
    const degB = node.inputs['deg'];
    if (degB) {
      const v = degB.wire ? evalNode(rt.program, degB.wire.node, world) : degB.literal;
      frame.deg = typeof v === 'number' && Number.isFinite(v) ? v : v === true ? 1 : 0;
    }
    const tB = node.inputs['t'];
    if (tB) {
      const v = tB.wire ? evalNode(rt.program, tB.wire.node, world) : tB.literal;
      frame.t = typeof v === 'number' && Number.isFinite(v) ? v : v === true ? 1 : 0;
    }
    const condB = node.inputs['cond'];
    if (condB) {
      const v = condB.wire ? evalNode(rt.program, condB.wire.node, world) : condB.literal;
      frame.cond = typeof v === 'boolean' ? v : typeof v === 'number' && Number.isFinite(v) ? v !== 0 : false;
    }
  } catch (e) {
    rt.error = e instanceof Error ? e.message : String(e);
  }
  if (node.def.key === 'flow.wait') frame.ticksLeft = Math.max(1, Math.round(frame.t));
  return frame;
}

function begin(rt: Runtime, nodeId: string, world: WorldReader, host: TurretHost): void {
  rt.frame = capture(rt, nodeId, world);
  if (rt.frame.ticksLeft <= 0) complete(rt, world, host); // zero-cost nodes chain immediately
}

function complete(rt: Runtime, world: WorldReader, host: TurretHost): void {
  const frame = rt.frame!;
  const node = rt.program.nodes.get(frame.nodeId)!;
  switch (node.def.key) {
    case 'flow.rotate':
      rt.heading = wrap(rt.heading + frame.deg);
      break;
    case 'flow.fire':
      host.spawn(frame.projectile, rt.heading);
      break;
    default:
      break;
  }
  const pinName = node.def.key === 'flow.if' ? (frame.cond ? 'true' : 'false') : 'next';
  const target = node.execOut[pinName];
  if (target) {
    begin(rt, target, world, host);
  } else {
    rt.frame = null;
    rt.restarting = true;
  }
}

function applySwap(rt: Runtime): void {
  const next = rt.pending!;
  rt.pending = null;
  const carried =
    rt.frame &&
    next.nodes.get(rt.frame.nodeId)?.def.key === rt.program.nodes.get(rt.frame.nodeId)?.def.key;
  rt.program = next;
  if (!carried) {
    rt.frame = null;
    rt.restarting = false;
  }
}

/** Advance the turret by one tick. */
export function tickRuntime(rt: Runtime, world: WorldReader, host: TurretHost): void {
  if (rt.pending) applySwap(rt);
  if (rt.frame) {
    rt.frame.ticksLeft--;
    if (rt.frame.ticksLeft <= 0) complete(rt, world, host);
  } else if (rt.restarting) {
    rt.restarting = false;
    begin(rt, rt.program.startId, world, host);
  } else {
    begin(rt, rt.program.startId, world, host);
  }
}
