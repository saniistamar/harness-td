//! The content kernel: the single authored copy of harness-td's game data
//! and the program-language vocabulary. The stdb derives its projectile
//! and target-mode constants from here; the enemy stats and the node
//! catalog data are the recorded runtime cutover. The deck and the web
//! client read the generated artifact (`dist/content.json` +
//! `content.schema.json`, mirrored into `slides/content/` and
//! `htd-web/src/` by the `generate` binary).

pub mod content;
pub mod language;
#[cfg(feature = "schema")]
pub mod schema;
