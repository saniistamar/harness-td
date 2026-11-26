//! The pinned scorecard — the port of `prototype/tests/harness.test.ts`.
//! Six programs × four situations (stream / rush / tanks / shield analogues
//! over the circular arena), 3000 ticks, seed 2026, all through the same
//! pure sim core the scheduled tick runs. The language is only whole while
//! the contrast contract holds: guard/sentry hold the early-wave situations,
//! hunter folds under pressure, spinner is the worst, the naive boot sweeper
//! connects but cannot clear, and the M3 shield situation breaks the stock
//! beam-only guard while the mixed shell+beam program holds it.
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

const SITUATIONS: &[&str] = &["stream", "rush", "tanks", "shield"];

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
    // kill, high clear counts on the slow situations. The M3 shield
    // situation is its kryptonite: the beam gate deals 0 and its close band
    // becomes a walk-through wall — a fraction of the column leaks in-window
    // and most of the wave is still standing when the clock ends.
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
    // The shield re-break (M3): beams resolve nothing, the shell branch only
    // chips the mid band, and the situation breaks the stock program.
    let g_shield = get("guard", "shield");
    assert!(g_shield.leaked >= 10, "guard fails the shield situation: {} leaked", g_shield.leaked);
    assert!(g_shield.killed <= 20, "guard barely resolves shields: {}", g_shield.killed);
    let mixed_shield = get("mixed", "shield");
    assert!(
        g_shield.leaked > 3 * mixed_shield.leaked.max(1),
        "the stock program leaks multiples of the adapted one: {} vs {}",
        g_shield.leaked,
        mixed_shield.leaked
    );

    // sentry — init latch + advanced targeting + one gated beam holds the
    // early situations; the same beam wall the shields walk straight through.
    for sit in ["stream", "rush", "tanks"] {
        let r = get("sentry", sit);
        assert_eq!(r.leaked, 0, "sentry {sit}: {} killed", r.killed);
    }
    let s_shield = get("sentry", "shield");
    assert_eq!(s_shield.killed, 0, "sentry is beam-only: nothing dies");
    assert_eq!(s_shield.hits, 0, "blocked beams never credit a hit");
    assert!(s_shield.leaked >= 20, "sentry fails the shield situation: {} leaked", s_shield.leaked);

    // hunter — aces the slow situations, folds under the rush swarm
    // (the teaching contrast: aimed shells cannot cover everything).
    let hs = get("hunter", "stream");
    assert_eq!(hs.leaked, 0, "hunter stream");
    let ht = get("hunter", "tanks");
    assert_eq!(ht.leaked, 0, "hunter tanks");
    let hr = get("hunter", "rush");
    assert!(hr.leaked > 50, "hunter rush folds: {} leaked", hr.leaked);
    assert!(hr.killed > 0, "hunter rush still kills some");
    // Shells are the shield answer: the marksman rides out the situation.
    let h_shield = get("hunter", "shield");
    assert!(h_shield.leaked <= 4, "hunter rides out shields: {} leaked", h_shield.leaked);
    assert!(h_shield.killed >= 20, "hunter resolves shields: {}", h_shield.killed);

    // mixed — the M3 counter-exhibit: the shell gate owns the inside-500
    // band (shields die there), the beam gate sweeps the far field. Holds
    // stream/tanks/the shield situation; the rush swarm still folds it.
    let m_stream = get("mixed", "stream");
    assert!(m_stream.leaked <= 4, "mixed stream: {} leaked", m_stream.leaked);
    assert_eq!(get("mixed", "tanks").leaked, 0, "mixed tanks holds");
    assert!(mixed_shield.leaked <= 4, "mixed holds the shield situation: {}", mixed_shield.leaked);
    assert!(mixed_shield.killed >= 20, "mixed resolves shields: {}", mixed_shield.killed);
    let m_rush = get("mixed", "rush");
    assert!(m_rush.leaked > 30, "the rush swarm folds the mixed program too: {}", m_rush.leaked);

    // sweeper — connects but cannot meaningfully kill: bolts chip 1 hp.
    // The boot preload (M7): earns a trickle while visibly failing.
    let sw = get("sweeper", "stream");
    assert!(sw.hits > 30, "sweeper connects: {} hits", sw.hits);
    assert!(sw.killed < 10, "sweeper cannot clear: {} killed", sw.killed);
    assert!(sw.leaked > 30, "sweeper leaks a lot: {}", sw.leaked);

    // spinner — the old naive baseline fires through the tower line: almost
    // no connections, no clears, and the worst leak count of the table.
    let sp = get("spinner", "stream");
    assert!(sp.hits <= 20, "spinner barely connects: {} hits", sp.hits);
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
