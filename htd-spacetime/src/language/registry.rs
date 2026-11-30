//! The node catalogue. Flow nodes execute; value nodes are pure functions.
//! The authored definitions live in `data/game/nodes.json`, parsed once
//! into the content singleton; the runtime reads them through here. Tick
//! costs are data — retuning is a catalog edit, not a code change (019 D7).

use super::types::{CompiledNode, CompiledProgram, FieldValue};

pub const START: &str = "flow.start";
pub const ROTATE: &str = "flow.rotate";
pub const FIRE: &str = "flow.fire";
pub const WAIT: &str = "flow.wait";
pub const IF: &str = "flow.if";
pub const MOVE: &str = "flow.move";
pub const INIT: &str = "flow.init";
pub const TARGET: &str = "flow.target";
/// The typed conditional value (016 D7): its branches share one value type.
pub const IF_VALUE: &str = "value.if";

/// The sim's implemented weapons — the ids `flow.fire` delivers at runtime,
/// each through a shape the sim implements (beam hitscan, bolt projectile,
/// shell splash, wave cone). The content constructor pins every id to a
/// `weapons.json` record with that shape.
pub const PROJECTILES: &[&str] = &["bolt", "shell", "beam", "wave"];

/// The target-selection policies — the selectors `TowerReader::select`
/// implements; `flow.target`'s authored options pin to this list, and the
/// tower default is the catalog's first mode (`default_target_mode`).
pub const TARGET_MODES: &[&str] = &["nearest", "strongest", "advanced"];

/// The node keys the interpreter implements — the canary record (019 P4.6).
/// `canary_proves_the_catalog_is_implemented` pins this to `nodes.json`
/// exactly, and compile refuses a catalog key missing here
/// (`E_UNKNOWN_NODE`), so a data-side addition the runtime lacks fails the
/// publish instead of silently no-oping mid-wave.
pub const INTERPRETED: &[&str] = &[
    START,
    ROTATE,
    FIRE,
    WAIT,
    IF,
    MOVE,
    INIT,
    TARGET,
    "value.constant",
    "value.heading",
    "value.bearing",
    "value.lead",
    "value.distance",
    "value.count",
    "value.tick",
    "value.resource",
    "value.random",
    "value.add",
    "value.sub",
    "value.mul",
    "value.div",
    "value.mod",
    "value.lt",
    "value.gt",
    "value.eq",
    "value.and",
    "value.or",
    "value.not",
    "value.if",
    "value.target_tag",
    "weapon.beam",
    "weapon.bullet",
    "weapon.wave",
    "weapon.grenade",
];

/// The tower's boot target mode: the catalog's first authored mode
/// (019 P4.2 — the policy vocabulary and its default live in nodes.json).
pub fn default_target_mode() -> &'static str {
    crate::content::Content::shared()
        .target_modes()
        .first()
        .map(String::as_str)
        .unwrap_or(TARGET_MODES[0])
}

// The catalogue vocabulary types (serde mirrors of the schema's $defs).
pub use super::types::{Dir, FieldDef, FieldKind, Group, NodeDef, PinDef, PinKind};

/// The whole authored catalog, in file order.
pub fn catalog() -> &'static [NodeDef] {
    &crate::content::Content::shared().nodes
}

/// True when the interpreter implements the key (the P4.6 canary record).
pub fn is_implemented(key: &str) -> bool {
    INTERPRETED.contains(&key)
}

/// The authored definition for one node key.
pub fn node_type(key: &str) -> Option<&'static NodeDef> {
    catalog().iter().find(|t| t.key == key)
}

pub fn field_num(node: &CompiledNode, key: &str) -> f64 {
    node.fields.get(key).map(|v| v.as_number()).unwrap_or(0.0)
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
