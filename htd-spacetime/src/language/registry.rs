//! The node catalogue. Flow nodes execute; value nodes are pure functions.
//! Tick costs live here as data — retuning is a table edit, not a code change.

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
/// a hidden-stream draw (see `interpret::DECIDE_TIMEOUT_TICKS`).
pub const DECIDE_TICKS: u32 = 40;

pub const PROJECTILES: &[&str] = &["bolt", "shell", "beam"];
pub const TARGET_MODES: &[&str] = &["nearest", "strongest", "advanced"];

pub struct PinDef {
    pub name: &'static str,
    pub kind: PinKind,
    pub dir: Dir,
    /// Input pins with literal:true also accept a literal value (wire overrides).
    pub literal: bool,
}

#[derive(PartialEq, Eq, Clone, Copy, Debug)]
pub enum PinKind {
    Exec,
    Number,
    Bool,
}

#[derive(PartialEq, Eq, Clone, Copy, Debug)]
pub enum Dir {
    In,
    Out,
}

pub struct FieldDef {
    pub key: &'static str,
    pub kind: FieldKind,
    pub options: &'static [&'static str],
}

#[derive(PartialEq, Eq, Clone, Copy, Debug)]
pub enum FieldKind {
    Number,
    Bool,
    /// An enum: the value must be one of the def's static options.
    Enum,
    /// A free string (no option restriction) — `instructions`.
    Str,
    /// A list of strings — `decide.choice` options (validated 2–4, unique,
    /// non-empty by the compiler's decide rules).
    StrList,
}

pub struct NodeType {
    pub key: &'static str,
    pub group: Group,
    /// Intrinsic tick cost for flow nodes; None for nodes with dynamic cost
    /// (`wait` derives cost from its t input, `move` from distance).
    pub ticks: Option<u32>,
    pub pins: &'static [PinDef],
    pub fields: &'static [FieldDef],
}

#[derive(PartialEq, Eq, Clone, Copy, Debug)]
pub enum Group {
    Flow,
    Value,
}

const IN: PinDef = PinDef { name: "in", kind: PinKind::Exec, dir: Dir::In, literal: false };
const NEXT_OUT: PinDef = PinDef { name: "next", kind: PinKind::Exec, dir: Dir::Out, literal: false };

const fn num_in(name: &'static str) -> PinDef {
    PinDef { name, kind: PinKind::Number, dir: Dir::In, literal: true }
}
const fn bool_in(name: &'static str) -> PinDef {
    PinDef { name, kind: PinKind::Bool, dir: Dir::In, literal: true }
}
const fn num_out() -> PinDef {
    PinDef { name: "out", kind: PinKind::Number, dir: Dir::Out, literal: false }
}
const fn bool_out() -> PinDef {
    PinDef { name: "out", kind: PinKind::Bool, dir: Dir::Out, literal: false }
}

pub const NODE_TYPES: &[NodeType] = &[
    // ---- flow ----
    NodeType { key: START, group: Group::Flow, ticks: Some(0), pins: &[NEXT_OUT], fields: &[] },
    NodeType {
        key: ROTATE,
        group: Group::Flow,
        ticks: Some(6),
        pins: &[IN, num_in("deg"), NEXT_OUT],
        fields: &[],
    },
    NodeType {
        key: FIRE,
        group: Group::Flow,
        ticks: Some(4),
        pins: &[IN, NEXT_OUT],
        fields: &[FieldDef { key: "projectile", kind: FieldKind::Enum, options: PROJECTILES }],
    },
    NodeType {
        key: WAIT,
        group: Group::Flow,
        ticks: None,
        pins: &[IN, num_in("t"), NEXT_OUT],
        fields: &[],
    },
    NodeType {
        key: IF,
        group: Group::Flow,
        ticks: Some(1),
        pins: &[
            IN,
            bool_in("cond"),
            PinDef { name: "true", kind: PinKind::Exec, dir: Dir::Out, literal: false },
            PinDef { name: "false", kind: PinKind::Exec, dir: Dir::Out, literal: false },
        ],
        fields: &[],
    },
    // NEW (002 D1): move toward a point at a slow baseline speed.
    NodeType {
        key: MOVE,
        group: Group::Flow,
        ticks: None,
        pins: &[IN, num_in("x"), num_in("y"), NEXT_OUT],
        fields: &[],
    },
    // NEW (002 D1): per-load init latch — `next` fires once per program load,
    // `after` runs on every later pass (typically unwired: dead end, idle, loop).
    NodeType {
        key: INIT,
        group: Group::Flow,
        ticks: Some(1),
        pins: &[
            IN,
            PinDef { name: "next", kind: PinKind::Exec, dir: Dir::Out, literal: false },
            PinDef { name: "after", kind: PinKind::Exec, dir: Dir::Out, literal: false },
        ],
        fields: &[],
    },
    // NEW (002 D1): target selection; the chosen enemy becomes this module's
    // target context for bearing/lead/distance reads.
    NodeType {
        key: TARGET,
        group: Group::Flow,
        ticks: Some(1),
        pins: &[IN, NEXT_OUT],
        fields: &[FieldDef { key: "mode", kind: FieldKind::Enum, options: TARGET_MODES }],
    },
    // ---- decide (006 D3): the oracle queue family, tick cost 40 ----
    // Yes/no through the queue. The captured `a`/`b` value pins serialize
    // into the request's state string; the answer routes the true/false
    // exec outs. Unanswered past the timeout, the answer is a hidden-stream
    // fallback bit (006 D5).
    NodeType {
        key: DECIDE_NOUL,
        group: Group::Flow,
        ticks: Some(DECIDE_TICKS),
        pins: &[
            IN,
            num_in("a"),
            num_in("b"),
            PinDef { name: "true", kind: PinKind::Exec, dir: Dir::Out, literal: false },
            PinDef { name: "false", kind: PinKind::Exec, dir: Dir::Out, literal: false },
        ],
        fields: &[FieldDef { key: "instructions", kind: FieldKind::Str, options: &[] }],
    },
    // One-of-N: 2–4 configured options, one exec out per option (the outs
    // are named by the option strings themselves — synthesized at compile).
    NodeType {
        key: DECIDE_CHOICE,
        group: Group::Flow,
        ticks: Some(DECIDE_TICKS),
        pins: &[IN],
        fields: &[
            FieldDef { key: "instructions", kind: FieldKind::Str, options: &[] },
            FieldDef { key: "options", kind: FieldKind::StrList, options: &[] },
        ],
    },
    // Scale question: min/max config fields; the answer is exposed to later
    // value nodes through `value.decision`. One exec out (`next`).
    NodeType {
        key: DECIDE_SCORE,
        group: Group::Flow,
        ticks: Some(DECIDE_TICKS),
        pins: &[IN, NEXT_OUT],
        fields: &[
            FieldDef { key: "instructions", kind: FieldKind::Str, options: &[] },
            FieldDef { key: "min", kind: FieldKind::Number, options: &[] },
            FieldDef { key: "max", kind: FieldKind::Number, options: &[] },
        ],
    },
    // ---- value ----
    NodeType {
        key: "value.constant",
        group: Group::Value,
        ticks: Some(1),
        pins: &[num_out()],
        fields: &[FieldDef { key: "value", kind: FieldKind::Number, options: &[] }],
    },
    NodeType { key: "value.heading", group: Group::Value, ticks: Some(1), pins: &[num_out()], fields: &[] },
    NodeType { key: "value.bearing", group: Group::Value, ticks: Some(1), pins: &[num_out()], fields: &[] },
    NodeType {
        key: "value.lead",
        group: Group::Value,
        ticks: Some(1),
        pins: &[num_out()],
        fields: &[FieldDef { key: "projectile", kind: FieldKind::Enum, options: PROJECTILES }],
    },
    NodeType { key: "value.distance", group: Group::Value, ticks: Some(1), pins: &[num_out()], fields: &[] },
    NodeType { key: "value.count", group: Group::Value, ticks: Some(1), pins: &[num_out()], fields: &[] },
    NodeType { key: "value.tick", group: Group::Value, ticks: Some(1), pins: &[num_out()], fields: &[] },
    // NEW (002 D1): the economy read.
    NodeType { key: "value.resource", group: Group::Value, ticks: Some(1), pins: &[num_out()], fields: &[] },
    // NEW (006 P4): the last consumed `decide.score` answer, as a number.
    NodeType { key: "value.decision", group: Group::Value, ticks: Some(1), pins: &[num_out()], fields: &[] },
    NodeType {
        key: "value.random",
        group: Group::Value,
        ticks: Some(1),
        pins: &[num_in("min"), num_in("max"), num_out()],
        fields: &[],
    },
    NodeType { key: "value.add", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), num_out()], fields: &[] },
    NodeType { key: "value.sub", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), num_out()], fields: &[] },
    NodeType { key: "value.mul", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), num_out()], fields: &[] },
    NodeType { key: "value.div", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), num_out()], fields: &[] },
    NodeType { key: "value.mod", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), num_out()], fields: &[] },
    NodeType { key: "value.lt", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), bool_out()], fields: &[] },
    NodeType { key: "value.gt", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), bool_out()], fields: &[] },
    NodeType { key: "value.eq", group: Group::Value, ticks: Some(1), pins: &[num_in("a"), num_in("b"), bool_out()], fields: &[] },
    NodeType { key: "value.and", group: Group::Value, ticks: Some(1), pins: &[bool_in("a"), bool_in("b"), bool_out()], fields: &[] },
    NodeType { key: "value.or", group: Group::Value, ticks: Some(1), pins: &[bool_in("a"), bool_in("b"), bool_out()], fields: &[] },
    NodeType { key: "value.not", group: Group::Value, ticks: Some(1), pins: &[bool_in("a"), bool_out()], fields: &[] },
];

pub fn node_type(key: &str) -> Option<&'static NodeType> {
    NODE_TYPES.iter().find(|t| t.key == key)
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
/// Returns None when absent (callers apply their default).
pub fn enum_field(node: &CompiledNode, key: &str) -> Option<&'static str> {
    let FieldValue::Str(s) = node.fields.get(key)? else {
        return None;
    };
    let def = node_type(node.key).expect("compiled node key exists");
    let options = def
        .fields
        .iter()
        .find(|f| f.key == key)
        .map(|f| f.options)
        .expect("enum field key exists");
    options.iter().copied().find(|o| *o == s.as_str())
}

pub fn program_start(prog: &CompiledProgram) -> &str {
    &prog.start_id
}
