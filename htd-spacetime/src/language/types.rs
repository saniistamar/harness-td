//! The program data model: plain JSON the module validates, stores, and
//! interprets. Wire shape matches the 001 prototype (`ProgramJson`) so the
//! editor and the push API speak the same format.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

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

/// A literal field value: number, string, or bool (JSON union).
#[derive(Debug, Clone, PartialEq)]
pub enum FieldValue {
    Num(f64),
    Str(String),
    Bool(bool),
}

impl Serialize for FieldValue {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        match self {
            FieldValue::Num(v) => s.serialize_f64(*v),
            FieldValue::Str(v) => s.serialize_str(v),
            FieldValue::Bool(v) => s.serialize_bool(*v),
        }
    }
}

impl<'de> Deserialize<'de> for FieldValue {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl serde::de::Visitor<'_> for V {
            type Value = FieldValue;
            fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
                f.write_str("a number, string, or boolean")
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
            fn visit_str<E: serde::de::Error>(self, v: &str) -> Result<Self::Value, E> {
                Ok(FieldValue::Str(v.to_owned()))
            }
            fn visit_bool<E>(self, v: bool) -> Result<Self::Value, E> {
                Ok(FieldValue::Bool(v))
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

/// Read-only view of the world the value nodes sample, plus the module's
/// target context (`flow.target` selects which enemy bearing/lead/distance
/// read). `random` mutates the world's deterministic PRNG state, hence `&mut`.
pub trait WorldReader {
    fn heading(&self) -> f64;
    fn bearing(&self) -> f64;
    /// Intercept bearing to the selected enemy for the named projectile.
    fn lead_bearing(&mut self, projectile: &str) -> f64;
    fn distance(&mut self) -> f64;
    fn count(&self) -> f64;
    fn tick(&self) -> f64;
    fn resource(&self) -> f64;
    fn random(&mut self, min: f64, max: f64) -> f64;
}

/// The module's effect interface into the world.
pub trait Host {
    /// Projectile names are registry constants ("bolt"/"shell"/"beam").
    fn spawn(&mut self, projectile: &'static str, heading_deg: f64);
    /// Economy: a completed `flow.move` charges a wave-scaled cost.
    fn charge_move(&mut self);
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
