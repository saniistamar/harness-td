//! The program library: JSON sources shared by the boot preload, the tests,
//! and the pinned scorecard. Ports of the 001 examples, re-aimed for the
//! circular arena (module at (200, 0), enemies converge on the tower).

/// The naive boot preload (002 D8): fires through the tower line forever.
/// Enemies converge on the tower without ever walking the y=0 axis, so its
/// bolts connect with nothing — the visible "rewrite me" baseline.
pub const SPINNER: &str = r#"{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 180 },
    { "id": "n2", "type": "flow.rotate", "x": 280, "y": 160, "fields": { "deg": 180 } },
    { "id": "n3", "type": "flow.fire", "x": 520, "y": 160, "fields": { "projectile": "bolt" } },
    { "id": "n4", "type": "flow.wait", "x": 740, "y": 160, "fields": { "t": 10 } }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } }
  ]
}"#;

/// The flagship: beam anything inside 220 (aimed), lead-aim shells inside
/// 500, sweep when the field is empty. Both gates read the same distance
/// node — the composability showpiece.
pub const GUARD: &str = r#"{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.if", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 20 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 20, "fields": { "projectile": "beam" } },
    { "id": "n5", "type": "flow.if", "x": 260, "y": 300 },
    { "id": "n6", "type": "flow.rotate", "x": 500, "y": 220 },
    { "id": "n7", "type": "flow.fire", "x": 740, "y": 220, "fields": { "projectile": "shell" } },
    { "id": "n8", "type": "flow.rotate", "x": 500, "y": 420, "fields": { "deg": 20 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 560 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 620, "fields": { "b": 300 } },
    { "id": "v3", "type": "value.lt", "x": 260, "y": 720, "fields": { "b": 500 } },
    { "id": "v4", "type": "value.lead", "x": 40, "y": 800, "fields": { "projectile": "shell" } },
    { "id": "v5", "type": "value.heading", "x": 40, "y": 880 },
    { "id": "v6", "type": "value.sub", "x": 500, "y": 680 },
    { "id": "v7", "type": "value.bearing", "x": 40, "y": 960 },
    { "id": "v9", "type": "value.sub", "x": 500, "y": 900 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "true" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "next" }, "to": { "node": "n7", "pin": "in" } },
    { "from": { "node": "n7", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n5", "pin": "false" }, "to": { "node": "n8", "pin": "in" } },
    { "from": { "node": "n8", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n2", "pin": "cond" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v3", "pin": "a" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "n5", "pin": "cond" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v6", "pin": "a" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "v6", "pin": "b" } },
    { "from": { "node": "v6", "pin": "out" }, "to": { "node": "n6", "pin": "deg" } },
    { "from": { "node": "v7", "pin": "out" }, "to": { "node": "v9", "pin": "a" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "v9", "pin": "b" } },
    { "from": { "node": "v9", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } }
  ]
}"#;

/// The aimed sweep: sets its target context to `advanced` (closest to the
/// tower — the one about to leak) once per load behind `flow.init`, then aims
/// a single gated beam — at the selected enemy inside 300, otherwise sweeps
/// 15°. Slower than guard (no shells), still holds every situation.
pub const SENTRY: &str = r#"{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.init", "x": 260, "y": 120 },
    { "id": "n9", "type": "flow.target", "x": 500, "y": 40, "fields": { "mode": "advanced" } },
    { "id": "n6", "type": "flow.if", "x": 260, "y": 300 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 220 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 220, "fields": { "projectile": "beam" } },
    { "id": "n5", "type": "flow.rotate", "x": 500, "y": 400, "fields": { "deg": 15 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 520 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 580, "fields": { "b": 300 } },
    { "id": "v3", "type": "value.bearing", "x": 40, "y": 660 },
    { "id": "v4", "type": "value.heading", "x": 40, "y": 740 },
    { "id": "v5", "type": "value.sub", "x": 500, "y": 620 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n9", "pin": "in" } },
    { "from": { "node": "n9", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n2", "pin": "after" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n6", "pin": "cond" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "v5", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v5", "pin": "b" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } }
  ]
}"#;

/// The marksman: lead-aimed shells inside 450, else sweep 20°. Aces slow
/// situations, folds under a swarm — the teaching contrast.
pub const HUNTER: &str = r#"{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.if", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 40 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 40, "fields": { "projectile": "shell" } },
    { "id": "n5", "type": "flow.rotate", "x": 500, "y": 260, "fields": { "deg": 20 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 420 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 480, "fields": { "b": 450 } },
    { "id": "v3", "type": "value.lead", "x": 40, "y": 560, "fields": { "projectile": "shell" } },
    { "id": "v4", "type": "value.heading", "x": 40, "y": 640 },
    { "id": "v5", "type": "value.sub", "x": 500, "y": 520 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n2", "pin": "cond" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "v5", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v5", "pin": "b" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } }
  ]
}"#;

/// The cheap chip shot: sweeps continuously, firing bolts — fast but weak.
pub const SWEEPER: &str = r#"{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 180 },
    { "id": "n2", "type": "flow.rotate", "x": 280, "y": 160, "fields": { "deg": 15 } },
    { "id": "n3", "type": "flow.fire", "x": 520, "y": 160, "fields": { "projectile": "bolt" } }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n3", "pin": "in" } }
  ]
}"#;

/// M3's counter-exhibit: the mixed shell+beam program. The shell gate owns
/// the inside-500 band — shells carry the shield matchup (beams splash off
/// it) right up to the leak ring; the beam gate sweeps the far field. The
/// stock guard is the mirror failure: its beam gate owns the close band and
/// shields walk straight through it. Holds every situation.
pub const MIXED: &str = r#"{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.if", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.rotate", "x": 500, "y": 20 },
    { "id": "n4", "type": "flow.fire", "x": 740, "y": 20, "fields": { "projectile": "shell" } },
    { "id": "n5", "type": "flow.rotate", "x": 500, "y": 220 },
    { "id": "n6", "type": "flow.fire", "x": 740, "y": 220, "fields": { "projectile": "beam" } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 360 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 420, "fields": { "b": 500 } },
    { "id": "v3", "type": "value.lead", "x": 40, "y": 500, "fields": { "projectile": "shell" } },
    { "id": "v4", "type": "value.heading", "x": 40, "y": 580 },
    { "id": "v5", "type": "value.sub", "x": 500, "y": 380 },
    { "id": "v6", "type": "value.bearing", "x": 40, "y": 660 },
    { "id": "v7", "type": "value.sub", "x": 500, "y": 480 }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "true" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "false" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n2", "pin": "cond" } },
    { "from": { "node": "v3", "pin": "out" }, "to": { "node": "v5", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v5", "pin": "b" } },
    { "from": { "node": "v5", "pin": "out" }, "to": { "node": "n3", "pin": "deg" } },
    { "from": { "node": "v6", "pin": "out" }, "to": { "node": "v7", "pin": "a" } },
    { "from": { "node": "v4", "pin": "out" }, "to": { "node": "v7", "pin": "b" } },
    { "from": { "node": "v7", "pin": "out" }, "to": { "node": "n5", "pin": "deg" } }
  ]
}"#;

/// The relocate defense: uses the per-load init latch and `flow.move` — walks
/// to the tower's west side once per load, then runs guard's logic from there.
pub const RELOCATE: &str = r#"{
  "version": 1,
  "nodes": [
    { "id": "n1", "type": "flow.start", "x": 40, "y": 120 },
    { "id": "n2", "type": "flow.init", "x": 260, "y": 120 },
    { "id": "n3", "type": "flow.move", "x": 500, "y": 40, "fields": { "x": -300, "y": 0 } },
    { "id": "n4", "type": "flow.if", "x": 260, "y": 300 },
    { "id": "n5", "type": "flow.fire", "x": 500, "y": 220, "fields": { "projectile": "beam" } },
    { "id": "n6", "type": "flow.rotate", "x": 500, "y": 400, "fields": { "deg": 20 } },
    { "id": "v1", "type": "value.distance", "x": 40, "y": 520 },
    { "id": "v2", "type": "value.lt", "x": 260, "y": 580, "fields": { "b": 220 } }
  ],
  "edges": [
    { "from": { "node": "n1", "pin": "next" }, "to": { "node": "n2", "pin": "in" } },
    { "from": { "node": "n2", "pin": "next" }, "to": { "node": "n3", "pin": "in" } },
    { "from": { "node": "n3", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n2", "pin": "after" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "true" }, "to": { "node": "n5", "pin": "in" } },
    { "from": { "node": "n5", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "n4", "pin": "false" }, "to": { "node": "n6", "pin": "in" } },
    { "from": { "node": "n6", "pin": "next" }, "to": { "node": "n4", "pin": "in" } },
    { "from": { "node": "v1", "pin": "out" }, "to": { "node": "v2", "pin": "a" } },
    { "from": { "node": "v2", "pin": "out" }, "to": { "node": "n4", "pin": "cond" } }
  ]
}"#;
