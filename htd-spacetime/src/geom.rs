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

/// The tower keepout policy in one place: true when a rim-clamped point sits
/// inside the leak ring (modules may not occupy it).
pub fn in_keepout(x: f64, y: f64) -> bool {
    dist(x, y, 0.0, 0.0) < TOWER_KEEPOUT
}

/// Clamp a point into the arena AND out of the tower keepout: points inside
/// the ring push out to the ring edge (a (0,0) destination resolves to
/// (+KEEPOUT, 0)). Shared by `flow.move` destinations; placement uses
/// `in_keepout` to refuse instead.
pub fn clamp_keepout(x: f64, y: f64) -> (f64, f64) {
    let (cx, cy) = clamp_point(x, y);
    if in_keepout(cx, cy) {
        let d = dist(cx, cy, 0.0, 0.0);
        let (nx, ny) = if d <= 1e-9 { (1.0, 0.0) } else { (cx / d, cy / d) };
        return (nx * TOWER_KEEPOUT, ny * TOWER_KEEPOUT);
    }
    (cx, cy)
}
