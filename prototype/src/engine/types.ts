// The program data model shared by the editor, the compiler, and the runtime.
// A program is plain JSON: immutable data the engine can validate and interpret.

export type PinKind = 'exec' | 'number' | 'bool';
export type FieldValue = number | string | boolean;

export interface PinRef {
  node: string;
  pin: string;
}

export interface EdgeJson {
  from: PinRef;
  to: PinRef;
}

export interface NodeJson {
  id: string;
  type: string;
  x: number;
  y: number;
  fields?: Record<string, FieldValue>;
}

export interface ProgramJson {
  version: 1;
  nodes: NodeJson[];
  edges: EdgeJson[];
}

export interface CompileError {
  message: string;
  nodeId?: string;
}

export interface PinDef {
  name: string;
  label: string;
  kind: PinKind;
  dir: 'in' | 'out';
  /** Input pins with literal:true also accept a literal value (wire overrides). */
  literal?: boolean;
}

export interface FieldDef {
  key: string;
  label: string;
  kind: 'number' | 'bool' | 'enum';
  options?: string[];
  default: FieldValue;
}

export interface NodeType {
  key: string;
  group: 'flow' | 'value';
  label: string;
  /** Intrinsic tick cost for flow nodes. wait derives cost from its t input. */
  ticks?: number;
  pins: PinDef[];
  fields?: FieldDef[];
}

export interface InputBinding {
  wire?: PinRef;
  literal?: FieldValue;
}

export interface CompiledNode {
  id: string;
  def: NodeType;
  json: NodeJson;
  /** input pin name -> binding (wire and/or literal fallback) */
  inputs: Record<string, InputBinding>;
  /** exec output pin name -> target node id, or null when unwired */
  execOut: Record<string, string | null>;
}

export interface CompiledProgram {
  nodes: Map<string, CompiledNode>;
  startId: string;
}

/** Read-only view of the world the value nodes sample. */
export interface WorldReader {
  heading(): number;
  bearing(): number;
  /** Intercept bearing to the nearest enemy for the named projectile. */
  leadBearing(projectile: string): number;
  distance(): number;
  count(): number;
  tick(): number;
  random(min: number, max: number): number;
}

/** The turret's effect interface into the world. */
export interface TurretHost {
  spawn(projectile: string, headingDeg: number): void;
}
