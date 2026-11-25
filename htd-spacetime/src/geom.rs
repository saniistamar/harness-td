//! Arena geometry constants shared by the interpreter (`flow.move` clamping)
//! and the world simulation.

/// Circular arena radius (units).
pub const ARENA_RADIUS: f64 = 800.0;
/// Modules and move destinations clamp to `ARENA_RADIUS - ARENA_PAD`.
pub const ARENA_PAD: f64 = 40.0;
/// The tower at the center; enemies leak when they reach this ring.
pub const TOWER_RADIUS: f64 = 30.0;
/// Modules cannot be placed inside the tower ring.
pub const TOWER_KEEPOUT: f64 = TOWER_RADIUS + 10.0;

pub fn dist(x1: f64, y1: f64, x2: f64, y2: f64) -> f64 {
    ((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)).sqrt()
}

/// Clamp a point into the arena (inside the rim, outside the tower keepout is
/// the caller's policy — this only enforces the rim).
pub fn clamp_point(x: f64, y: f64) -> (f64, f64) {
    let max = ARENA_RADIUS - ARENA_PAD;
    let d = (x * x + y * y).sqrt();
    if d <= max || d == 0.0 {
        (x, y)
    } else {
        (x / d * max, y / d * max)
    }
}

/// True when the point is a legal module placement.
pub fn placeable(x: f64, y: f64) -> bool {
    let (cx, cy) = clamp_point(x, y);
    let ok = dist(x, y, cx, cy) < 0.5 && dist(cx, cy, 0.0, 0.0) >= TOWER_KEEPOUT;
    ok
}
