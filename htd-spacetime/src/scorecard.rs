//! The pinned scorecard — the port of `prototype/tests/harness.test.ts`.
//! Five programs × three situations (stream / rush / tanks analogues over
//! the circular arena), 3000 ticks, seed 2026, all through the same pure sim
//! core the scheduled tick runs. The language is only whole while a sensible
//! defense program holds every situation and the naive one visibly fails
//! the hardest one.

use crate::programs;
use crate::world::{run_scenario, ScenarioRow};

const TICKS: u32 = 3000;
const SEED: u64 = 2026;

const PROGRAMS: &[(&str, &str)] = &[
    ("guard", programs::GUARD),
    ("sentry", programs::SENTRY),
    ("hunter", programs::HUNTER),
    ("sweeper", programs::SWEEPER),
    ("spinner", programs::SPINNER),
];

const SITUATIONS: &[&str] = &["stream", "rush", "tanks"];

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

    // guard — the flagship: holds every situation, fast first kill, and the
    // highest kill counts on the slow situations.
    let g_stream = get("guard", "stream");
    let g_rush = get("guard", "rush");
    let g_tanks = get("guard", "tanks");
    for (sit, r) in [("stream", &g_stream), ("rush", &g_rush), ("tanks", &g_tanks)] {
        assert_eq!(r.leaked, 0, "guard {sit}: {} killed", r.killed);
    }
    assert!(g_stream.first_kill_tick.is_some_and(|t| t < 400), "{g_stream:?}");
    assert!(g_rush.first_kill_tick.is_some_and(|t| t < 400), "{g_rush:?}");
    // Tanks crawl at 0.4/tick — first engagement is later.
    assert!(g_tanks.first_kill_tick.is_some_and(|t| t < 700), "{g_tanks:?}");
    assert!(g_stream.killed >= 50, "guard stream clear rate");
    assert!(g_rush.killed >= 120, "guard rush clear rate");

    // sentry — init latch + advanced targeting + one gated beam holds all.
    for sit in SITUATIONS {
        let r = get("sentry", sit);
        assert_eq!(r.leaked, 0, "sentry {sit}: {} killed", r.killed);
    }

    // hunter — aces the slow situations, folds under the rush swarm
    // (the teaching contrast: aimed shells cannot cover everything).
    let hs = get("hunter", "stream");
    assert_eq!(hs.leaked, 0, "hunter stream");
    let ht = get("hunter", "tanks");
    assert_eq!(ht.leaked, 0, "hunter tanks");
    let hr = get("hunter", "rush");
    assert!(hr.leaked > 50, "hunter rush folds: {} leaked", hr.leaked);
    assert!(hr.killed > 0, "hunter rush still kills some");

    // sweeper — connects but cannot meaningfully kill: bolts chip 1 hp.
    let sw = get("sweeper", "stream");
    assert!(sw.hits > 30, "sweeper connects: {} hits", sw.hits);
    assert!(sw.killed < 10, "sweeper cannot clear: {} killed", sw.killed);

    // spinner — the naive baseline fires through the tower line: almost no
    // connections, no clears, and the worst leak count of the table.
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
