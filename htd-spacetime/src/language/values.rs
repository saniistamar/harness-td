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
use crate::content::Weapon;
use std::collections::{HashMap, HashSet};

/// Hard per-capture eval budget — belt and braces under memoization. A legal
/// program (≤ `MAX_NODES` nodes, ≤ ~5 pins per capture) evaluates each node
/// once per capture and cannot approach this; the cap only fires if
/// evaluation ever regresses to re-walking graphs.
pub const EVAL_STEP_CAP: u32 = 10_000;

/// A captured value: number, bool, or weapon descriptor (016 D5 — weapons
/// are values the descriptor nodes produce and `flow.fire`/`value.lead`
/// consume).
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Value {
    Num(f64),
    Bool(bool),
    Weapon(&'static Weapon),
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
            Value::Weapon(_) => 0.0,
        }
    }
    pub fn boolean(self) -> bool {
        match self {
            Value::Bool(b) => b,
            Value::Num(v) => v.is_finite() && v != 0.0,
            Value::Weapon(_) => false,
        }
    }
    /// The weapon behind a descriptor value; anything else is None.
    pub fn weapon(self) -> Option<&'static Weapon> {
        match self {
            Value::Weapon(w) => Some(w),
            _ => None,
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

/// Evaluate a node's weapon input pin by name — always wired (compile
/// refuses an unwired weapon pin); a missing binding refuses here too.
pub fn eval_input_weapon(
    prog: &CompiledProgram,
    node_id: &str,
    pin: &str,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<&'static Weapon, String> {
    let node = prog.nodes.get(node_id).ok_or_else(|| format!("missing node {node_id}"))?;
    weapon_input(node, pin, prog, world, ctx)
}

/// Evaluate any value pin (the `any` seam): the value flows through with
/// its own type — the typed `value.if` consumes it as captured.
pub fn eval_input_any(
    prog: &CompiledProgram,
    node_id: &str,
    pin: &str,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<Value, String> {
    let node = prog.nodes.get(node_id).ok_or_else(|| format!("missing node {node_id}"))?;
    any_input(node, pin, prog, world, ctx)
}

fn weapon_input(
    node: &CompiledNode,
    pin: &str,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<&'static Weapon, String> {
    let Some(b) = node.inputs.get(pin) else {
        return Err(format!("weapon input {pin} missing on {}", node.id));
    };
    match &b.wire {
        Some((from, _)) => eval(prog, from, world, ctx)?
            .weapon()
            .ok_or_else(|| format!("weapon input {} fed a non-weapon value", node.id)),
        None => Err(format!("weapon input {} is unwired", node.id)),
    }
}

fn any_input(
    node: &CompiledNode,
    pin: &str,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    ctx: &mut EvalCtx,
) -> Result<Value, String> {
    use crate::language::types::FieldValue;
    let Some(b) = node.inputs.get(pin) else {
        return Ok(Value::Num(0.0));
    };
    match &b.wire {
        Some((from, _)) => eval(prog, from, world, ctx),
        None => Ok(match b.literal.as_ref() {
            Some(FieldValue::Bool(v)) => Value::Bool(*v),
            Some(l) => Value::Num(sanitize(l.as_number())),
            None => Value::Num(0.0),
        }),
    }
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
        // Lead rides the wired weapon descriptor (016 D5); the projectile
        // field retired with it.
        "value.lead" => {
            let weapon = weapon_input(node, "weapon", prog, world, ctx)?;
            Value::Num(world.lead_bearing(weapon))
        }
        "value.distance" => Value::Num(world.distance()),
        "value.count" => Value::Num(world.count()),
        "value.tick" => Value::Num(world.tick()),
        "value.resource" => Value::Num(world.resource()),
        "value.decision" => Value::Num(sanitize(ctx.decision)),
        // The tag read over the language's Tag variants (016 D6); the
        // no-target read returns false (016 D8).
        "value.target_tag" => {
            let tag = enum_field(node, "tag")
                .and_then(crate::language::types::Tag::parse)
                .ok_or_else(|| format!("value.target_tag {} carries an unknown tag", id))?;
            Value::Bool(world.target_tag(tag))
        }
        // Typed and eager (016 D7): both branches evaluate at the capture
        // and share one value type — compile refused the mismatch, so the
        // selection is a plain pick between captured values.
        "value.if" => {
            let cond = bool_input(node, "cond", prog, world, ctx)?;
            let then_v = any_input(node, "then", prog, world, ctx)?;
            let else_v = any_input(node, "else", prog, world, ctx)?;
            if cond {
                then_v
            } else {
                else_v
            }
        }
        // The weapon descriptors: constants over the weapon catalog — the
        // family's record, looked up through the node key (016 D5/P4.3).
        k if k.starts_with("weapon.") => {
            let weapon = crate::content::Content::shared()
                .weapon_for_descriptor(k)
                .ok_or_else(|| format!("not a value node {id}: {k}"))?;
            Value::Weapon(weapon)
        }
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
