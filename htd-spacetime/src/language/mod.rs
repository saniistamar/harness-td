//! The turret-program language: a port of the 001 prototype engine
//! (`prototype/src/engine/`) to Rust, plus the baseline extensions from
//! journal harness-td/002 D1: `flow.move`, `flow.init` (per-load latch),
//! `flow.target` (target-selection family), `value.resource`, structured
//! refusal codes, and checked math.

pub mod compile;
pub mod interpret;
pub mod registry;
pub mod types;
pub mod values;

#[cfg(test)]
mod tests;

pub use compile::{compile, CompileError};
pub use interpret::{Frame, Runtime, FRAME_EMPTY};
pub use types::{CompiledNode, CompiledProgram, FieldValue, InputBinding};
