//! The program data model: plain JSON the module validates, stores, and
//! interprets. Wire shape matches the 001 prototype (`ProgramJson`) so the
//! editor and the push API speak the same format.

use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

/// Maximum nodes per program — the validator refuses anything larger.
pub const MAX_NODES: usize = 256;

/// Numeric clamp for checked math: NaN reads as 0, infinities clamp to ±CAP.
pub const NUM_CAP: f64 = 1e12;

#[derive(Deserialize, Serialize, Debug, Clone, PartialEq)]
pub struct ProgramJson {
    #[serde(default)]
    pub version: i64,
    #[serde(default)]
    pub nodes: Vec<NodeJson>,
    #[serde(default)]
    pub edges: Vec<EdgeJson>,
}

#[derive(Deserialize, Serialize, Debug, Clone, PartialEq)]
pub struct NodeJson {
    pub id: String,
    #[serde(rename = "type")]
    pub type_: String,
    #[serde(default)]
    pub x: f64,
    #[serde(default)]
    pub y: f64,
    #[serde(default)]
    pub fields: HashMap<String, FieldValue>,
}

#[derive(Deserialize, Serialize, Debug, Clone, PartialEq)]
pub struct EdgeJson {
    pub from: PinRef,
    pub to: PinRef,
}

#[derive(Deserialize, Serialize, Debug, Clone, PartialEq)]
pub struct PinRef {
    pub node: String,
    pub pin: String,
}

/// A literal field value: number, string, string list, or bool (JSON union).
#[derive(Debug, Clone, PartialEq)]
pub enum FieldValue {
    Num(f64),
    Str(String),
    /// A list of strings — the `decide.choice` options (006 P4). Only
    /// strings are legal elements; the deserializer refuses the rest.
    List(Vec<String>),
    Bool(bool),
}

impl Serialize for FieldValue {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        match self {
            FieldValue::Num(v) => s.serialize_f64(*v),
            FieldValue::Str(v) => s.serialize_str(v),
            FieldValue::List(v) => s.collect_seq(v),
            FieldValue::Bool(v) => s.serialize_bool(*v),
        }
    }
}

impl<'de> Deserialize<'de> for FieldValue {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'vi> serde::de::Visitor<'vi> for V {
            type Value = FieldValue;
            fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
                f.write_str("a number, string, string list, or boolean")
            }
            fn visit_f64<E>(self, v: f64) -> Result<Self::Value, E> {
                Ok(FieldValue::Num(v))
            }
            fn visit_u64<E: serde::de::Error>(self, v: u64) -> Result<Self::Value, E> {
                Ok(FieldValue::Num(v as f64))
            }
            fn visit_i64<E: serde::de::Error>(self, v: i64) -> Result<Self::Value, E> {
                Ok(FieldValue::Num(v as f64))
            }
            fn visit_str<E>(self, v: &str) -> Result<Self::Value, E> {
                Ok(FieldValue::Str(v.to_owned()))
            }
            fn visit_bool<E>(self, v: bool) -> Result<Self::Value, E> {
                Ok(FieldValue::Bool(v))
            }
            fn visit_seq<A: serde::de::SeqAccess<'vi>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut out = Vec::new();
                while let Some(el) = seq.next_element::<String>()? {
                    out.push(el);
                }
                Ok(FieldValue::List(out))
            }
        }
        d.deserialize_any(V)
    }
}

impl FieldValue {
    pub fn as_number(&self) -> f64 {
        match self {
            FieldValue::Num(v) if v.is_finite() => *v,
            FieldValue::Bool(b) => {
                if *b {
                    1.0
                } else {
                    0.0
                }
            }
            _ => 0.0,
        }
    }

    pub fn as_bool(&self) -> bool {
        match self {
            FieldValue::Bool(b) => *b,
            FieldValue::Num(v) => v.is_finite() && *v != 0.0,
            _ => false,
        }
    }

    /// The string behind a Str value; anything else reads as empty.
    pub fn as_str(&self) -> &str {
        match self {
            FieldValue::Str(s) => s,
            _ => "",
        }
    }

    /// The strings behind a List value; anything else reads as empty.
    pub fn as_list(&self) -> Vec<String> {
        match self {
            FieldValue::List(l) => l.clone(),
            _ => Vec::new(),
        }
    }
}

// ---- compiled form ----

#[derive(Debug, Clone, PartialEq)]
pub struct InputBinding {
    pub wire: Option<(String, String)>, // (node id, out pin name)
    pub literal: Option<FieldValue>,
}

#[derive(Debug, Clone)]
pub struct CompiledNode {
    pub id: String,
    /// Registry key, e.g. "flow.rotate".
    pub key: &'static str,
    pub ticks: Option<u32>,
    /// Input pin name -> binding (wire and/or literal fallback).
    pub inputs: HashMap<String, InputBinding>,
    /// Exec output pin name -> target node id (None when unwired).
    pub exec_out: HashMap<String, Option<String>>,
    /// Validated node fields (projectile, value, mode) keyed by field name.
    pub fields: HashMap<String, FieldValue>,
}

#[derive(Debug, Clone)]
pub struct CompiledProgram {
    pub nodes: HashMap<String, CompiledNode>,
    pub start_id: String,
    /// The JSON this program was compiled from — the row's active program
    /// rides on the runtime so a consumed hot swap persists.
    pub source: String,
}

// ---- decide nodes (006 D3): the oracle question model ----

/// The question primitives, one per decide node kind. Rides the request row
/// (as its snake-case name) and the runner's job payload.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DecisionKind {
    /// `decide.noul` — yes/no.
    Noul,
    /// `decide.choice` — one of the configured options.
    Choice,
    /// `decide.score` — a number in the configured scale.
    Score,
}

impl DecisionKind {
    pub fn as_str(self) -> &'static str {
        match self {
            DecisionKind::Noul => "noul",
            DecisionKind::Choice => "choice",
            DecisionKind::Score => "score",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "noul" => Some(DecisionKind::Noul),
            "choice" => Some(DecisionKind::Choice),
            "score" => Some(DecisionKind::Score),
            _ => None,
        }
    }
}

/// A decide answer, kind-tagged: noul answers bool, choice answers an option
/// index, score answers a number. The row shape mirrors this (tables.rs
/// `DecideAnswerTag`) — the pure core keeps no spacetime types.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum DecisionAnswer {
    Bool(bool),
    Index(u32),
    Num(f64),
}

impl DecisionAnswer {
    /// The answer as the `value.decision` read: bool as 1/0, index as the
    /// zero-based ordinal, number as itself.
    pub fn as_f64(self) -> f64 {
        match self {
            DecisionAnswer::Bool(b) => {
                if b {
                    1.0
                } else {
                    0.0
                }
            }
            DecisionAnswer::Index(i) => i as f64,
            DecisionAnswer::Num(v) => v,
        }
    }
}

/// A pending oracle question emitted by a decide frame at capture. The Host
/// queues it; the module side writes the `decide_requests` row (dedup by
/// digest happens there — the frame never sees rows).
#[derive(Debug, Clone, PartialEq)]
pub struct DecisionRequest {
    pub module_id: u32,
    pub node_id: String,
    pub kind: DecisionKind,
    /// The node's captured value pins, serialized in declared-pin order.
    pub state: String,
    pub instructions: String,
    pub options: Vec<String>,
    /// `decide.score` scale bounds; 0/0 for the other kinds.
    pub min: f64,
    pub max: f64,
    /// sha256 over the salted, question-complete tuple (module id, node id,
    /// kind, state, options, instructions, scale bounds) — see
    /// `interpret::decision_digest`.
    pub digest: String,
    /// The tick the question was captured on (the row's `requested_at`).
    pub requested_at: u64,
}

/// Read-only view of the world the value nodes sample, plus the module's
/// target context (`flow.target` selects which enemy bearing/lead/distance
/// read). `random` mutates the world's deterministic PRNG state, hence `&mut`.
pub trait WorldReader {
    fn heading(&self) -> f64;
    fn bearing(&self) -> f64;
    /// Intercept bearing to the selected enemy for the wired weapon
    /// descriptor (016 D5: lead rides the weapon; `direct` and `none`
    /// return the direct bearing).
    fn lead_bearing(&mut self, weapon: &crate::content::Weapon) -> f64;
    fn distance(&mut self) -> f64;
    /// The selected enemy's tag read (016 D6); `false` under a no-target
    /// read (016 D8).
    fn target_tag(&self, tag: Tag) -> bool;
    fn count(&self) -> f64;
    fn tick(&self) -> f64;
    fn resource(&self) -> f64;
    fn random(&mut self, min: f64, max: f64) -> f64;
    /// The pending answer for a decide digest, if one arrived between ticks
    /// (hydrated from the answers table ahead of the sim build). Taking it
    /// consumes it: one answer feeds exactly one frame.
    fn decision_answer(&mut self, digest: &str) -> Option<DecisionAnswer>;
    /// The per-world digest salt (006 R3): the private 32 bytes every
    /// decide digest is keyed with, read straight through the reader so the
    /// interpreter never sees the row itself. Fixed per world — set once at
    /// init, never rotated.
    fn digest_salt(&self) -> [u8; 32];
}

/// The module's effect interface into the world.
pub trait Host {
    /// Projectile names are registry constants ("bolt"/"shell"/"beam").
    fn spawn(&mut self, weapon: &'static str, heading_deg: f64);
    /// Economy: a completed `flow.move` charges a wave-scaled cost.
    fn charge_move(&mut self);
    /// A decide frame captured its question: queue the request row (the
    /// module side dedups by digest — a re-pend on a live request writes
    /// nothing).
    fn pend_decision(&mut self, request: DecisionRequest);
    /// A decide frame timed out and drew its fallback from the hidden
    /// stream (D5: the draw consumes the stream, never feeds it). The
    /// module side writes the public fallback answer row and raises
    /// `worlds.oracle_degraded`.
    fn fallback_decision(&mut self, digest: String, answer: DecisionAnswer);
}

/// Checked math: NaN reads as 0, infinities clamp to ±NUM_CAP. Nothing
/// non-finite ever enters a frame.
pub fn sanitize(v: f64) -> f64 {
    if v.is_nan() {
        0.0
    } else if v > NUM_CAP {
        NUM_CAP
    } else if v < -NUM_CAP {
        -NUM_CAP
    } else {
        v
    }
}

/// Wrap degrees into [0, 360).
pub fn wrap(deg: f64) -> f64 {
    ((deg % 360.0) + 360.0) % 360.0
}

// ---- the program-language catalogue model (019 D7) ----

/// The vocabulary the authored `data/game/nodes.json` carries and the
/// runtime registry resolves against. Serialization is camelCase; the
/// shapes mirror `data/schema/_defs.schema.json`'s `$defs` one to one, so
/// a struct↔schema disagreement is a red schema test.

// ---- the language's world-facing vocabularies ----

/// The enemy tag axis (016 D6): the LANGUAGE owns the enum; the enemy
/// catalog's tags are a subset of it, and `value.target_tag`'s field
/// options are exactly these variants (the content constructor pins it).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum Tag {
    Fast,
    Single,
    Thin,
    Slow,
    Heavy,
    Shield,
    BeamResistant,
}

impl Tag {
    /// Every variant, in declaration order — the canonical option list.
    pub fn all() -> &'static [Tag] {
        &[
            Tag::Fast,
            Tag::Single,
            Tag::Thin,
            Tag::Slow,
            Tag::Heavy,
            Tag::Shield,
            Tag::BeamResistant,
        ]
    }

    /// The variant's artifact string.
    pub fn as_str(self) -> &'static str {
        match self {
            Tag::Fast => "fast",
            Tag::Single => "single",
            Tag::Thin => "thin",
            Tag::Slow => "slow",
            Tag::Heavy => "heavy",
            Tag::Shield => "shield",
            Tag::BeamResistant => "beamResistant",
        }
    }

    /// Parse an artifact string (the `value.target_tag` field's options).
    pub fn parse(s: &str) -> Option<Tag> {
        Tag::all().iter().copied().find(|t| t.as_str() == s)
    }
}

/// What a pin carries: an exec edge, a number, a bool, a weapon descriptor,
/// or `any` — `value.if`'s polymorphic pins, which compile resolves to one
/// shared value type (number, bool or weapon; 016 D7).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PinKind {
    Exec,
    Number,
    Bool,
    Weapon,
    Any,
}

impl PinKind {
    /// A literal field can fill this pin in: numbers and bools, never a
    /// weapon (a descriptor is only ever wired) and never an exec edge.
    pub fn accepts_literal(self) -> bool {
        matches!(self, PinKind::Number | PinKind::Bool | PinKind::Any)
    }
}

/// Pin direction.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Dir {
    In,
    Out,
}

/// What a field holds. `enum` values must be one of the def's options.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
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
pub enum Group {
    Flow,
    Value,
}

/// One pin of a node definition.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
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
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FieldDef {
    pub key: String,
    pub kind: FieldKind,
    /// The legal values for an `enum` field; empty for the other kinds.
    pub options: Vec<String>,
}

/// A node definition: one entry of the language catalogue. `ticks` is the
/// intrinsic flow cost (`None` for dynamic-cost flow nodes and for value
/// nodes, which are free); `energy` is the node's draw on the module's
/// energy budget.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NodeDef {
    pub key: String,
    pub group: Group,
    pub ticks: Option<u32>,
    pub energy: u32,
    pub pins: Vec<PinDef>,
    pub fields: Vec<FieldDef>,
    /// The tech node that unlocks this node type, when it is not available
    /// from boot (the utility branch: target modes, the decide family).
    /// Schema-optional; the data carries it only where one applies.
    #[serde(default)]
    pub unlock: Option<String>,
}

/// A program node instance — the scorecard's embedded reference programs.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Node {
    pub id: String,
    pub type_key: String,
    pub x: f64,
    pub y: f64,
    /// Literal field values. `BTreeMap` keeps the emitted artifact
    /// byte-deterministic. Schema-optional (a bare start node has none).
    #[serde(default)]
    pub fields: BTreeMap<String, serde_json::Value>,
}

/// A program edge: node id to node id, pin name to pin name.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Edge {
    pub from: String,
    pub to: String,
    pub from_port: String,
    pub to_port: String,
}

/// A program graph — the content model (the wire shape stays
/// [`ProgramJson`]/[`NodeJson`] with the 001 prototype's nested pin refs).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Program {
    pub version: u32,
    pub nodes: Vec<Node>,
    pub edges: Vec<Edge>,
}
