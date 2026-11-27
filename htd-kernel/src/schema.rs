//! The content artifact's JSON Schema, for the deck and the client to
//! validate against. Native-only: the wasm cdylib never builds this module.

use crate::content::Content;
use schemars::schema::RootSchema;

/// The root schema for the content artifact, with the version stamped into
/// the `$id` (`urn:harness-td:content:vN`) and the description so the
/// database deck cover can render it.
pub fn content_schema() -> RootSchema {
    let version = Content::shared().version;
    let mut schema = schemars::schema_for!(Content);
    let meta = schema.schema.metadata.get_or_insert_with(Default::default);
    meta.title = Some("harness-td content".to_string());
    meta.description = Some(format!("harness-td content artifact, version {version}"));
    meta.id = Some(format!("urn:harness-td:content:v{version}"));
    schema
}
