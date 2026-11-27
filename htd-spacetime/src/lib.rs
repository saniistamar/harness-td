//! htd-spacetime — the harness-td game module for SpacetimeDB v2.16.3.
//!
//! Language port of the 001 turret-program engine plus the 002 world sim:
//! circular arena, tower, plan-driven waves (019: budgeted squads arranged
//! at the boundary), chaser/swarm/tank/shield records from `data/game`,
//! movable modules, kill income, clear-gated wave end, death restart with
//! progress kept.
//!
//! Layout: `language` (registry, compiler/validator, interpreter), `geom`
//! (arena constants), `world` (the pure sim core), `content` (the
//! `data/game` home), `programs` (the program library), `tables` (spacetime
//! rows), `reducers` (init/push/place/remove/reset/tick), `oracle` (the
//! decide queue's system surface: claim, drain, submit, rotate — 006
//! D4/D6). Tests live in `#[cfg(test)]` modules so the table/reducer
//! registrations share the test binary (`test_utils` in-process
//! datastore).

pub mod content;
pub mod geom;
pub mod language;
pub mod oracle;
pub mod programs;
pub mod reducers;
pub mod tables;
pub mod world;

#[cfg(test)]
mod scorecard;

#[cfg(test)]
mod snapshot;

#[cfg(test)]
mod sim_tests;

/// Publish-time environment (006 D1). `HTD_SEED` is REQUIRED — exactly 64
/// hex chars naming 32 bytes of entropy the host injects at publish. A
/// publish without it fails validation loudly; `init` reads it once via the
/// generated `EnvAccess` trait and keys the hidden chain with it.
#[spacetimedb::env]
pub struct Env {
    pub HTD_SEED: String,
}
