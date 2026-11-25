//! Value node evaluation. Pure: reads only the WorldReader and the graph.
//! Unwired input pins read their literal (when the pin allows one) or 0/false.
//! Every numeric result passes through `sanitize` — no non-finite value ever
//! enters a frame (checked math, 002 D1).

use super::registry::{enum_field, field_num};
use super::types::{sanitize, CompiledProgram, CompiledNode, WorldReader};
use std::collections::HashSet;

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

/// Cycle guard for graphs that slipped past validation; defensive, like the
/// prototype's `seen` set.
pub fn eval(
    prog: &CompiledProgram,
    node_id: &str,
    world: &mut dyn WorldReader,
    seen: &mut HashSet<String>,
) -> Result<Value, String> {
    if seen.contains(node_id) {
        return Err(format!("value cycle at {node_id}"));
    }
    let Some(node) = prog.nodes.get(node_id) else {
        return Err(format!("missing value node {node_id}"));
    };
    seen.insert(node_id.to_owned());
    let out = eval_by_type(node, prog, world, seen);
    seen.remove(node_id);
    out
}

fn num_input(
    node: &CompiledNode,
    pin: &str,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    seen: &mut HashSet<String>,
) -> Result<f64, String> {
    let Some(b) = node.inputs.get(pin) else {
        return Ok(0.0);
    };
    match &b.wire {
        Some((from, _)) => Ok(sanitize(eval(prog, from, world, seen)?.num())),
        None => Ok(b.literal.as_ref().map(|l| sanitize(l.as_number())).unwrap_or(0.0)),
    }
}

/// Evaluate a flow node's numeric input pin by name (wire overrides literal).
pub fn eval_input_num(
    prog: &CompiledProgram,
    node_id: &str,
    pin: &str,
    world: &mut dyn WorldReader,
    seen: &mut HashSet<String>,
) -> Result<f64, String> {
    let node = prog.nodes.get(node_id).ok_or_else(|| format!("missing node {node_id}"))?;
    num_input(node, pin, prog, world, seen)
}

/// Evaluate a flow node's boolean input pin by name (wire overrides literal).
pub fn eval_input_bool(
    prog: &CompiledProgram,
    node_id: &str,
    pin: &str,
    world: &mut dyn WorldReader,
    seen: &mut HashSet<String>,
) -> Result<bool, String> {
    let node = prog.nodes.get(node_id).ok_or_else(|| format!("missing node {node_id}"))?;
    bool_input(node, pin, prog, world, seen)
}

fn bool_input(
    node: &CompiledNode,
    pin: &str,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    seen: &mut HashSet<String>,
) -> Result<bool, String> {
    let Some(b) = node.inputs.get(pin) else {
        return Ok(false);
    };
    match &b.wire {
        Some((from, _)) => Ok(eval(prog, from, world, seen)?.boolean()),
        None => Ok(b.literal.as_ref().map(|l| l.as_bool()).unwrap_or(false)),
    }
}

fn eval_by_type(
    node: &CompiledNode,
    prog: &CompiledProgram,
    world: &mut dyn WorldReader,
    seen: &mut HashSet<String>,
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
        "value.random" => {
            let min = num_input(node, "min", prog, world, seen)?;
            let max = num_input(node, "max", prog, world, seen)?;
            Value::Num(world.random(min, max))
        }
        "value.add" => Value::Num(sanitize(
            num_input(node, "a", prog, world, seen)? + num_input(node, "b", prog, world, seen)?,
        )),
        "value.sub" => Value::Num(sanitize(
            num_input(node, "a", prog, world, seen)? - num_input(node, "b", prog, world, seen)?,
        )),
        "value.mul" => Value::Num(sanitize(
            num_input(node, "a", prog, world, seen)? * num_input(node, "b", prog, world, seen)?,
        )),
        "value.div" => {
            let d = num_input(node, "b", prog, world, seen)?;
            Value::Num(if d == 0.0 { 0.0 } else { sanitize(num_input(node, "a", prog, world, seen)? / d) })
        }
        "value.mod" => {
            let d = num_input(node, "b", prog, world, seen)?;
            Value::Num(if d == 0.0 { 0.0 } else { sanitize(num_input(node, "a", prog, world, seen)? % d) })
        }
        "value.lt" => Value::Bool(
            num_input(node, "a", prog, world, seen)? < num_input(node, "b", prog, world, seen)?,
        ),
        "value.gt" => Value::Bool(
            num_input(node, "a", prog, world, seen)? > num_input(node, "b", prog, world, seen)?,
        ),
        "value.eq" => Value::Bool(
            num_input(node, "a", prog, world, seen)? == num_input(node, "b", prog, world, seen)?,
        ),
        "value.and" => Value::Bool(
            bool_input(node, "a", prog, world, seen)? && bool_input(node, "b", prog, world, seen)?,
        ),
        "value.or" => Value::Bool(
            bool_input(node, "a", prog, world, seen)? || bool_input(node, "b", prog, world, seen)?,
        ),
        "value.not" => Value::Bool(!bool_input(node, "a", prog, world, seen)?),
        other => return Err(format!("not a value node {id}: {other}")),
    })
}
