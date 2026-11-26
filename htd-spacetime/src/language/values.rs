//! Value node evaluation. Pure: reads only the WorldReader and the graph.
//! Unwired input pins read their literal (when the pin allows one) or 0/false.
//! Every numeric result passes through `sanitize` — no non-finite value ever
//! enters a frame (checked math, 002 D1).
//!
//! Sandbox: each capture evaluates through an [`EvalCtx`] that memoizes
//! per-node results (diamond graphs evaluate every node once — cost linear in
//! graph size, not in path count) and enforces a hard step budget. Budget
//! exhaustion clamps the remaining values to 0 for the rest of that capture:
//! deterministic, the module keeps running. Runtime never refuses — refusals
//! happen at compile.

use super::registry::{enum_field, field_num};
use super::types::{sanitize, CompiledProgram, CompiledNode, WorldReader};
use std::collections::{HashMap, HashSet};

/// Hard per-capture eval budget — belt and braces under memoization. A legal
/// program (≤ `MAX_NODES` nodes, ≤ ~5 pins per capture) evaluates each node
/// once per capture and cannot approach this; the cap only fires if
/// evaluation ever regresses to re-walking graphs.
pub const EVAL_STEP_CAP: u32 = 10_000;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Value {
    Num(f64),
    Bool(bool),
}

impl Value {
    pub fn num(self) -> f64 {
        match self {
            Value::Num(v) => v,
            Value::Bool(b) => {
                if b {
                    1.0
                } else {
                    0.0
                }
            }
        }
    }
    pub fn boolean(self) -> bool {
        match self {
            Value::Bool(b) => b,
            Value::Num(v) => v.is_finite() && v != 0.0,
        }
    }
}

/// Per-capture evaluation context: memoized node results, a path-scoped cycle
/// guard, the step budget, and the runtime's consumed `decide.score` answer
/// (`value.decision` reads it; capture() seeds it from the runtime so a
/// consumer wired straight off the decide node reads the fresh answer).
pub struct EvalCtx {
    memo: HashMap<String, Value>,
    seen: HashSet<String>,
    steps_left: u32,
    /// Set once the budget ran out mid-capture; every value afterwards reads 0.
    pub overrun: bool,
    /// The module's last consumed decide answer (`value.decision`).
    pub decision: f64,
}

impl EvalCtx {
    pub fn new() -> Self {
        Self::with_budget(EVAL_STEP_CAP)
    }

    pub fn with_budget(steps: u32) -> Self {
        EvalCtx { memo: HashMap::new(), seen: HashSet::new(), steps_left: steps, overrun: false, decision: 0.0 }
    }
}

impl Default for EvalCtx {
    fn default() -> Self {
        Self::new()
    }
}

/// Cycle guard for graphs that slipped past validation; defensive, like the
/// prototype's `seen` set. Memoized: each node evaluates once per capture.
pub fn eval(
    prog: &CompiledProgram,
    node_id: &str,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<Value, String> {
    if let Some(v) = ctx.memo.get(node_id) {
        return Ok(*v);
    }
    if ctx.steps_left == 0 {
        // Deterministic clamp, not a refusal: the module keeps running.
        ctx.overrun = true;
        return Ok(Value::Num(0.0));
    }
    ctx.steps_left -= 1;
    if ctx.seen.contains(node_id) {
        return Err(format!("value cycle at {node_id}"));
    }
    let Some(node) = prog.nodes.get(node_id) else {
        return Err(format!("missing value node {node_id}"));
    };
    ctx.seen.insert(node_id.to_owned());
    let out = eval_by_type(node, prog, world, ctx);
    ctx.seen.remove(node_id);
    if let Ok(v) = out {
        ctx.memo.insert(node_id.to_owned(), v);
    }
    out
}

fn num_input(
    node: &CompiledNode,
    pin: &str,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<f64, String> {
    let Some(b) = node.inputs.get(pin) else {
        return Ok(0.0);
    };
    match &b.wire {
        Some((from, _)) => Ok(sanitize(eval(prog, from, world, ctx)?.num())),
        None => Ok(b.literal.as_ref().map(|l| sanitize(l.as_number())).unwrap_or(0.0)),
    }
}

/// Evaluate a flow node's numeric input pin by name (wire overrides literal).
pub fn eval_input_num(
    prog: &CompiledProgram,
    node_id: &str,
    pin: &str,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<f64, String> {
    let node = prog.nodes.get(node_id).ok_or_else(|| format!("missing node {node_id}"))?;
    num_input(node, pin, prog, world, ctx)
}

/// Evaluate a flow node's boolean input pin by name (wire overrides literal).
pub fn eval_input_bool(
    prog: &CompiledProgram,
    node_id: &str,
    pin: &str,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<bool, String> {
    let node = prog.nodes.get(node_id).ok_or_else(|| format!("missing node {node_id}"))?;
    bool_input(node, pin, prog, world, ctx)
}

fn bool_input(
    node: &CompiledNode,
    pin: &str,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<bool, String> {
    let Some(b) = node.inputs.get(pin) else {
        return Ok(false);
    };
    match &b.wire {
        Some((from, _)) => Ok(eval(prog, from, world, ctx)?.boolean()),
        None => Ok(b.literal.as_ref().map(|l| l.as_bool()).unwrap_or(false)),
    }
}

fn eval_by_type(
    node: &CompiledNode,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<Value, String> {
    let key = node.key;
    let id = node.id.as_str();
    Ok(match key {
        "value.constant" => Value::Num(sanitize(field_num(node, "value"))),
        "value.heading" => Value::Num(world.heading()),
        "value.bearing" => Value::Num(world.bearing()),
        "value.lead" => {
            let proj = enum_field(node, "projectile").unwrap_or("shell");
            Value::Num(world.lead_bearing(proj))
        }
        "value.distance" => Value::Num(world.distance()),
        "value.count" => Value::Num(world.count()),
        "value.tick" => Value::Num(world.tick()),
        "value.resource" => Value::Num(world.resource()),
        "value.decision" => Value::Num(sanitize(ctx.decision)),
        "value.random" => {
            let min = num_input(node, "min", prog, world, ctx)?;
            let max = num_input(node, "max", prog, world, ctx)?;
            Value::Num(world.random(min, max))
        }
        "value.add" => Value::Num(sanitize(
            num_input(node, "a", prog, world, ctx)? + num_input(node, "b", prog, world, ctx)?,
        )),
        "value.sub" => Value::Num(sanitize(
            num_input(node, "a", prog, world, ctx)? - num_input(node, "b", prog, world, ctx)?,
        )),
        "value.mul" => Value::Num(sanitize(
            num_input(node, "a", prog, world, ctx)? * num_input(node, "b", prog, world, ctx)?,
        )),
        "value.div" => {
            let d = num_input(node, "b", prog, world, ctx)?;
            Value::Num(if d == 0.0 { 0.0 } else { sanitize(num_input(node, "a", prog, world, ctx)? / d) })
        }
        "value.mod" => {
            let d = num_input(node, "b", prog, world, ctx)?;
            Value::Num(if d == 0.0 { 0.0 } else { sanitize(num_input(node, "a", prog, world, ctx)? % d) })
        }
        "value.lt" => Value::Bool(
            num_input(node, "a", prog, world, ctx)? < num_input(node, "b", prog, world, ctx)?,
        ),
        "value.gt" => Value::Bool(
            num_input(node, "a", prog, world, ctx)? > num_input(node, "b", prog, world, ctx)?,
        ),
        "value.eq" => Value::Bool(
            num_input(node, "a", prog, world, ctx)? == num_input(node, "b", prog, world, ctx)?,
        ),
        "value.and" => Value::Bool(
            bool_input(node, "a", prog, world, ctx)? && bool_input(node, "b", prog, world, ctx)?,
        ),
        "value.or" => Value::Bool(
            bool_input(node, "a", prog, world, ctx)? || bool_input(node, "b", prog, world, ctx)?,
        ),
        "value.not" => Value::Bool(!bool_input(node, "a", prog, world, ctx)?),
        other => return Err(format!("not a value node {id}: {other}")),
    })
}
