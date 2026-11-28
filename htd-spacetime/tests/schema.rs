//! The schema gate (019 P1.2): every `data/game` file validates against its
//! hand-written `data/schema` document. The schema is the shape authority
//! (019 D7) — a data↔schema disagreement fails here and the data is fixed.

use jsonschema::{Registry, Resource};
use serde_json::Value;

/// The shared `$defs` every per-file schema references.
const DEFS_RAW: &str = include_str!("../../data/schema/_defs.schema.json");

/// (data file, schema file) pairs — one schema per game file.
const PAIRS: &[(&str, &str)] = &[
    ("manifest", "manifest.schema.json"),
    ("enemies", "enemies.schema.json"),
    ("squads", "squads.schema.json"),
    ("weapons", "weapons.schema.json"),
    ("tech-tree", "tech-tree.schema.json"),
    ("waves", "waves.schema.json"),
    ("economy", "economy.schema.json"),
    ("nodes", "nodes.schema.json"),
    ("scorecard", "scorecard.schema.json"),
    ("bosses", "bosses.schema.json"),
];

const SCHEMA_BASE: &str = "https://harness-td.hikayatlabs.dev/schema";
const DRAFT: &str = "https://json-schema.org/draft/2020-12/schema";

fn schema_uri(file: &str) -> String {
    format!("{SCHEMA_BASE}/{file}")
}

#[test]
fn every_game_file_validates_against_its_schema() {
    let defs: Value = serde_json::from_str(DEFS_RAW).expect("_defs.schema.json parses");
    let registry = Registry::new()
        .add(schema_uri("_defs.schema.json"), Resource::from_contents(defs))
        .expect("defs uri valid")
        .prepare()
        .expect("defs registry prepares");

    for (name, schema_file) in PAIRS {
        let data_raw = std::fs::read_to_string(format!(
            "{}/../data/game/{name}.json",
            env!("CARGO_MANIFEST_DIR")
        ))
        .unwrap_or_else(|e| panic!("data/game/{name}.json reads: {e}"));
        let schema_text = std::fs::read_to_string(format!(
            "{}/../data/schema/{schema_file}",
            env!("CARGO_MANIFEST_DIR")
        ))
        .unwrap_or_else(|e| panic!("data/schema/{schema_file} reads: {e}"));
        let schema: Value =
            serde_json::from_str(&schema_text).unwrap_or_else(|e| panic!("{schema_file} parses: {e}"));
        let instance: Value =
            serde_json::from_str(&data_raw).unwrap_or_else(|e| panic!("data/game/{name}.json parses: {e}"));
        let validator = jsonschema::options()
            .with_registry(&registry)
            .build(&schema)
            .unwrap_or_else(|e| panic!("{schema_file} compiles: {e}"));
        if let Err(e) = validator.validate(&instance) {
            panic!("data/game/{name}.json does not validate against data/schema/{schema_file}: {e}");
        }
    }
}

#[test]
fn schemas_are_draft_2020_12_with_the_shared_base_uri() {
    let defs: Value = serde_json::from_str(DEFS_RAW).expect("_defs.schema.json parses");
    assert_eq!(defs["$schema"], DRAFT, "_defs carries the 2020-12 dialect");
    assert_eq!(defs["$id"], schema_uri("_defs.schema.json"));
    for (_name, schema_file) in PAIRS {
        let raw = std::fs::read_to_string(format!(
            "{}/../data/schema/{schema_file}",
            env!("CARGO_MANIFEST_DIR")
        ))
        .expect("schema reads");
        let schema: Value = serde_json::from_str(&raw).expect("schema parses");
        assert_eq!(
            schema["$schema"], DRAFT,
            "{schema_file} carries the 2020-12 dialect"
        );
        assert_eq!(
            schema["$id"], schema_uri(schema_file),
            "{schema_file} carries its file's $id"
        );
    }
}

#[test]
fn the_schema_bites_on_unknown_fields() {
    // Negative control: one unknown property must invalidate an enemy —
    // the JSON Schema twin of the parser's deny_unknown_fields.
    let defs: Value = serde_json::from_str(DEFS_RAW).expect("_defs.schema.json parses");
    let registry = Registry::new()
        .add(schema_uri("_defs.schema.json"), Resource::from_contents(defs))
        .expect("defs uri valid")
        .prepare()
        .expect("defs registry prepares");
    let raw = std::fs::read_to_string(format!(
        "{}/../data/schema/enemies.schema.json",
        env!("CARGO_MANIFEST_DIR")
    ))
    .expect("schema reads");
    let schema: Value = serde_json::from_str(&raw).expect("schema parses");
    let validator = jsonschema::options()
        .with_registry(&registry)
        .build(&schema)
        .expect("enemies schema compiles");

    let good: Value = serde_json::from_str(
        &std::fs::read_to_string(format!(
            "{}/../data/game/enemies.json",
            env!("CARGO_MANIFEST_DIR")
        ))
        .expect("data reads"),
    )
    .expect("data parses");
    assert!(validator.is_valid(&good), "the authored enemies validate");

    let mut bad = good.clone();
    bad[0]["typo"] = Value::String("extra".into());
    assert!(
        !validator.is_valid(&bad),
        "an unknown field invalidates the record"
    );

    let mut wrong_enum = good;
    wrong_enum[0]["glyph"] = Value::String("blob".into());
    assert!(
        !validator.is_valid(&wrong_enum),
        "an off-vocabulary glyph invalidates the record"
    );
}
