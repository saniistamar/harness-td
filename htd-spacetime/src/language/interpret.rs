//! The tick-costed interpreter, ported from `prototype/src/engine/interpreter.ts`.
//! One flow node runs at a time. A node with cost `c` occupies the tower for
//! `c` ticks; on completion its effect lands and flow moves on in the same
//! tick. Value inputs are read once, at node entry; the node completes with
//! what it captured. An unwired exec pin dead-ends: the tower idles one tick,
//! then the program restarts at start — that is the loop construct.
//!
//! 002 additions: `flow.move` (distance-costed flight, position advances every
//! tick in flight), `flow.init` (per-load latch: `next` fires once per load,
//! `after` on later passes), `flow.target` (captures a target mode for the
//! tower's world reads).

use super::registry::{self, FIRE, INIT, MOVE, ROTATE, TARGET, WAIT};
use super::types::{CompiledProgram, Host, WorldReader, wrap};
use super::values::{self};
use crate::geom::{clamp_keepout, dist};
use std::collections::HashSet;

pub const MOVE_SPEED: f64 = 2.0; // units per tick — the slow baseline speed
pub const MOVE_MAX_TICKS: u32 = 1200;
const MOVE_ARRIVE_EPS: f64 = 0.25;

#[derive(Debug, Clone, PartialEq)]
pub struct Frame {
    pub node_id: String,
    /// Registry key of the framed node — identity for hot-swap carry.
    pub key: &'static str,
    pub ticks_left: u32,
    pub deg: f64,
    pub t: f64,
    pub cond: bool,
    /// The weapon descriptor wired into a fire frame, captured at entry
    /// (016 D3 — the id rides the frame).
    pub weapon: &'static str,
    pub mode: &'static str,
    pub tx: f64,
    pub ty: f64,
}

/// Stored on the tower row when no frame is in flight.
pub const FRAME_EMPTY: &str = "";

#[derive(Debug, Clone)]
pub struct Runtime {
    pub program: CompiledProgram,
    /// Staged hot swap, applied at the start of the next tick.
    pub pending: Option<CompiledProgram>,
    pub frame: Option<Frame>,
    /// Dead-end idle: one tick of rest, then restart at start.
    pub restarting: bool,
    pub heading: f64,
    /// Tower position — moved by `flow.move` flight, clamped to the arena.
    pub x: f64,
    pub y: f64,
    /// Target context for bearing/lead/distance reads ("nearest" default).
    pub target_mode: &'static str,
    /// Node ids whose `flow.init` already fired this load. Cleared on
    /// structural restart (fresh load), carried across hot-swap frame carry.
    pub latch: HashSet<String>,
    pub error: Option<String>,
    /// Per-capture value-eval step budget (defense in depth over the memoized
    /// evaluator; see `values::EVAL_STEP_CAP`). Tests lower it to reach the
    /// deterministic clamp.
    pub eval_budget: u32,
}

impl Runtime {
    pub fn new(program: CompiledProgram, x: f64, y: f64) -> Self {
        Runtime {
            program,
            pending: None,
            frame: None,
            restarting: false,
            heading: 0.0,
            x,
            y,
            target_mode: registry::default_target_mode(),
            latch: HashSet::new(),
            error: None,
            eval_budget: values::EVAL_STEP_CAP,
        }
    }
}

/// Stage a swap. It applies at the start of the next tick: the running frame
/// carries over by node identity (same id AND same node type); otherwise the
/// program restarts at start. In-flight nodes always complete with the values
/// they captured before the swap.
pub fn hot_swap(rt: &mut Runtime, program: CompiledProgram) {
    rt.pending = Some(program);
}

pub fn current_node(rt: &Runtime) -> &str {
    rt.frame.as_ref().map(|f| f.node_id.as_str()).unwrap_or(FRAME_EMPTY)
}

fn capture(rt: &mut Runtime, node_id: &str, world: &mut dyn WorldReader) -> Frame {
    let node = rt.program.nodes.get(node_id).expect("frame node exists").clone();
    let prog = &rt.program;
    let mut frame = Frame {
        node_id: node.id.clone(),
        key: node.key,
        // Tick-free (019 P4.1): a framed node runs its authored cost; a
        // value node never frames, and a cost-less flow node (start) chains
        // immediately. Values pay no ticks.
        ticks_left: node.ticks.unwrap_or(0),
        deg: 0.0,
        t: 1.0,
        cond: false,
        weapon: registry::PROJECTILES[0],
        mode: "nearest",
        tx: rt.x,
        ty: rt.y,
    };
    // One eval context per capture: diamonds memoize across the frame's pins
    // and the step budget bounds the whole capture.
    let mut ctx = values::EvalCtx::with_budget(rt.eval_budget);
    if node.inputs.contains_key("deg") {
        match values::eval_input_num(prog, node_id, "deg", world, &mut ctx) {
            Ok(v) => frame.deg = v,
            Err(e) => rt.error = Some(e),
        }
    }
    if node.inputs.contains_key("t") {
        match values::eval_input_num(prog, node_id, "t", world, &mut ctx) {
            Ok(v) => frame.t = v,
            Err(e) => rt.error = Some(e),
        }
    }
    if node.inputs.contains_key("cond") {
        match values::eval_input_bool(prog, node_id, "cond", world, &mut ctx) {
            Ok(v) => frame.cond = v,
            Err(e) => rt.error = Some(e),
        }
    }
    if node.key == MOVE {
        match values::eval_input_num(prog, node_id, "x", world, &mut ctx) {
            Ok(v) => frame.tx = v,
            Err(e) => rt.error = Some(e),
        }
        match values::eval_input_num(prog, node_id, "y", world, &mut ctx) {
            Ok(v) => frame.ty = v,
            Err(e) => rt.error = Some(e),
        }
    }
    // The fire frame captures its weapon descriptor at entry (016 D3:
    // fire takes a weapon input, no target; aiming is the policy node's).
    if node.key == FIRE {
        match values::eval_input_weapon(prog, node_id, "weapon", world, &mut ctx) {
            Ok(w) => frame.weapon = w.id.as_str(),
            Err(e) => rt.error = Some(e),
        }
    }
    if let Some(m) = registry::enum_field(&node, "mode") {
        frame.mode = m;
    }
    if ctx.overrun {
        rt.error = Some(format!(
            "E_EVAL_BUDGET: value eval exceeded {} steps; remaining values clamped to 0 this capture",
            rt.eval_budget
        ));
    }
    match node.key {
        WAIT => frame.ticks_left = (frame.t.round() as i64).clamp(1, MOVE_MAX_TICKS as i64) as u32,
        MOVE => {
            // Clamp the destination into the arena and out of the Core
            // keepout (the leak ring stays tower-free) before computing
            // flight time.
            let (tx, ty) = clamp_keepout(frame.tx, frame.ty);
            frame.tx = tx;
            frame.ty = ty;
            let d = dist(rt.x, rt.y, frame.tx, frame.ty);
            frame.ticks_left = if d <= MOVE_ARRIVE_EPS {
                1
            } else {
                ((d / MOVE_SPEED).ceil() as u32).clamp(1, MOVE_MAX_TICKS)
            };
        }
        _ => {}
    }
    frame
}

fn begin(rt: &mut Runtime, node_id: &str, world: &mut dyn WorldReader, host: &mut dyn Host) {
    rt.frame = Some(capture(rt, node_id, world));
    if rt.frame.as_ref().map(|f| f.ticks_left).unwrap_or(1) == 0 {
        complete(rt, world, host); // zero-cost nodes chain immediately
    }
}

fn complete(rt: &mut Runtime, world: &mut dyn WorldReader, host: &mut dyn Host) {
    let frame = rt.frame.clone().expect("complete requires a frame");
    let Some(node) = rt.program.nodes.get(&frame.node_id) else {
        rt.frame = None;
        return;
    };
    match frame.key {
        ROTATE => rt.heading = wrap(rt.heading + frame.deg),
        registry::FIRE => host.spawn(frame.weapon, rt.heading),
        TARGET => rt.target_mode = frame.mode,
        // MOVE: flight only — the wave-scaled move charge is dead text
        // (027 R15: no move verb exists anywhere in the door or the sim).
        _ => {}
    }
    // The exec-out pin the frame completes on, as owned data.
    let pin: String = match frame.key {
        "flow.if" => {
            if frame.cond {
                "true".to_owned()
            } else {
                "false".to_owned()
            }
        }
        INIT => {
            if rt.latch.insert(frame.node_id.clone()) {
                "next".to_owned()
            } else {
                "after".to_owned()
            }
        }
        _ => "next".to_owned(),
    };
    let target = node.exec_out.get(&pin).cloned().flatten();
    match target {
        Some(next) => begin(rt, &next, world, host),
        None => {
            rt.frame = None;
            rt.restarting = true;
        }
    }
}

fn apply_swap(rt: &mut Runtime) {
    let next = rt.pending.take().expect("apply_swap requires a pending program");
    let carried = rt
        .frame
        .as_ref()
        .map(|f| next.nodes.get(&f.node_id).map(|n| n.key == f.key).unwrap_or(false))
        .unwrap_or(false);
    rt.program = next;
    // Target selection always resets to the incoming program's default —
    // a SENTRY→GUARD swap must not inherit "advanced" (the new program
    // re-selects when its own flow.target runs). The default is the
    // catalog's first authored mode (019 P4.2).
    rt.target_mode = registry::default_target_mode();
    if !carried {
        // Structural restart: a fresh load.
        rt.frame = None;
        rt.restarting = false;
        rt.latch.clear();
    }
}

/// Advance the tower by one tick.
pub fn tick_runtime(rt: &mut Runtime, world: &mut dyn WorldReader, host: &mut dyn Host) {
    if rt.pending.is_some() {
        apply_swap(rt);
    }
    let mut completes = false;
    if let Some(f) = rt.frame.as_mut() {
        if f.key == MOVE {
            // Flight: advance position every tick; snap when within one step.
            let dx = f.tx - rt.x;
            let dy = f.ty - rt.y;
            let d = (dx * dx + dy * dy).sqrt();
            if d <= MOVE_SPEED {
                rt.x = f.tx;
                rt.y = f.ty;
                f.ticks_left = 1; // completes on this tick's decrement
            } else {
                rt.x += dx / d * MOVE_SPEED;
                rt.y += dy / d * MOVE_SPEED;
            }
        }
        f.ticks_left -= 1;
        if f.ticks_left == 0 {
            completes = true;
        }
    }
    if completes {
        complete(rt, world, host);
    } else if rt.frame.is_none() {
        if rt.restarting {
            rt.restarting = false;
        }
        let start = rt.program.start_id.clone();
        begin(rt, &start, world, host);
    }
}
