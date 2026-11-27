//! The artifact generator: writes the content artifact and its JSON Schema
//! to every declared destination, directly (no separate copy step):
//!
//! - `<kernel>/schemas/content.schema.json`
//! - `<kernel>/dist/content.json`
//! - `<kernel>/../slides/content/content.json` + `content.schema.json`
//! - `<kernel>/../htd-web/src/content.json` + `content.schema.json`
//!
//! Deterministic output (fixed field order, BTreeMap fields, pretty JSON)
//! so `git diff --exit-code` can gate the artifacts.

use htd_kernel::content::Content;
use std::fs;
use std::path::PathBuf;

fn write(path: PathBuf, body: &str) {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).expect("output directory creates");
    }
    fs::write(&path, body).expect("output file writes");
    println!("wrote {}", path.display());
}

fn main() {
    let content = Content::load();
    let artifact =
        serde_json::to_string_pretty(&content).expect("content serializes") + "\n";
    let schema = serde_json::to_string_pretty(&htd_kernel::schema::content_schema())
        .expect("schema serializes")
        + "\n";

    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    write(root.join("dist/content.json"), &artifact);
    write(root.join("schemas/content.schema.json"), &schema);
    write(root.join("../slides/content/content.json"), &artifact);
    write(root.join("../slides/content/content.schema.json"), &schema);
    write(root.join("../htd-web/src/content.json"), &artifact);
    write(root.join("../htd-web/src/content.schema.json"), &schema);

    println!(
        "content v{}: {} enemies, {} squads, {} weapons, {} tech nodes, {} waves, {} nodes, {} situations, {} programs",
        content.version,
        content.enemies.len(),
        content.squads.len(),
        content.weapons.len(),
        content.tech_tree.len(),
        content.waves.len(),
        content.nodes.len(),
        content.scorecard.situations.len(),
        content.scorecard.programs.len(),
    );
}
