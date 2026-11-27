//! The node catalogue. Flow nodes execute; value nodes are pure functions.
//! The authored definitions live in `data/game/nodes.json`, parsed once
//! into the content singleton; the runtime reads them through here. Tick
//! costs are data — retuning is a catalog edit, not a code change (018 D7).

use super::types::{CompiledNode, CompiledProgram, DecisionKind, FieldValue};

pub const START: &str = "flow.start";
pub const ROTATE: &str = "flow.rotate";
pub const FIRE: &str = "flow.fire";
pub const WAIT: &str = "flow.wait";
pub const IF: &str = "flow.if";
pub const MOVE: &str = "flow.move";
pub const INIT: &str = "flow.init";
pub const TARGET: &str = "flow.target";

/// The decide family (006 D3): flow nodes that consult the oracle queue.
pub const DECIDE_NOUL: &str = "decide.noul";
pub const DECIDE_CHOICE: &str = "decide.choice";
pub const DECIDE_SCORE: &str = "decide.score";

/// Tick cost of one decide consultation (2 s of module attention). A
/// pending frame re-pends on this cost each attempt; worst-case occupancy
/// is the timeout — 200 ticks (10 s) — after which the frame falls back to
/// a hidden-stream draw (see `interpret::DECIDE_TIMEOUT_TICKS`). The
/// catalog's decide defs must carry the same cost (the content
/// constructor pins it).
pub const DECIDE_TICKS: u32 = 40;

/// The sim's implemented weapons — the runtime's `flow.fire` /
/// `value.lead` options. The content constructor pins the catalog's
/// options to exactly this list (and each option to a weapon id).
pub const PROJECTILES: &[&str] = &["bolt", "shell", "beam"];

/// The target-selection policies — the runtime's `flow.target` options.
pub const TARGET_MODES: &[&str] = &["nearest", "strongest", "advanced"];

// The catalogue vocabulary types (serde mirrors of the schema's $defs).
pub use super::types::{Dir, FieldDef, FieldKind, Group, NodeDef, PinDef, PinKind};

/// The whole authored catalog, in file order.
pub fn catalog() -> &'static [NodeDef] {
    &crate::content::Content::shared().nodes
}

/// The authored definition for one node key.
pub fn node_type(key: &str) -> Option<&'static NodeDef> {
    catalog().iter().find(|t| t.key == key)
}

pub fn field_num(node: &CompiledNode, key: &str) -> f64 {
    node.fields.get(key).map(|v| v.as_number()).unwrap_or(0.0)
}

/// The node's free-string field (instructions); missing reads as empty.
pub fn field_str<'a>(node: &'a CompiledNode, key: &str) -> &'a str {
    node.fields.get(key).map(|v| v.as_str()).unwrap_or("")
}

/// The node's string-list field (choice options); missing reads as empty.
pub fn field_list(node: &CompiledNode, key: &str) -> Vec<String> {
    node.fields.get(key).map(|v| v.as_list()).unwrap_or_default()
}

/// True for the decide family (006 D3) — the oracle-queue flow nodes.
pub fn is_decide(key: &str) -> bool {
    key.starts_with("decide.")
}

/// The question primitive behind a decide node key.
pub fn decide_kind(key: &str) -> Option<DecisionKind> {
    let suffix = key.strip_prefix("decide.")?;
    match suffix {
        "noul" => Some(DecisionKind::Noul),
        "choice" => Some(DecisionKind::Choice),
        "score" => Some(DecisionKind::Score),
        _ => None,
    }
}

/// Resolve an enum field ("bolt"/"nearest"/...) to its 'static option string.
/// The options live in the content singleton, so the match carries the
/// 'static lifetime. Returns None when absent (callers apply their default).
pub fn enum_field(node: &CompiledNode, key: &str) -> Option<&'static str> {
    let FieldValue::Str(s) = node.fields.get(key)? else {
        return None;
    };
    let def = node_type(node.key).expect("compiled node key exists");
    let options = &def
        .fields
        .iter()
        .find(|f| f.key == key)
        .expect("enum field key exists")
        .options;
    options.iter().find(|o| o.as_str() == s.as_str()).map(|o| o.as_str())
}

pub fn program_start(prog: &CompiledProgram) -> &str {
    &prog.start_id
}
