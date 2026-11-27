//! The pinned scorecard — re-aimed at the live planner (018 P4.7). The six
//! reference programs of `data/game/scorecard.json` (in the 016 language:
//! weapons ride descriptor values into `flow.fire` / `value.lead`) × the
//! eight squad situations, 3000 ticks, seed 2026, all through the same pure
//! sim core the scheduled tick runs. Each situation fields ONLY its squad's
//! pool: `SimConfig::rig` narrows the planner's candidates to that squad,
//! so the wave is a real boundary plan against the program's defense
//! profile — the same planner live worlds run, pinned per attack pattern.
//!
//! The contrast contract is the language's whole-check: the aimed programs
//! hold the situations that match them, the shell paths hold the shield
//! wall the beam-only programs fold against, the unimplemented cone fires
//! nothing, and the boot fixture (which never fires) posts the table's
//! worst leak count. Bounds were re-taken for the live planner: the draws
//! come from the keyed ChaCha12 chain and the wave composition is the
//! plan's business, so the matrix pins who holds, who folds, and who is
//! worst — never the fixed-interval spawn columns of the legacy rig.

use crate::content::Content;
use crate::world::{program_to_wire, run_scenario, ScenarioRow};

const TICKS: u32 = 3000;
const SEED: u64 = 2026;

/// The eight squad situations, in the content's order — each is a squad id
/// (the invariant pins `scorecard.situations` to the squad roster).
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

fn squad_index(id: &str) -> usize {
    Content::shared()
        .squads
        .iter()
        .position(|s| s.id == id)
        .unwrap_or_else(|| panic!("situation {id} is a squad id"))
}

fn all_rows() -> Vec<ScenarioRow> {
    let content = Content::shared();
    let mut rows = Vec::new();
    for reference in &content.scorecard.programs {
        let name: &'static str = reference.name.as_str();
        let wire = program_to_wire(&reference.program);
        for sit in SITUATIONS {
            rows.push(run_scenario(name, &wire, squad_index(sit), TICKS, SEED));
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
        "{:<8} {:<14} {:>6} {:>5} {:>5} {:>6} {:>6} {:>5} {:>8}",
        "program", "situation", "spawn", "kill", "leak", "leak%", "shots", "acc%", "1st kill"
    );
    for r in &rows {
        let _ = writeln!(
            text,
            "{:<8} {:<14} {:>6} {:>5} {:>5} {:>6} {:>6} {:>5} {:>8}",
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

    // ---- the fixtures that cannot fire ----
    //
    // boot (start then wait) and wave (the cone — the recorded gap) never
    // deliver a shot: nobody dies by their hand, and in every situation
    // they leak strictly more than any program that fires back. The wave
    // only advances past bodies that die or leak, so a do-nothing module
    // also sees the smallest war.
    for sit in SITUATIONS {
        let boot = get("boot", sit);
        let wave = get("wave", sit);
        assert_eq!(boot.killed, 0, "boot {sit} kills nothing");
        assert_eq!(boot.shots, 0, "boot {sit} never fires");
        assert_eq!(wave.shots, 0, "the cone delivers no shot in {sit}");
        assert_eq!(wave.killed, 0, "the cone kills nothing in {sit}");
        assert_eq!(boot.leaked, wave.leaked, "{sit}: neither fixture changes the field");
        assert_eq!(boot.spawned, wave.spawned, "{sit}: neither fixture advances the wave");
        for r in rows.iter().filter(|r| r.situation == *sit) {
            assert!(
                r.leaked <= boot.leaked,
                "{} leaks {} more than the do-nothing fixture in {sit}",
                r.program,
                r.leaked
            );
            assert!(
                r.spawned >= boot.spawned,
                "{} sees a smaller war than the do-nothing fixture in {sit}",
                r.program
            );
        }
    }

    // ---- grenade: the splash answer ----
    //
    // Splash ignores the shield arc and catches packs: the only program
    // that holds EVERY situation at zero leaks.
    for sit in SITUATIONS {
        let r = get("grenade", sit);
        assert!(r.killed > 0, "grenade {sit} resolves bodies: {}", r.killed);
        assert!(r.first_kill_tick.is_some(), "grenade engages in {sit}");
        assert_eq!(r.leaked, 0, "grenade holds {sit}: {} leaked", r.leaked);
    }
    // Clearing advances the wave: the holder sees the whole war the
    // do-nothing fixtures never reach.
    assert!(
        get("grenade", "swarm-line").spawned > get("boot", "swarm-line").spawned,
        "the swarm-line flood only reaches a defense that clears"
    );

    // ---- mixed: breadth pays ----
    //
    // The split program (beam gate inside 300, shell gate outside) kills
    // at least as much as the stock beam-only program in every situation —
    // the M3 contrast that justifies the shell branch and its energy.
    for sit in SITUATIONS {
        let m = get("mixed", sit);
        let b = get("beam", sit);
        assert!(m.killed >= b.killed, "mixed {sit} resolves at least the beam-only read: {} vs {}", m.killed, b.killed);
        assert!(m.killed > 0, "mixed {sit} connects: {}", m.killed);
        assert!(m.leaked <= 2, "mixed holds {sit}: {} leaked", m.leaked);
    }
    let m_shield = get("mixed", "shield-wall");
    let b_shield = get("beam", "shield-wall");
    assert!(
        m_shield.killed > b_shield.killed,
        "the mixed program resolves more of the wall than the stock read: {} vs {}",
        m_shield.killed,
        b_shield.killed
    );

    // ---- beam: the cheap aimed wall ----
    //
    // Holds the unarmored flood far better than the chipping bullet, but
    // resolves less of the shield wall than either shell path.
    let b_swarm = get("beam", "swarm-line");
    let bu_swarm = get("bullet", "swarm-line");
    assert!(b_swarm.killed > 0, "beam connects: {}", b_swarm.killed);
    assert!(b_swarm.leaked < bu_swarm.leaked, "the aimed wall holds the swarm line better: {} vs {}", b_swarm.leaked, bu_swarm.leaked);
    let g_shield = get("grenade", "shield-wall");
    assert!(
        b_shield.killed < g_shield.killed,
        "the front arc costs the beam-only program the wall: {} vs {}",
        b_shield.killed,
        g_shield.killed
    );

    // ---- bullet: connects, cannot keep pace ----
    //
    // One damage per bolt: the swarm line leaks past it where the aimed
    // beam holds, and the tank column resolves slower than any splash
    // path.
    assert!(bu_swarm.hits > 30, "bullet connects: {} hits", bu_swarm.hits);
    assert!(bu_swarm.leaked > 0, "the swarm line leaks past the chips: {}", bu_swarm.leaked);
    let bu_tanks = get("bullet", "tank-column");
    let g_tanks = get("grenade", "tank-column");
    assert!(
        bu_tanks.killed < g_tanks.killed,
        "the tank column falls to splash faster than to chips: {} vs {}",
        bu_tanks.killed,
        g_tanks.killed
    );

    // ---- the aimed programs engage early where they hold ----
    for (program, sit, bound) in [
        ("beam", "swarm-line", 600),
        ("mixed", "swarm-line", 600),
        ("grenade", "shield-wall", 600),
    ] {
        let r = get(program, sit);
        assert!(
            r.first_kill_tick.is_some_and(|t| t < bound),
            "{program} engages {sit} inside {bound}: {:?}",
            r.first_kill_tick
        );
    }
}
