//! htd-spacetime — the harness-td game module for SpacetimeDB v2.16.3.
//!
//! Language port of the 001 turret-program engine plus the 002 world sim:
//! circular arena, tower, scaling waves, chaser/swarm/tank archetypes,
//! movable modules, kill income, wave restart with progress kept.
//!
//! Layout: `language` (registry, compiler/validator, interpreter), `geom`
//! (arena constants), `world` (the pure sim core), `programs` (the program
//! library), `tables` (spacetime rows), `reducers` (init/push/place/remove/
//! tick). Tests live in `#[cfg(test)]` modules so the table/reducer
//! registrations share the test binary (`test_utils` in-process datastore).

pub mod geom;
pub mod language;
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
