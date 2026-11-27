//! The pinned scorecard — the port of `prototype/tests/harness.test.ts`.
//! Six programs × eight situations (stream / rush / tanks / shield analogues
//! over the circular arena; the 006 D7 modifier pins, where stream+surge /
//! armored+tanks are the events' *nominal* rolls and surge+worst /
//! armored+worst compose the adverse jitter edge for the *envelope worst
//! case*), 3000 ticks, seed 2026, all
//! through the same pure sim core the scheduled tick runs. The language is
//! only whole while the contrast contract holds: guard/sentry hold the
//! early-wave situations, hunter folds under pressure, spinner is the worst,
//! the naive boot sweeper connects but cannot clear, and the M3 shield
//! situation breaks the stock beam-only guard while the mixed shell+beam
//! program holds it.
//!
//! Bounds re-taken for 006 D1: the draws now come from the keyed ChaCha12
//! chain (`expand_key_u64(2026)`), so stream-dependent numbers moved while
//! every contrast contract (who holds, who folds, who is worst) held.

use crate::programs;
use crate::world::{run_scenario, ScenarioRow};

const TICKS: u32 = 3000;
const SEED: u64 = 2026;

const PROGRAMS: &[(&str, &str)] = &[
    ("guard", programs::GUARD),
    ("sentry", programs::SENTRY),
    ("hunter", programs::HUNTER),
    ("sweeper", programs::SWEEPER),
    ("mixed", programs::MIXED),
    ("spinner", programs::SPINNER),
];

/// Eight situations: the four 002 pins, the two 006 D7 event-nominal
/// modifier situations, and the two 006 D7 envelope worst-case situations —
/// the boundary rolls pinned at their exact multipliers (no jitter, no
/// wobble) so the table stays exact at the fixed seed through the
/// `World::new` seam.
const SITUATIONS: &[&str] = &[
    "stream",
    "rush",
    "tanks",
    "shield",
    "stream+surge",
    "armored+tanks",
    "surge+worst",
    "armored+worst",
];

fn all_rows() -> Vec<ScenarioRow> {
    let mut rows = Vec::new();
    for (name, json) in PROGRAMS {
        for sit in SITUATIONS {
            rows.push(run_scenario(name, json, sit, TICKS, SEED));
        }
    }
    rows
}

fn pct(a: u32, b: u32) -> String {
    if b == 0 {
        "—".to_owned()
    } else {
        format!("{}%", 100 * a / b)
    }
}

/// Print test output through `stdout` directly — the spacetime CLI refuses
/// module sources containing print macros, even in cfg(test) code.
fn emit(s: &str) {
    use std::io::Write as _;
    let mut out = std::io::stdout().lock();
    let _ = out.write_all(s.as_bytes());
    let _ = out.flush();
}

#[test]
fn scorecard_table_is_pinned() {
    use std::fmt::Write as _;
    let rows = all_rows();

    let mut text = String::new();
    let _ = writeln!(
        text,
        "{:<8} {:<8} {:>6} {:>5} {:>5} {:>6} {:>6} {:>5} {:>8}",
        "program", "situation", "spawn", "kill", "leak", "leak%", "shots", "acc%", "1st kill"
    );
    for r in &rows {
        let _ = writeln!(
            text,
            "{:<8} {:<8} {:>6} {:>5} {:>5} {:>6} {:>6} {:>5} {:>8}",
            r.program,
            r.situation,
            r.spawned,
            r.killed,
            r.leaked,
            pct(r.leaked, r.spawned),
            r.shots,
            pct(r.hits, r.shots),
            r.first_kill_tick.map(|t| t.to_string()).unwrap_or_else(|| "—".into()),
        );
    }
    emit(&text);

    for r in &rows {
        assert!(r.error.is_none(), "{} / {} refused: {:?}", r.program, r.situation, r.error);
    }

    let get = |program: &str, situation: &str| -> ScenarioRow {
        rows.iter()
            .find(|r| r.program == program && r.situation == situation)
            .cloned()
            .expect("row exists")
    };

    // guard — the early-wave flagship: holds stream/rush/tanks, fast first
    // kill, high clear counts on the slow situations. The shield situation
    // (018 P2.1's arc rule) is its weak read: the close-band beams splash
    // off the front arc, so the stock program only chips the column while
    // the adapted shell paths resolve it.
    let g_stream = get("guard", "stream");
    let g_rush = get("guard", "rush");
    let g_tanks = get("guard", "tanks");
    for (sit, r) in [("stream", &g_stream), ("rush", &g_rush), ("tanks", &g_tanks)] {
        assert_eq!(r.leaked, 0, "guard {sit}: {} killed", r.killed);
    }
    assert!(g_stream.first_kill_tick.is_some_and(|t| t < 800), "{g_stream:?}");
    assert!(g_rush.first_kill_tick.is_some_and(|t| t < 400), "{g_rush:?}");
    // Tanks crawl at 0.4/tick — first engagement is later.
    assert!(g_tanks.first_kill_tick.is_some_and(|t| t < 1400), "{g_tanks:?}");
    assert!(g_stream.killed >= 50, "guard stream clear rate");
    assert!(g_rush.killed >= 120, "guard rush clear rate");
    // The shield re-read (M3 under the arc rule): the stock program cannot
    // resolve the wall the way the adapted programs do — it leaks a few and
    // kills fewer than the shell paths, but it no longer collapses.
    let g_shield = get("guard", "shield");
    let mixed_shield = get("mixed", "shield");
    assert!(g_shield.leaked > mixed_shield.leaked, "the stock program leaks what the adapted one holds: {} vs {}", g_shield.leaked, mixed_shield.leaked);
    assert!(g_shield.killed < mixed_shield.killed, "the stock program resolves fewer shields: {} vs {}", g_shield.killed, mixed_shield.killed);

    // sentry — init latch + advanced targeting + one gated beam holds the
    // stream outright and mostly holds the fast columns; the shield
    // situation breaks it: the front arc eats the aimed wall, only the rare
    // rear-arc beam lands.
    let s_stream = get("sentry", "stream");
    assert_eq!(s_stream.leaked, 0, "sentry stream: {} killed", s_stream.killed);
    for sit in ["rush", "tanks"] {
        let r = get("sentry", sit);
        assert!(r.leaked <= 8, "sentry {sit} mostly holds: {} leaked", r.leaked);
    }
    let s_shield = get("sentry", "shield");
    assert!(s_shield.killed <= 15, "the aimed wall barely resolves shields: {}", s_shield.killed);
    assert!(s_shield.hits > 0, "rear-arc beams credit hits");
    assert!(s_shield.leaked >= 10, "sentry fails the shield situation: {} leaked", s_shield.leaked);

    // hunter — aces the slow situations, folds under the rush swarm
    // (the teaching contrast: aimed shells cannot cover everything).
    let hs = get("hunter", "stream");
    assert_eq!(hs.leaked, 0, "hunter stream");
    let ht = get("hunter", "tanks");
    assert_eq!(ht.leaked, 0, "hunter tanks");
    let hr = get("hunter", "rush");
    assert!(hr.leaked > 15, "hunter rush folds: {} leaked", hr.leaked);
    assert!(hr.killed > 0, "hunter rush still kills some");
    // Shells are the shield answer: the marksman rides out the situation.
    let h_shield = get("hunter", "shield");
    assert!(h_shield.leaked <= 4, "hunter rides out shields: {} leaked", h_shield.leaked);
    assert!(h_shield.killed >= 20, "hunter resolves shields: {}", h_shield.killed);

    // mixed — the M3 counter-exhibit: the shell gate owns the inside-500
    // band (shields die there, the arc never blocks a shell), the beam gate
    // sweeps the far field. Holds stream/tanks/the shield situation; the
    // rush swarm still folds it.
    let m_stream = get("mixed", "stream");
    assert!(m_stream.leaked <= 4, "mixed stream: {} leaked", m_stream.leaked);
    assert_eq!(get("mixed", "tanks").leaked, 0, "mixed tanks holds");
    assert!(mixed_shield.leaked <= 4, "mixed holds the shield situation: {}", mixed_shield.leaked);
    assert!(mixed_shield.killed >= 20, "mixed resolves shields: {}", mixed_shield.killed);
    let m_rush = get("mixed", "rush");
    assert!(m_rush.leaked > 15, "the rush swarm folds the mixed program too: {}", m_rush.leaked);

    // sweeper — connects but cannot meaningfully kill: bolts chip 1 hp.
    // The boot preload (M7): earns a trickle while visibly failing.
    let sw = get("sweeper", "stream");
    assert!(sw.hits > 30, "sweeper connects: {} hits", sw.hits);
    assert!(sw.killed < 30, "sweeper cannot clear: {} killed", sw.killed);
    assert!(sw.leaked > 20, "sweeper leaks a lot: {}", sw.leaked);

    // The 006 D7 modifier pins: the event-nominal situations
    // (stream+surge / armored+tanks) and the envelope worst-case situations
    // (surge+worst / armored+worst, the adverse jitter edge composed on).
    // The boundary rolls are pinned at their exact multipliers (no jitter,
    // no mix wobble) so the modifier paths are exact at the fixed seed.

    // stream+surge — event-nominal: the surge event multiplies the spawn
    // interval by 1.6,
    // i.e. spawns arrive at ×1/1.6 rate: the spawn column pins 47 for every
    // program (down from stream's 75). The holders still hold; the naive
    // programs still fail.
    for r in rows.iter().filter(|r| r.situation == "stream+surge") {
        assert_eq!(r.spawned, 47, "surge pins the ×1/1.6 rate: {} spawned for {}", r.spawned, r.program);
    }
    for program in ["guard", "sentry", "mixed"] {
        let r = get(program, "stream+surge");
        assert_eq!(r.leaked, 0, "{program} holds stream+surge: {} leaked", r.leaked);
        assert!(r.first_kill_tick.is_some(), "{program} engages in stream+surge");
    }
    assert!(get("sweeper", "stream+surge").leaked > 10, "sweeper still leaks under surge");
    let sp_ss = get("spinner", "stream+surge");
    assert!(sp_ss.leaked > 20, "spinner still fails under surge: {} leaked", sp_ss.leaked);
    assert!(sp_ss.killed <= 2, "spinner resolves almost nothing under surge: {}", sp_ss.killed);

    // armored+tanks — event-nominal: the armored event stacks HP ×1.4
    // (tanks carry 8 × 3 × 1.4 = 33.6 effective HP) and speed ×0.75
    // (0.2 u/tick: 0.4 base × the tank's ⅔ kind ratio × 0.75): the crawl
    // outruns the 3000-tick clock so nothing arrives — nobody leaks — while
    // the kill column pins who can crack the armor in-window (the shell
    // paths: guard/hunter/mixed clear the 14 tanks that close in; the
    // beam-only sentry, the bolt sweeper and the misaimed spinner resolve
    // none).
    for r in rows.iter().filter(|r| r.situation == "armored+tanks") {
        assert_eq!(r.spawned, 100, "armored leaves pacing alone: {} spawned for {}", r.spawned, r.program);
        assert_eq!(r.leaked, 0, "armored tanks never arrive in-window: {} leaked for {}", r.leaked, r.program);
    }
    for program in ["guard", "hunter", "mixed"] {
        let r = get(program, "armored+tanks");
        assert!(r.killed >= 10, "{program} cracks armored tanks: {} killed", r.killed);
    }
    for program in ["sentry", "sweeper", "spinner"] {
        let r = get(program, "armored+tanks");
        assert_eq!(r.killed, 0, "{program} resolves no armored tank: {} killed", r.killed);
    }

    // surge+worst — the envelope worst case: the surge interval ×1.6
    // composed with the adverse interval-jitter edge ×0.85 → ×1.36, the
    // fastest rate the live surge can roll: the spawn column pins 55 for
    // every program (nominal pins 47). The holders still hold — hunter
    // rides out the slow column too — and the naive programs still fail.
    for r in rows.iter().filter(|r| r.situation == "surge+worst") {
        assert_eq!(r.spawned, 55, "the ×1/1.36 envelope rate pins: {} spawned for {}", r.spawned, r.program);
    }
    for program in ["guard", "sentry", "hunter", "mixed"] {
        let r = get(program, "surge+worst");
        assert_eq!(r.leaked, 0, "{program} holds surge+worst: {} leaked", r.leaked);
        assert!(r.first_kill_tick.is_some(), "{program} engages in surge+worst");
    }
    assert!(get("sweeper", "surge+worst").leaked > 10, "sweeper still leaks under the surge envelope");
    let sp_sw = get("spinner", "surge+worst");
    assert!(sp_sw.leaked > 20, "spinner still fails under the surge envelope: {} leaked", sp_sw.leaked);
    assert!(sp_sw.killed <= 2, "spinner resolves almost nothing under the surge envelope: {}", sp_sw.killed);

    // armored+worst — the envelope worst case: armored HP ×1.4 / speed
    // ×0.75 composed with the adverse HP-and-speed jitter edge ×1.15 →
    // HP ×1.61 (tanks carry 8 × 3 × 1.61 = 38.64 effective HP), speed
    // ×0.8625 (0.23 u/tick: 0.4 base × 0.8625 × the tank's ⅔ kind ratio).
    // Pacing stays neutral (the spawn column still pins 100), the crawl
    // still outruns the clock so nobody leaks, and the shell paths crack
    // more of the column than nominal — the slower crawl sits in band
    // longer — while the beam-only sentry, the bolt sweeper and the
    // misaimed spinner still resolve none.
    for r in rows.iter().filter(|r| r.situation == "armored+worst") {
        assert_eq!(r.spawned, 100, "armored leaves pacing alone at the envelope edge: {} spawned for {}", r.spawned, r.program);
        assert_eq!(r.leaked, 0, "envelope tanks never arrive in-window: {} leaked for {}", r.leaked, r.program);
    }
    for program in ["guard", "hunter", "mixed"] {
        let r = get(program, "armored+worst");
        assert!(r.killed >= 15, "{program} cracks envelope-armored tanks: {} killed", r.killed);
    }
    for program in ["sentry", "sweeper", "spinner"] {
        let r = get(program, "armored+worst");
        assert_eq!(r.killed, 0, "{program} resolves no envelope-armored tank: {} killed", r.killed);
    }

    // spinner — the old naive baseline fires through the tower line: almost
    // no meaningful connections, no clears, and the worst leak count of the
    // table (the fat bodies cross its fixed line a little more often now —
    // the hits stay noise).
    let sp = get("spinner", "stream");
    assert!(sp.hits <= 25, "spinner barely connects: {} hits", sp.hits);
    assert!(sp.killed <= 5, "spinner kills almost nothing: {}", sp.killed);
    assert!(sp.leaked > 30, "spinner visibly fails: {} leaked", sp.leaked);
    let worst_leak = rows.iter().map(|r| r.leaked).max().unwrap();
    let spinner_worst = rows
        .iter()
        .filter(|r| r.program == "spinner")
        .map(|r| r.leaked)
        .max()
        .unwrap();
    assert_eq!(
        spinner_worst, worst_leak,
        "the naive program posts the table's worst leak count"
    );
}
