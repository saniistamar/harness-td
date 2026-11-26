//! The Rust→client snapshot (W6): one JSON file the TS side pins against, so
//! the hand-copied mirrors (node catalogue, caps, refusal vocabulary,
//! tuning constants) drift loud on a Rust-side change instead of silently.
//!
//! Re-emit after a schema/cap/code change:
//! `cd htd-spacetime && HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot`
//! and commit `htd-web/src/rust_snapshot.json` with the module change.

#[cfg(test)]
use crate::language::registry::NODE_TYPES;
#[cfg(test)]
use crate::language::types::MAX_NODES;
#[cfg(test)]
use crate::reducers::MAX_PROGRAM_BYTES;
#[cfg(test)]
use crate::world::{BASE_ENEMY_HP, INTEGRITY_MAX, TICK_MS, WAVE_DURATION_TICKS, WAVE_SCALE};

#[cfg(test)]
use serde_json::json;

/// The refusal-code vocabulary the module can emit (compile.rs, interpret.rs,
/// reducers.rs). `refusal_codes_are_complete` proves this list covers every
/// literal in the sources, so a new code without a snapshot entry is a red
/// test.
#[cfg(test)]
pub const REFUSAL_CODES: &[&str] = &[
    "E_MALFORMED",
    "E_VERSION",
    "E_TOO_LARGE",
    "E_DUP_ID",
    "E_UNKNOWN_NODE",
    "E_START_COUNT",
    "E_FIELD",
    "E_LITERAL",
    "E_BAD_PIN",
    "E_KIND_MISMATCH",
    "E_MULTI_OUT",
    "E_MULTI_IN",
    "E_SELF_LOOP",
    "E_CYCLE",
    "E_DIV_ZERO",
    "E_EVAL_BUDGET",
    "E_NO_MODULE",
    "E_NO_WORLD",
    "E_MODULE_CAP",
    "E_TOWER",
    "E_POOR",
    // 006 P4a — the decide grammar (compile.rs), appended in rule order.
    "E_DECIDE_OPTIONS",
    "E_DECIDE_INSTRUCTIONS",
    "E_DECIDE_SCALE",
    // 006 P4c — the oracle queue's system surface (oracle.rs).
    "E_NO_CLAIM",
    "E_BAD_TOKEN",
    "E_NO_REQUEST",
    "E_ANSWERED",
    "E_BAD_SOURCE",
    // 006 P4 fix — R5's operator-material shape refusal (rotate_seed).
    "E_BAD_MATERIAL",
];

#[cfg(test)]
fn snapshot_path() -> String {
    format!("{}/../htd-web/src/rust_snapshot.json", env!("CARGO_MANIFEST_DIR"))
}

#[cfg(test)]
fn snapshot_json() -> serde_json::Value {
    let nodes: Vec<serde_json::Value> = NODE_TYPES
        .iter()
        .map(|t| {
            json!({
                "key": t.key,
                // Dynamic-cost nodes (wait derives from t, move from distance)
                // carry null; the TS side renders "~".
                "ticks": t.ticks,
            })
        })
        .collect();
    json!({
        "generatedFrom": "htd-spacetime",
        "nodes": nodes,
        "maxNodes": MAX_NODES,
        "maxProgramBytes": MAX_PROGRAM_BYTES,
        "integrityMax": INTEGRITY_MAX,
        "waveDurationTicks": WAVE_DURATION_TICKS,
        "tickMs": TICK_MS,
        "waveScale": WAVE_SCALE,
        "baseEnemyHp": BASE_ENEMY_HP,
        "projectiles": crate::language::registry::PROJECTILES,
        "targetModes": crate::language::registry::TARGET_MODES,
        "refusalCodes": REFUSAL_CODES,
    })
}

#[test]
fn client_snapshot_matches_the_module() {
    let path = snapshot_path();
    let want = serde_json::to_string_pretty(&snapshot_json()).expect("snapshot serializes") + "\n";
    if std::env::var("HTD_UPDATE_SNAPSHOT").is_ok() {
        std::fs::write(&path, &want).expect("snapshot writes");
        return;
    }
    let have = std::fs::read_to_string(&path).expect(
        "htd-web/src/rust_snapshot.json exists (re-emit: HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot)",
    );
    assert_eq!(have, want, "rust_snapshot.json is stale — re-emit with HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot and commit it");
}

#[test]
fn refusal_codes_are_complete() {
    // Every E_* literal anywhere in the reducer/language/world sources must
    // appear in REFUSAL_CODES — the snapshot's vocabulary cannot silently
    // fall behind the module's.
    let sources = [
        include_str!("language/compile.rs"),
        include_str!("language/interpret.rs"),
        include_str!("language/types.rs"),
        include_str!("reducers.rs"),
        include_str!("oracle.rs"),
    ];
    let mut found: Vec<String> = Vec::new();
    for src in sources {
        let bytes = src.as_bytes();
        let mut i = 0;
        while i < bytes.len() {
            let boundary_before = i == 0 || !(bytes[i - 1].is_ascii_alphanumeric() || bytes[i - 1] == b'_');
            if boundary_before
                && bytes[i] == b'E'
                && i + 2 < bytes.len()
                && bytes[i + 1] == b'_'
            {
                let mut j = i + 2;
                while j < bytes.len() && (bytes[j].is_ascii_uppercase() || bytes[j].is_ascii_digit() || bytes[j] == b'_') {
                    j += 1;
                }
                // Word-boundary: the match must end at a non-identifier char.
                let code = &src[i..j];
                if code.len() > 2 && !found.contains(&code.to_owned()) {
                    found.push(code.to_owned());
                }
                i = j;
            } else {
                i += 1;
            }
        }
    }
    found.sort();
    let mut declared: Vec<&str> = REFUSAL_CODES.to_vec();
    declared.sort();
    assert_eq!(
        found, declared,
        "REFUSAL_CODES does not cover every E_* literal in the sources"
    );
}
