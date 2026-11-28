//! The Rust→client snapshot (W6): one JSON file the TS side pins against, so
//! the hand-copied mirrors (node catalogue, caps, refusal vocabulary,
//! tuning constants) drift loud on a Rust-side change instead of silently.
//!
//! Re-emit after a schema/cap/code change:
//! `cd htd-spacetime && HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot`
//! and commit `htd-web/src/rust_snapshot.json` with the sim change.

#[cfg(test)]
use crate::language::types::MAX_NODES;
#[cfg(test)]
use crate::reducers::MAX_PROGRAM_BYTES;
#[cfg(test)]
use crate::world::{HEALTH_MAX, TICK_MS};

#[cfg(test)]
use serde_json::json;

/// The refusal-code vocabulary the sim can emit (compile.rs, interpret.rs,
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
    "E_NO_TOWER",
    "E_NO_WORLD",
    "E_TOWER_CAP",
    "E_CORE",
    "E_POOR",
    // 019 P4.5 — the energy pool (reducers.rs): the load path's
    // allocation refusal.
    "E_ENERGY",
    // 019 P3 — the economy (reducers.rs): the tech purchase path. 027
    // R29: purchases are the two cap ladders only — a non-ladder node
    // refuses, and the per-player tier counter is the chain.
    "E_NO_TECH",
    "E_NOT_LADDER",
    "E_MAXED",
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
    // 027 P1 — the session (reducers.rs, oracle.rs): the credential and the
    // phase gates (D3/D4/D5, R8, R11, R32).
    "E_CODE",
    "E_NO_PLAYER",
    "E_STARTED",
    "E_ROSTER_FULL",
    "E_DUP_NAME",
    "E_RUNNING",
    "E_EMPTY_ROSTER",
    "E_PREGAME",
    // 027 P1 — the Feed (reducers.rs): R20's per-tick post budget.
    "E_POST_BUDGET",
];

#[cfg(test)]
fn snapshot_path() -> String {
    format!("{}/../htd-web/src/rust_snapshot.json", env!("CARGO_MANIFEST_DIR"))
}

#[cfg(test)]
fn snapshot_json() -> serde_json::Value {
    // 019 D7: the snapshot keeps code constants and the data the watch must
    // read to resolve a carrier (R35) — the boss pool and the player
    // palette travel here from data/game so no TS constant mirrors a tint
    // or a magnitude curve. The node catalog and the rest of the enum
    // vocabularies live in data/game/nodes.json and weapons.json — the web
    // reads them there (the editor registry test pins them).
    // The selection vectors (008 P5 fix pass): (enemy set, mode, tower
    // position) → expected target id, one or more cases per tie-break rule
    // of `TowerReader::select` (world.rs) — strongest hp, advanced
    // distance, nearest — each with its lower-id tie, plus an unknown mode
    // reading as nearest. The client's frame projection replays them
    // against its mirror, so a Rust-side selection change drifts loud on
    // the TS side. Order within each enemy list puts the "wrong" answer
    // first, so first-wins cannot fake the comparison rules.
    let select_vectors = vec![
        // strongest: the highest hp wins outright.
        json!({
            "mode": "strongest",
            "tower": { "x": 0.0, "y": 0.0 },
            "enemies": [
                { "id": 1, "x": 100.0, "y": 0.0, "hp": 5.0 },
                { "id": 2, "x": 400.0, "y": 0.0, "hp": 9.0 }
            ],
            "expectedId": 2
        }),
        // strongest: an hp tie breaks on the lower id.
        json!({
            "mode": "strongest",
            "tower": { "x": 0.0, "y": 0.0 },
            "enemies": [
                { "id": 4, "x": 0.0, "y": 0.0, "hp": 7.0 },
                { "id": 3, "x": 500.0, "y": 0.0, "hp": 7.0 }
            ],
            "expectedId": 3
        }),
        // advanced: the enemy closest to the Core (0,0) wins.
        json!({
            "mode": "advanced",
            "tower": { "x": 200.0, "y": 0.0 },
            "enemies": [
                { "id": 6, "x": 400.0, "y": 0.0, "hp": 3.0 },
                { "id": 5, "x": 100.0, "y": 0.0, "hp": 3.0 }
            ],
            "expectedId": 5
        }),
        // advanced: a distance tie breaks on the lower id.
        json!({
            "mode": "advanced",
            "tower": { "x": 200.0, "y": 0.0 },
            "enemies": [
                { "id": 8, "x": 0.0, "y": 100.0, "hp": 3.0 },
                { "id": 7, "x": 100.0, "y": 0.0, "hp": 3.0 }
            ],
            "expectedId": 7
        }),
        // nearest: the enemy closest to the TOWER wins.
        json!({
            "mode": "nearest",
            "tower": { "x": 200.0, "y": 0.0 },
            "enemies": [
                { "id": 10, "x": 100.0, "y": 0.0, "hp": 3.0 },
                { "id": 9, "x": 210.0, "y": 0.0, "hp": 3.0 }
            ],
            "expectedId": 9
        }),
        // nearest: a distance tie breaks on the lower id.
        json!({
            "mode": "nearest",
            "tower": { "x": 200.0, "y": 0.0 },
            "enemies": [
                { "id": 12, "x": 210.0, "y": 0.0, "hp": 3.0 },
                { "id": 11, "x": 190.0, "y": 0.0, "hp": 3.0 }
            ],
            "expectedId": 11
        }),
        // An unknown mode reads as nearest.
        json!({
            "mode": "whichever",
            "tower": { "x": 200.0, "y": 0.0 },
            "enemies": [
                { "id": 13, "x": 400.0, "y": 0.0, "hp": 3.0 },
                { "id": 14, "x": 150.0, "y": 0.0, "hp": 3.0 }
            ],
            "expectedId": 14
        }),
    ];
    json!({
        "generatedFrom": "htd-spacetime",
        "maxNodes": MAX_NODES,
        "maxProgramBytes": MAX_PROGRAM_BYTES,
        "healthMax": HEALTH_MAX,
        "tickMs": TICK_MS,
        // 027 R35: the watch resolves a carrier's tint and magnitude from
        // this data, never TS constants. Resolution: tier =
        // floor(wave / bossWaveEvery); magnitude = base + growth × (tier − 1)
        // — hp multiplies the carrier's own max health (a percentage),
        // armour subtracts flat damage, resist reduces the named family's
        // damage by the percentage. The palette is the join-mint's colour
        // pool (R34); the boss tints are a disjoint data set (R17).
        "bossWaveEvery": crate::content::Content::shared().boss_wave_every,
        "bossPool": serde_json::to_value(crate::content::Content::shared().bosses.clone())
            .expect("the boss pool serializes"),
        "playerPalette": crate::content::Content::shared().player_palette.clone(),
        "selectVectors": select_vectors,
        "refusalCodes": REFUSAL_CODES,
    })
}

#[test]
fn client_snapshot_matches_the_sim() {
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
    // fall behind the sim's.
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
