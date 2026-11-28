//! The pinned scorecard — the live planner against the whole roster (019
//! P4.7, the situation seam removed). The six reference programs of
//! `data/game/scorecard.json` (in the 016 language: weapons ride descriptor
//! values into `flow.fire` / `value.lead`) run through the same pure sim
//! the scheduled tick runs: past a full boss round each (R26), and every
//! wave fields the WHOLE squad roster — the planner reads the program's
//! defense profile at each boundary and answers with the squads its hidden
//! weights score highest. The eight situations seed the eight runs of a
//! program (seed = base + index), so a row is one sample of the planner's
//! answer and the composition column shows what actually fielded.
//!
//! The contrast contract binds the weapon families to their reads: the wave
//! cone clears the packs that walk its arc and folds to the tank column the
//! planner fields against it; grenade — full-coverage splash — resolves
//! clumps, and under the boss modifiers its best read is the unarmoured
//! fast flood while the armour columns leak worst (R26's re-baseline);
//! mixed pays for both branches in energy and holds what the single-family
//! reads fold; boot leaks by design. The pins are bounds over the eight
//! samples, not exact zeros.

use crate::content::Content;
use crate::world::{program_to_wire, run_scenario, ScenarioRow};

// R26: the harness runs past a full boss round — every row crosses the
// wave-10 boundary and faces its carriers, so the armour/resist reads are
// in force in every pinned outcome. (The best defenders clear waves the
// slowest: killing bodies takes longer than leaking them.)
const TICKS: u32 = 16000;
const SEED: u64 = 2026;

/// The eight situations, in the content's order — each names one seed of
/// the whole-roster planner (the invariant pins `scorecard.situations` to
/// the squad roster).
const SITUATIONS: &[&str] = &[
    "swarm-line",
    "shield-wall",
    "pincer",
    "tank-column",
    "elite-escort",
    "fast",
    "saturation",
    "mixed",
];

/// The harness's outcomes, one row per reference program × situation.
/// Crate-visible: the sim tests' re-baseline guard runs the same harness.
pub(crate) fn all_rows() -> Vec<ScenarioRow> {
    let content = Content::shared();
    let mut rows = Vec::new();
    for reference in &content.scorecard.programs {
        let name: &'static str = reference.name.as_str();
        let wire = program_to_wire(&reference.program);
        for (index, sit) in SITUATIONS.iter().enumerate() {
            rows.push(run_scenario(name, &wire, sit, TICKS, SEED + index as u64));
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
/// sources containing print macros, even in cfg(test) code.
fn emit(s: &str) {
    use std::io::Write as _;
    let mut out = std::io::stdout().lock();
    let _ = out.write_all(s.as_bytes());
    let _ = out.flush();
}

/// The row's fielded composition: `id ×n` in walk-in order, folded over
/// repeats.
fn composition(r: &ScenarioRow) -> String {
    let mut counts: Vec<(String, u32)> = Vec::new();
    for squad in &r.squads {
        match counts.iter_mut().find(|(id, _)| id == squad) {
            Some((_, n)) => *n += 1,
            None => counts.push((squad.clone(), 1)),
        }
    }
    counts
        .iter()
        .map(|(id, n)| format!("{id} ×{n}"))
        .collect::<Vec<_>>()
        .join(" ")
}

#[test]
fn scorecard_table_is_pinned() {
    use std::fmt::Write as _;
    let rows = all_rows();
    let mut text = String::new();
    let _ = writeln!(
        text,
        "{:<8} {:<14} {:>6} {:>5} {:>5} {:>6} {:>5} {:>6} {:>5} {:>8}  {}",
        "program", "situation", "spawn", "kill", "leak", "leak%", "wave", "shots", "acc%",
        "1st kill", "fielded"
    );
    for r in &rows {
        let _ = writeln!(
            text,
            "{:<8} {:<14} {:>6} {:>5} {:>5} {:>6} {:>5} {:>6} {:>5} {:>8}  {}",
            r.program,
            r.situation,
            r.spawned,
            r.killed,
            r.leaked,
            pct(r.leaked, r.spawned),
            r.waves,
            r.shots,
            pct(r.hits, r.shots),
            r.first_kill_tick.map(|t| t.to_string()).unwrap_or_else(|| "—".into()),
            composition(r),
        );
    }
    emit(&text);

    assert_pins(&rows);
}

/// The pinned expectations (R26's guards), shared by the pinned-table test
/// and the sim tests' re-baseline guard: the contrast contract must hold
/// every situation under the boss modifiers, never stale green.
pub(crate) fn assert_pins(rows: &[ScenarioRow]) {
    for r in rows {
        assert!(r.error.is_none(), "{} / {} refused: {:?}", r.program, r.situation, r.error);
    }

    // R26: the modifiers are in force in every pinned outcome — each run
    // crossed the wave-10 boundary and faced its carriers (the best
    // defenders clear waves the slowest: killing bodies takes longer than
    // leaking them, so the tick budget is sized to the slowest row). A
    // harness that stops short of the boss round goes stale green the day
    // the curves move.
    for r in rows {
        assert!(
            r.waves >= 11,
            "{} / {} reached only wave {} — the harness must cross the first boss round (027 R26)",
            r.program,
            r.situation,
            r.waves
        );
    }

    let get = |program: &str, situation: &str| -> ScenarioRow {
        rows.iter()
            .find(|r| r.program == program && r.situation == situation)
            .cloned()
            .expect("row exists")
    };
    let all = |program: &str| -> Vec<ScenarioRow> {
        SITUATIONS.iter().map(|sit| get(program, sit)).collect()
    };
    let sum = |rows: &[ScenarioRow], f: fn(&ScenarioRow) -> u32| -> u32 {
        rows.iter().map(|r| f(r)).sum()
    };

    // ---- boot: the do-nothing fixture ----
    //
    // start then wait: it never fires, never kills, and leaks strictly
    // more than any program that fires back at the same seed.
    for sit in SITUATIONS {
        let boot = get("boot", sit);
        assert_eq!(boot.killed, 0, "boot {sit} kills nothing");
        assert_eq!(boot.shots, 0, "boot {sit} never fires");
        for r in rows.iter().filter(|r| r.situation == *sit && r.program != "boot") {
            assert!(
                r.leaked <= boot.leaked,
                "{} leaks {} more than the do-nothing fixture in {sit}",
                r.program,
                r.leaked
            );
        }
    }

    // ---- wave: the cone clears packs, folds to the tank column ----
    //
    // The cone is short range, multi-hit, low per-target damage: the packs
    // whose arc-crossing it covers die to two passes, armor soaks the
    // passes and the far hemisphere walks in untouched. The planner
    // answers a cone-only draw with the tank column (the tankColumn tag
    // reads the wave family), and the wave leaks somewhere in every run
    // while still resolving bodies cheaply.
    let wave_rows = all("wave");
    assert!(wave_rows.iter().all(|r| r.shots > 0), "the cone fires");
    assert!(sum(&wave_rows, |r| r.killed) > 0, "the cone resolves bodies");
    assert!(
        wave_rows.iter().any(|r| r.first_kill_tick.is_some_and(|t| t < 1200)),
        "the cone engages a pack early somewhere: {:?}",
        wave_rows.iter().map(|r| r.first_kill_tick).collect::<Vec<_>>()
    );
    assert!(
        wave_rows.iter().all(|r| r.hits > r.killed),
        "the cone chips: several hits per kill (low per-target damage) — {:?}",
        wave_rows.iter().map(|r| (r.killed, r.hits)).collect::<Vec<_>>()
    );
    let wave_squads: Vec<&String> = wave_rows.iter().flat_map(|r| r.squads.iter()).collect();
    assert!(
        wave_squads.iter().any(|s| s.as_str() == "tank-column"),
        "the planner answers the cone with armor: {:?}",
        wave_squads
    );
    assert!(
        sum(&wave_rows, |r| r.leaked) > 0,
        "the cone folds to the tank column: leaks {:?}",
        wave_rows.iter().map(|r| r.leaked).collect::<Vec<_>>()
    );

    // ---- grenade: splash that armour bends ----
    //
    // Full-coverage splash ignores the shield arc and still resolves
    // clumps and far more than it leaks everywhere — but under the boss
    // modifiers (027 R26) the fast flood folded: armour soaks the shell's
    // flat chip, so grenade's best read is now the unarmoured fast column
    // and its worst reads are the heavy columns the planner fields against
    // a grenade-only draw.
    let grenade_rows = all("grenade");
    let grenade_squads: Vec<&String> =
        grenade_rows.iter().flat_map(|r| r.squads.iter()).collect();
    assert!(
        grenade_squads.iter().any(|s| s.as_str() == "fast"),
        "the planner answers grenade with the fast flood: {:?}",
        grenade_squads
    );
    let grenade_fast = get("grenade", "fast");
    for r in grenade_rows.iter().filter(|r| r.situation != "fast") {
        assert!(
            grenade_fast.leaked < r.leaked,
            "under the modifiers the fast flood is grenade's best read: fast holds {} while {} leaks {}",
            grenade_fast.leaked,
            r.situation,
            r.leaked
        );
    }
    assert!(
        sum(&grenade_rows, |r| r.killed) > 3 * sum(&grenade_rows, |r| r.leaked),
        "grenade still resolves the field: {} killed vs {} leaked",
        sum(&grenade_rows, |r| r.killed),
        sum(&grenade_rows, |r| r.leaked)
    );
    assert!(
        grenade_rows.iter().all(|r| r.first_kill_tick.is_some_and(|t| t < 600)),
        "grenade engages everywhere inside 600: {:?}",
        grenade_rows.iter().map(|r| r.first_kill_tick).collect::<Vec<_>>()
    );

    // ---- mixed: breadth pays, and pays in energy ----
    //
    // The split program (beam gate inside 300, shell gate outside) draws
    // the most energy and resolves at least the beam-only read everywhere.
    for sit in SITUATIONS {
        let m = get("mixed", sit);
        let b = get("beam", sit);
        assert!(m.killed > 0, "mixed {sit} connects: {}", m.killed);
        assert!(
            m.killed >= b.killed,
            "mixed {sit} resolves at least the beam-only read: {} vs {}",
            m.killed,
            b.killed
        );
    }
    // The energy is the price: the split program draws strictly more than
    // either single-family read (beam 9, wave 7, grenade 8, mixed 15).
    let draw = |name: &str| -> f64 {
        let content = Content::shared();
        let reference =
            content.scorecard.programs.iter().find(|p| p.name == name).expect("reference");
        content.program_energy_draw(&reference.program)
    };
    assert!(
        draw("mixed") > draw("beam") && draw("mixed") > draw("grenade"),
        "the mixed program pays for both branches: {} vs beam {} / grenade {}",
        draw("mixed"),
        draw("beam"),
        draw("grenade")
    );

    // ---- beam: the cheap aimed wall ----
    //
    // Holds the flood far better than the chipping bullet, and the planner
    // answers a beam-only draw with the shield wall the beam cannot crack.
    let beam_rows = all("beam");
    let bullet_rows = all("bullet");
    assert!(
        sum(&beam_rows, |r| r.leaked) < sum(&bullet_rows, |r| r.leaked),
        "the aimed wall holds better than the chips: {} vs {}",
        sum(&beam_rows, |r| r.leaked),
        sum(&bullet_rows, |r| r.leaked)
    );
    let beam_squads: Vec<&String> = beam_rows.iter().flat_map(|r| r.squads.iter()).collect();
    assert!(
        beam_squads.iter().any(|s| s.as_str() == "shield-wall"),
        "the planner answers beam with the shield wall: {:?}",
        beam_squads
    );

    // ---- bullet: connects, cannot keep pace ----
    //
    // One damage per bolt: it lands hits everywhere and still leaks more
    // than any aimed or splash read.
    assert!(sum(&bullet_rows, |r| r.hits) > 30, "bullet connects: {} hits", sum(&bullet_rows, |r| r.hits));
    assert!(
        sum(&bullet_rows, |r| r.leaked) > 0,
        "the chips cannot keep pace: {} leaked",
        sum(&bullet_rows, |r| r.leaked)
    );
    assert!(
        sum(&bullet_rows, |r| r.leaked) > sum(&grenade_rows, |r| r.leaked),
        "splash out-resolves the chips: {} vs {}",
        sum(&bullet_rows, |r| r.leaked),
        sum(&grenade_rows, |r| r.leaked)
    );

    // ---- the aimed programs engage early where they hold ----
    for (program, bound) in [("beam", 1200), ("mixed", 1200)] {
        let engaged = all(program).iter().filter(|r| r.first_kill_tick.is_some_and(|t| t < bound)).count();
        assert!(engaged >= 4, "{program} engages early in most runs: {engaged}/8");
    }
}
