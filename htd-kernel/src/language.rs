//! The program-language vocabulary: pins, fields, node definitions and the
//! program graph shape. The stdb re-exports the projectile and target-mode
//! constants from here; its runtime `NODE_TYPES` stays a separate
//! hand-written catalog until the first implementation merges it. The
//! authored `nodes.json` is the design catalog the decks and client read.
//!
//! Serialization is camelCase (matching the artifact JSON the editor and the
//! decks read). `JsonSchema` derives ride the native-only `schema` feature:
//! the wasm cdylib never pulls schemars.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// What a pin carries: an exec edge, a number, or a bool.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum PinKind {
    Exec,
    Number,
    Bool,
}

/// The legacy projectile keys the 002/006 runtime implements. The stdb's
/// registry re-exports these; the content catalog's `flow.fire` options
/// must match them.
pub const PROJECTILES: &[&str] = &["bolt", "shell", "beam"];

/// The target-selection policies. The stdb's registry re-exports these;
/// the content catalog's `flow.target` options must match them.
pub const TARGET_MODES: &[&str] = &["nearest", "strongest", "advanced"];

/// Pin direction.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum Dir {
    In,
    Out,
}

/// What a field holds. `enum` values must be one of the def's options.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum FieldKind {
    Number,
    Bool,
    Enum,
    /// A free string (no option restriction) — `instructions`.
    Str,
    /// A list of strings — `decide.choice` options.
    StrList,
}

/// Catalogue group: flow nodes execute; value nodes are pure functions.
/// The decide family is flow group (it costs ticks, like every flow node).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum Group {
    Flow,
    Value,
}

/// One pin of a node definition.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct PinDef {
    pub name: String,
    pub kind: PinKind,
    pub dir: Dir,
    /// Input pins with `literal: true` also accept a literal value (the
    /// wire overrides it).
    pub literal: bool,
}

/// One config field of a node definition.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct FieldDef {
    pub key: String,
    pub kind: FieldKind,
    /// The legal values for an `enum` field; empty for the other kinds.
    pub options: Vec<String>,
}

/// A node definition: one entry of the language catalogue (`nodes.json`).
/// `ticks` is the intrinsic flow cost (`None` for dynamic-cost flow nodes
/// and for value nodes, which are free); `energy` is the node's draw on the
/// module's energy budget.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct NodeDef {
    pub key: String,
    pub group: Group,
    pub ticks: Option<u32>,
    pub energy: u32,
    pub pins: Vec<PinDef>,
    pub fields: Vec<FieldDef>,
    /// The tech node that unlocks this node type, when it is not available
    /// from boot (the utility branch: target modes, the decide family).
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub unlock: Option<String>,
}

/// A program node instance.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Node {
    pub id: String,
    pub type_key: String,
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub x: f64,
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub y: f64,
    /// Literal field values. `BTreeMap` keeps the emitted artifact
    /// byte-deterministic.
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub fields: BTreeMap<String, serde_json::Value>,
}

/// A program edge: node id to node id, pin name to pin name.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Edge {
    pub from: String,
    pub to: String,
    pub from_port: String,
    pub to_port: String,
}

/// A program graph (the content model; the stdb's wire shape keeps the
/// 001 prototype's nested pin refs).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Program {
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub version: u32,
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub nodes: Vec<Node>,
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub edges: Vec<Edge>,
}
