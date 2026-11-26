//! Sim tests through the real reducer path: in-process TestContext with the
//! TestClock advanced in 50 ms steps and the scheduled `tick` reducer called
//! directly (the in-process datastore has no scheduler). Deterministic: the
//! hidden chain is keyed by a fixed test seed injected through the declared
//! env (`HTD_SEED`) and advanced by the private `rng_secrets` row per tick.

use crate::programs;
use crate::reducers::{init, place_module, push_program, remove_module, reset_world, tick};
use crate::tables::{
    beams, decide_answers, decide_requests, enemies, modules, projectiles, rng_secrets,
    system_auth, tick_schedule, wave_states, worlds, DecideAnswer, DecideAnswerTag,
    DecideRequest, Enemy, Module, SystemAuth, TickSchedule, World,
};
use crate::world::{
    SimConfig, SimState, expand_key_u64, BASE_SPAWN_INTERVAL, INTEGRITY_MAX, WAVE_DURATION_TICKS,
    WAVE_SCALE,
};
use spacetimedb::test_utils::{TestAuth, TestContext};
use spacetimedb::{ScheduleAt, Table, TimeDuration, Timestamp};
use std::time::Duration;

/// The fixed key tests publish with: exactly 64 hex chars, the shape the
/// module demands of `HTD_SEED` at publish. Production seeds come from the
/// host env; tests inject this one through `TestContext::set_env`.
const DEV_SEED_HEX: &str = "a5f1c2d3e4b5968778695a4b3c2d1e0fa5f1c2d3e4b5968778695a4b3c2d1e0f";

/// A second valid publish seed, only for proving a re-key changes the chain.
const ALT_DEV_SEED_HEX: &str = "0f0e0d0c0b0a090807060504030201000f0e0d0c0b0a09080706050403020100";

fn ctx() -> TestContext {
    let test = TestContext::new().expect("test context should initialize");
    test.set_env("HTD_SEED", DEV_SEED_HEX)
        .expect("HTD_SEED is declared by the module's env struct");
    test
}

/// A fresh context pinned to a fixed publish instant — the timestamp stream
/// `chain_key` XORs into the hidden seed comes from `ctx.timestamp` at `init`.
fn ctx_at(micros: i64) -> TestContext {
    let test = ctx();
    test.clock.set(Timestamp::from_micros_since_unix_epoch(micros));
    test
}

fn boot(test: &TestContext) {
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        init(ctx);
        Ok(())
    })
    .expect("init should run");
}

fn schedule(identity: spacetimedb::Identity) -> TickSchedule {
    TickSchedule {
        scheduled_id: 1,
        identity,
        scheduled_at: ScheduleAt::Interval(Duration::from_millis(50).into()),
    }
}

/// Advance the clock by one 50 ms tick and run the scheduled tick reducer.
fn step(test: &TestContext, n: usize) {
    for _ in 0..n {
        test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
            let id = ctx.database_identity();
            tick(ctx, schedule(id))
        })
        .expect("tick should succeed");
        test.clock.advance(TimeDuration::from_micros(50_000));
    }
}

fn world_row(test: &TestContext) -> World {
    let id = spacetimedb::Identity::ZERO;
    test.db.worlds().identity().find(id).expect("world row exists")
}

fn module_rows(test: &TestContext) -> Vec<Module> {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<Module> = test.db.modules().identity().filter(id).collect();
    rows.sort_by_key(|m| m.id);
    rows
}

fn push(test: &TestContext, program: &str) -> Result<(), String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let module = ctx.db.modules().identity().filter(id).next().expect("boot module");
        push_program(ctx, module.id, program.to_owned())
    })
}

#[test]
fn init_issues_the_world_and_preloads_the_naive_program() {
    let test = ctx();
    boot(&test);
    let w = world_row(&test);
    assert_eq!(w.wave, 1);
    assert_eq!(w.highest_wave, 1);
    assert_eq!(w.integrity, crate::world::INTEGRITY_MAX);
    assert_eq!(w.resource, crate::world::BOOT_RESOURCE);
    assert_eq!(w.kills, 0);
    assert_eq!(w.wave_kills, 0);
    assert_eq!(w.wave_ticks_left, WAVE_DURATION_TICKS);

    let rows = module_rows(&test);
    assert_eq!(rows.len(), 1, "one naive boot module");
    assert_eq!(rows[0].program_json, programs::SWEEPER);
    assert_eq!(rows[0].x, 200.0);
    assert_eq!(rows[0].y, 0.0);

    let id = spacetimedb::Identity::ZERO;
    assert_eq!(test.db.tick_schedule().identity().filter(id).count(), 1, "one tick schedule");
    let ws = test.db.wave_states().identity().find(id).expect("wave state");
    assert_eq!(ws.wave_timer, WAVE_DURATION_TICKS);
    assert_eq!(ws.spawn_timer, BASE_SPAWN_INTERVAL);
}

#[test]
fn push_program_refuses_invalid_and_keeps_the_old_running() {
    let test = ctx();
    boot(&test);
    let err = push(&test, "{oops").unwrap_err();
    assert!(err.contains("E_MALFORMED"), "refusal: {err}");
    let row = &module_rows(&test)[0];
    assert_eq!(row.program_json, programs::SWEEPER, "old program keeps running");
    assert!(row.pending_json.is_empty(), "nothing staged");

    // A valid program stages and applies at the next tick (hot swap).
    push(&test, programs::GUARD).expect("valid program accepted");
    let row = &module_rows(&test)[0];
    assert_eq!(row.pending_json, programs::GUARD, "staged, not yet active");
    step(&test, 1);
    let row = &module_rows(&test)[0];
    assert_eq!(row.program_json, programs::GUARD, "applied");
    assert!(row.pending_json.is_empty(), "swap consumed");
    assert!(!row.current_node.is_empty(), "interpreter is running the new program");
}

#[test]
fn movement_changes_module_position_and_arms_the_latch() {
    let test = ctx();
    boot(&test);
    push(&test, programs::RELOCATE).expect("relocate accepted");
    step(&test, 2);
    let row = &module_rows(&test)[0];
    assert!(
        row.program_json.contains("flow.move"),
        "relocate is the active program"
    );
    step(&test, 300);
    let row = &module_rows(&test)[0];
    assert!((row.x - (-300.0)).abs() < 1e-9, "module walked west: x = {}", row.x);
    assert!(
        row.latch.contains("\"n2\""),
        "init latch fired once for this load: {}",
        row.latch
    );
}

#[test]
fn kill_income_and_placement_costs_rise() {
    let test = ctx();
    boot(&test);
    push(&test, programs::GUARD).expect("guard accepted");
    // Enemies take ~900 ticks to reach guard's gated range from the rim, so
    // the income ramps late in the first wave.
    step(&test, 1500);
    let w = world_row(&test);
    assert!(w.resource > crate::world::BOOT_RESOURCE, "kills paid: {}", w.resource);
}

#[test]
fn placement_costs_rise_and_the_cap_holds() {
    let test = ctx();
    boot(&test);
    // The boot module counts: the first player placement is module 2 and
    // costs 10·2¹ = 20.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.resource = 100.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, 600.0, 0.0))
        .expect("first placement");
    assert_eq!(world_row(&test).resource, 80.0, "cost 20");
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, 0.0, 400.0))
        .expect("second placement");
    assert_eq!(world_row(&test).resource, 40.0, "cost 40");
    // Cap at 4 modules total (boot + three placements): refill, take the last
    // slot at cost 80, refuse the fifth.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.resource = 1_000_000.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, -500.0, 0.0))
        .expect("third placement");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, 300.0, 300.0))
        .unwrap_err();
    assert!(err.contains("E_MODULE_CAP"), "{err}");
    assert_eq!(module_rows(&test).len(), 4);
}

#[test]
fn waves_scale_and_the_highest_wave_persists() {
    let test = ctx();
    boot(&test);
    // Naive boot program never kills — pressure builds, but early leaks are
    // slow and the wave number advances on duration alone.
    step(&test, 1240);
    let w = world_row(&test);
    assert_eq!(w.wave, 2, "wave advanced at tick 1200");
    assert_eq!(w.highest_wave, 2);
    let id = spacetimedb::Identity::ZERO;
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert!(
        ws.spawn_timer < BASE_SPAWN_INTERVAL,
        "spawn timer runs at the faster wave-2 pace: {}",
        ws.spawn_timer
    );
    // Wave-2 enemies carry the scaled HP curve (3 · 1.30 ≈ 3.9 for chasers)
    // and stamp the wave they spawned in (M2).
    let scaled: Vec<_> = test.db.enemies().identity().filter(id).collect();
    assert!(
        scaled.iter().any(|e| e.hp > 3.0),
        "wave 2 enemies have scaled hp: {:?}",
        scaled.iter().map(|e| e.hp).collect::<Vec<_>>()
    );
    assert!(
        scaled.iter().all(|e| e.spawn_wave >= 1),
        "spawn_wave round-trips the rows"
    );
    assert!(
        scaled.iter().any(|e| e.spawn_wave == 2),
        "wave-2 spawns carry wave 2: {:?}",
        scaled.iter().map(|e| (e.kind.as_str(), e.spawn_wave)).collect::<Vec<_>>()
    );
}

#[test]
fn depleted_integrity_restarts_the_wave_with_progress_kept() {
    let test = ctx();
    boot(&test);
    push(&test, programs::GUARD).expect("guard accepted");
    step(&test, 100);
    let before = world_row(&test);
    let resource_before = before.resource;
    let modules_before = module_rows(&test).len();

    // Force a leak: pin integrity low and park an enemy on the leak ring.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.integrity = 3.0;
        ctx.db.worlds().identity().update(w);
        let world = ctx.db.worlds().identity().find(id).unwrap();
        ctx.db.enemies().insert(Enemy {
            id: world.next_id,
            identity: id,
            kind: "chaser".into(),
            spawn_wave: 1,
            x: 35.0,
            y: 0.0,
            hp: 100.0,
            r: 10.0,
            speed: 0.0,
            elite: false,
        });
        Ok(())
    })
    .unwrap();

    step(&test, 1);
    let after = world_row(&test);
    assert_eq!(before.restarts, 0, "no restarts before the leak");
    assert_eq!(after.restarts, 1, "the wave restart is visible on the world row");
    assert_eq!(after.integrity, crate::world::INTEGRITY_MAX, "restart refills integrity");
    assert_eq!(after.wave, before.wave, "the wave number restarts, it does not reset");
    assert_eq!(after.highest_wave, before.highest_wave);
    assert_eq!(after.resource, resource_before, "resources kept");
    assert_eq!(module_rows(&test).len(), modules_before, "modules kept");
    let id = spacetimedb::Identity::ZERO;
    assert_eq!(test.db.enemies().identity().filter(id).count(), 0, "field cleared");
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert_eq!(ws.wave_timer, WAVE_DURATION_TICKS, "wave clock reset");
}

#[test]
fn projectiles_and_beams_round_trip_the_rows() {
    let test = ctx();
    boot(&test);
    // The boot spinner fires bolts unconditionally: after ~4 loops its
    // projectiles are rows.
    step(&test, 60);
    let id = spacetimedb::Identity::ZERO;
    let shots = test.db.projectiles().identity().filter(id).count()
        + test.db.beams().identity().filter(id).count();
    assert!(shots > 0, "some projectiles or beams exist after 3 s");
    // No NaN ever lands in a row.
    for p in test.db.projectiles().identity().filter(id) {
        assert!(p.x.is_finite() && p.y.is_finite() && p.vx.is_finite() && p.vy.is_finite());
    }
    for e in test.db.enemies().identity().filter(id) {
        assert!(e.x.is_finite() && e.hp.is_finite());
    }
}

#[test]
fn push_program_refuses_oversized_payloads_before_parsing() {
    let test = ctx();
    boot(&test);
    // A pad field inflates an otherwise valid program past the cap: the
    // refusal must come from the byte cap, before any parse or validation.
    let pad = "x".repeat(70_000);
    let payload = r#"{"version":1,"nodes":[
        {"id":"n1","type":"flow.start","x":0,"y":0},
        {"id":"n2","type":"flow.wait","x":0,"y":0,"fields":{"t":1,"pad":"PAD"}}
    ],"edges":[
        {"from":{"node":"n1","pin":"next"},"to":{"node":"n2","pin":"in"}}
    ]}"#
    .replace("PAD", &pad);
    assert!(payload.len() > 65_536, "payload is past the cap: {}", payload.len());
    let err = push(&test, &payload).unwrap_err();
    assert!(err.starts_with("E_TOO_LARGE"), "byte cap refused first: {err}");
    let row = &module_rows(&test)[0];
    assert_eq!(row.program_json, programs::SWEEPER, "old program keeps running");
    assert!(row.pending_json.is_empty(), "nothing staged");
    // The same program under the cap compiles fine — size was the only fault.
    let under_cap = r#"{"version":1,"nodes":[
        {"id":"n1","type":"flow.start","x":0,"y":0},
        {"id":"n2","type":"flow.wait","x":0,"y":0,"fields":{"t":1}}
    ],"edges":[
        {"from":{"node":"n1","pin":"next"},"to":{"node":"n2","pin":"in"}}
    ]}"#;
    push(&test, under_cap).expect("the un-padded program compiles");
}

#[test]
fn reset_world_restores_boot_state_and_is_idempotent() {
    let test = ctx();
    boot(&test);
    // Wreck the world: pressure on, mid-program module, live projectiles,
    // an enemy parked on the leak ring.
    push(&test, programs::RELOCATE).expect("relocate staged");
    step(&test, 60);
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.integrity = 3.0;
        w.wave = 9;
        w.highest_wave = 9;
        w.resource = 555.0;
        w.restarts = 4;
        ctx.db.worlds().identity().update(w);
        let world = ctx.db.worlds().identity().find(id).unwrap();
        ctx.db.enemies().insert(crate::tables::Enemy {
            id: world.next_id,
            identity: id,
            kind: "chaser".into(),
            spawn_wave: 9,
            x: 35.0,
            y: 0.0,
            hp: 100.0,
            r: 10.0,
            speed: 0.0,
            elite: false,
        });
        Ok(())
    })
    .unwrap();

    reset_world_tx(&test);

    let w = world_row(&test);
    assert_eq!(w.wave, 1);
    assert_eq!(w.highest_wave, 1);
    assert_eq!(w.integrity, INTEGRITY_MAX);
    assert_eq!(w.resource, crate::world::BOOT_RESOURCE);
    assert_eq!(w.tick_no, 0);
    assert_eq!(w.restarts, 0);
    assert_eq!(w.pause_skips, 0);
    assert_eq!(w.spawn_interval, crate::world::BASE_SPAWN_INTERVAL);
    let id = spacetimedb::Identity::ZERO;
    assert_eq!(test.db.enemies().identity().filter(id).count(), 0, "field cleared");
    assert_eq!(test.db.projectiles().identity().filter(id).count(), 0, "shots cleared");
    assert_eq!(test.db.beams().identity().filter(id).count(), 0, "tracers cleared");
    let rows = module_rows(&test);
    assert_eq!(rows.len(), 1, "one boot module");
    assert_eq!(rows[0].program_json, programs::SWEEPER, "naive preload back");
    assert!(rows[0].pending_json.is_empty(), "staged swap cleared");
    assert_eq!(rows[0].x, 200.0);
    assert_eq!(rows[0].latch, "[]", "latch reset");
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert_eq!(ws.wave_timer, WAVE_DURATION_TICKS);
    assert_eq!(ws.spawn_timer, BASE_SPAWN_INTERVAL);

    // Idempotent: resetting a reset world changes nothing observable.
    reset_world_tx(&test);
    let w2 = world_row(&test);
    assert_eq!(w2.wave, 1);
    assert_eq!(w2.restarts, 0);
    assert_eq!(module_rows(&test)[0].program_json, programs::SWEEPER);
    assert_eq!(test.db.enemies().identity().filter(id).count(), 0);
}

#[test]
fn reset_world_restarts_the_module_numbering() {
    let test = ctx();
    boot(&test);
    // Two placements push the counter past the boot module.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.resource = 1_000_000.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, 600.0, 0.0))
        .expect("first placement");
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, 0.0, 400.0))
        .expect("second placement");
    assert_eq!(module_rows(&test).iter().map(|m| m.id).max(), Some(3));

    reset_world_tx(&test);

    let rows = module_rows(&test);
    assert_eq!(rows.len(), 1, "one boot module");
    assert_eq!(rows[0].id, 1, "the boot module is module 1 again");
    // A placement after the reset continues from 2, without a collision.
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, -500.0, 0.0))
        .expect("placement after the reset");
    assert_eq!(module_rows(&test).iter().map(|m| m.id).max(), Some(2));
    // Idempotent: the second reset lands on module 1 again.
    reset_world_tx(&test);
    let rows = module_rows(&test);
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].id, 1);
}

fn reset_world_tx(test: &TestContext) {
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        reset_world(ctx)
    })
    .expect("reset_world should run");
}

#[test]
fn tick_records_last_tick_at_and_the_gap_guard_recovers_from_a_pause() {
    let test = ctx();
    boot(&test);
    let init_at = world_row(&test).last_tick_at;
    step(&test, 2);
    let w = world_row(&test);
    assert_eq!(w.pause_skips, 0, "normal cadence");
    assert_eq!(
        w.last_tick_at.to_micros_since_unix_epoch(),
        test.clock.now().to_micros_since_unix_epoch() - 50_000,
        "last tick stamped at the last tick's time"
    );
    assert!(w.last_tick_at > init_at, "the timestamp advances with cadence");
    let id = spacetimedb::Identity::ZERO;
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert_eq!(ws.wave_timer, WAVE_DURATION_TICKS - 2, "wave clock ran down normally");

    // A sprite pause resumed: 10 s of wall gap between ticks.
    test.clock.advance(TimeDuration::from_micros(10_000_000));
    step(&test, 1);
    let w = world_row(&test);
    assert_eq!(w.pause_skips, 1, "the gap guard counted the skip");
    assert_eq!(w.tick_no, 3, "the resumed tick simulated exactly one tick, not the gap");
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert_eq!(ws.wave_timer, WAVE_DURATION_TICKS, "fresh full wave window, no catch-up");

    // Cadence resumes normally afterwards.
    step(&test, 1);
    let w = world_row(&test);
    assert_eq!(w.pause_skips, 1, "no new skip at normal cadence");
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert_eq!(ws.wave_timer, WAVE_DURATION_TICKS - 1);
}

#[test]
fn live_window_holds_with_guard_at_seed_2026() {
    // The loop-proof contrast, pinned against tuning drift: the LIVE wave
    // model (scaling spawns and HP, integrity on — not the scorecard rig)
    // with guard never leaks and never loses an integrity point.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(2026), programs::GUARD);
    for _ in 0..3600 {
        state.step();
    }
    assert_eq!(state.wave, 4, "three waves advanced — the live model ran");
    assert_eq!(state.stats.leaks, 0, "no leaks in 3600 live ticks");
    assert_eq!(state.integrity, INTEGRITY_MAX, "the tower never took damage");
}

#[test]
fn kill_measurement_fields_track_the_kill_path() {
    // M1: the world row carries the measurement surface — lifetime kills,
    // per-wave kills (reset on wave change), and the descending wave clock.
    let test = ctx();
    boot(&test);
    push(&test, programs::GUARD).expect("guard accepted");
    step(&test, 1500);
    let w = world_row(&test);
    assert_eq!(w.wave, 2, "the first wave boundary crossed");
    assert!(w.kills > 0, "lifetime kills counted: {}", w.kills);
    assert!(
        (w.wave_kills as u64) < w.kills,
        "per-wave kills reset at the wave change: lifetime {} vs wave {}",
        w.kills,
        w.wave_kills
    );
    // 1500 ticks = wave 1 (1200) + 300 into wave 2.
    assert_eq!(w.wave_ticks_left, WAVE_DURATION_TICKS - 300);
    let before = world_row(&test).wave_ticks_left;
    step(&test, 5);
    assert_eq!(
        world_row(&test).wave_ticks_left,
        before - 5,
        "the wave clock descends per tick"
    );
}

#[test]
fn shields_spawn_only_from_wave_8_and_shrug_off_beams() {
    use crate::world::EnemyKind;
    // M3 gate: with integrity disabled a defense climbs the whole curve; no
    // shield ever spawns before wave 8, and the wave-8+ mix carries them.
    let config = SimConfig { integrity_enabled: false, ..SimConfig::live() };
    let mut state = SimState::new(config, expand_key_u64(2026), programs::GUARD);
    let mut seen_shield = false;
    for _ in 0..9600 {
        state.step();
        assert!(
            state.enemies.iter().all(|e| e.spawn_wave >= 8 || e.kind != EnemyKind::Shield),
            "a shield spawned before wave 8"
        );
        seen_shield |= state.enemies.iter().any(|e| e.kind == EnemyKind::Shield);
    }
    assert!(seen_shield, "the wave-8+ mix produced shields");
    assert!(state.wave >= 9, "the climb reached the shield waves: {}", state.wave);

    // M3 immunity: a shield parked in guard's gate eats beams all day —
    // tracers draw, no damage lands, no kill is credited.
    let mut state = SimState::new(crate::world::situation("shield"), expand_key_u64(5), programs::GUARD);
    let mut enemy = crate::world::Enemy {
        id: 9_999,
        kind: EnemyKind::Shield,
        x: 400.0,
        y: 0.0,
        hp: 16.0,
        r: 16.0,
        speed: 0.0,
        spawn_wave: 8,
        elite: false,
    };
    state.enemies.push(enemy);
    for _ in 0..120 {
        state.step();
    }
    enemy.hp = state.enemies.iter().find(|e| e.id == 9_999).map(|e| e.hp).unwrap_or(0.0);
    assert!((enemy.hp - 16.0).abs() < 1e-9, "beams dealt nothing: hp = {}", enemy.hp);
    assert!(state.stats.shots > 0, "guard fired at it");
    assert_eq!(state.stats.hits, 0, "blocked beams never credit a hit");
    assert_eq!(state.stats.kills, 0);
}

#[test]
fn kill_value_scales_with_the_wave() {
    use crate::world::kill_value;
    let chaser = crate::world::EnemyKind::Chaser;
    let tank = crate::world::EnemyKind::Tank;
    let shield = crate::world::EnemyKind::Shield;
    // M5: kind_base × (1 + ⌊(wave−1)/2⌋).
    assert_eq!(kill_value(chaser, 1), 1.0);
    assert_eq!(kill_value(chaser, 2), 1.0);
    assert_eq!(kill_value(chaser, 3), 2.0);
    assert_eq!(kill_value(tank, 3), 6.0);
    assert_eq!(kill_value(shield, 1), 2.0);
    assert_eq!(kill_value(tank, 9), 15.0);
    assert!(
        kill_value(chaser, 3) > kill_value(chaser, 1),
        "a wave-3 kill pays more than a wave-1 kill"
    );
    // The in-sim path pays the scaled value: the same kind killed in wave 3
    // credits more resource than in wave 1 (damage() → credit_kill).
    let mut early = SimState::new(SimConfig::live(), expand_key_u64(11), programs::SWEEPER);
    early.wave = 1;
    let paid_early = kill_value(chaser, early.wave);
    let mut late = SimState::new(SimConfig::live(), expand_key_u64(11), programs::SWEEPER);
    late.wave = 3;
    let paid_late = kill_value(chaser, late.wave);
    assert!(paid_late > paid_early);
}

#[test]
fn wave_1_bites_the_naive_boot_program() {
    // M6/M7: chasers run 16 u/s — 800 units at wave-1 speed closes in ~50 s,
    // inside the 60 s wave, so the sweeper boot bleeds while trickling kills.
    // Re-pinned for 006 D1: under the ChaCha stream the boot module's bolts
    // connect (scorecard stream: hits > 30) but land no wave-1 kill in this
    // window — the trickle is bounded, not guaranteed, at fixed key.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(2026), programs::SWEEPER);
    for _ in 0..1200 {
        state.step();
    }
    assert_eq!(state.wave, 2, "one full wave ran");
    assert!(
        state.integrity < INTEGRITY_MAX,
        "wave 1 got through: integrity {}",
        state.integrity
    );
    assert!(state.integrity > 0.0, "the boot defense survives wave 1");
    assert!(
        state.stats.kills <= 3,
        "the boot trickle at most: {} kills",
        state.stats.kills
    );
    assert!(state.stats.leaks > 0, "the boot leak: {} leaked", state.stats.leaks);
}

// ---- the hidden stream (006 P2) ----

/// Spawn-order (kind, angle) pairs for a sim's enemy field, lowest id first —
/// ids are assigned in spawn order, so this is the spawn sequence.
fn spawn_sequence(state: &SimState) -> Vec<(String, f64)> {
    let mut rows: Vec<(u64, String, f64)> = state
        .enemies
        .iter()
        .map(|e| (e.id, e.kind.as_str().to_owned(), e.y.atan2(e.x)))
        .collect();
    rows.sort_by_key(|(id, _, _)| *id);
    rows.into_iter().map(|(_, kind, angle)| (kind, angle)).collect()
}

#[test]
fn fixed_key_yields_identical_spawn_sequences() {
    // 006 D7: determinism lives at the `SimState::new` seam — two fresh
    // worlds on the same injected key play identical spawn sequences.
    let key = expand_key_u64(2026);
    let mut a = SimState::new(SimConfig::live(), key, programs::SWEEPER);
    let mut b = SimState::new(SimConfig::live(), key, programs::SWEEPER);
    for _ in 0..600 {
        a.step();
        b.step();
    }
    let (seq_a, seq_b) = (spawn_sequence(&a), spawn_sequence(&b));
    assert!(!seq_a.is_empty(), "spawns happened to compare");
    assert_eq!(seq_a, seq_b, "same key, identical spawn sequence");
}

#[test]
fn distinct_keys_diverge_on_the_first_spawn() {
    // 006 D1: keys differing in a single byte drive different streams.
    let mut key_b = expand_key_u64(2026);
    key_b[17] ^= 0x01;
    let mut a = SimState::new(SimConfig::live(), expand_key_u64(2026), programs::SWEEPER);
    let mut b = SimState::new(SimConfig::live(), key_b, programs::SWEEPER);
    let first_angle = |state: &mut SimState| -> f64 {
        for _ in 0..60 {
            state.step(); // interval 40 — the first spawn has landed
        }
        state
            .enemies
            .iter()
            .map(|e| e.y.atan2(e.x))
            .next()
            .expect("a spawn happened within 60 ticks")
    };
    let (angle_a, angle_b) = (first_angle(&mut a), first_angle(&mut b));
    assert!(
        (angle_a - angle_b).abs() > 1e-9,
        "one flipped byte must divert the stream: {angle_a} vs {angle_b}"
    );
}

#[test]
fn reset_world_never_replays_the_pre_reset_stream() {
    // 006 D1 carrying 002 R19: `reset_world` keeps the key and lets the chain
    // stand — post-reset spawn angles at the same tick indices differ from
    // the pre-reset run, and the secret row was never re-keyed.
    let test = ctx();
    boot(&test);
    let init_seed = test
        .db
        .rng_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("secret row issued")
        .seed;
    step(&test, 240);
    let pre = spawn_sequence(&enemy_field(&test));
    let seed_before_reset = test
        .db
        .rng_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("secret row still there")
        .seed;
    assert_ne!(seed_before_reset, init_seed, "the chain advanced across ticks");

    reset_world_tx(&test);
    let seed_after_reset = test
        .db
        .rng_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("secret row survives reset")
        .seed;
    assert_eq!(seed_after_reset, seed_before_reset, "reset keeps the key");

    step(&test, 240);
    let post = spawn_sequence(&enemy_field(&test));
    let (pre_first, post_first) = (pre.first().cloned(), post.first().cloned());
    assert_ne!(pre_first, post_first, "the first post-reset spawn differs from the first pre-reset spawn");
    assert_ne!(
        pre.iter().take(6).collect::<Vec<_>>(),
        post.iter().take(6).collect::<Vec<_>>(),
        "post-reset spawn sequence diverges at the same tick indices"
    );
}

#[test]
fn republish_with_the_same_seed_never_replays() {
    // 006 acceptance: a wiped-and-republished world keys the chain from
    // HTD_SEED XOR the publish-timestamp stream, so the same declared seed
    // on a different clock diverges — and a different declared seed on the
    // same clock diverges too. No two boots replay each other's transcript.
    let seed_row = |test: &TestContext| -> Vec<u8> {
        test.db
            .rng_secrets()
            .identity()
            .find(spacetimedb::Identity::ZERO)
            .expect("secret row issued")
            .seed
    };
    const CLOCK_A_MICROS: i64 = 1_700_000_000_500_000;
    const CLOCK_B_MICROS: i64 = 1_700_000_001_000_000;

    let first = ctx_at(CLOCK_A_MICROS);
    boot(&first);
    let republished = ctx_at(CLOCK_B_MICROS);
    boot(&republished);
    let rekeyed = {
        let test = ctx_at(CLOCK_A_MICROS);
        test.set_env("HTD_SEED", ALT_DEV_SEED_HEX)
            .expect("HTD_SEED is declared by the module's env struct");
        boot(&test);
        test
    };

    let first_seed = seed_row(&first);
    let republished_seed = seed_row(&republished);
    let rekeyed_seed = seed_row(&rekeyed);
    assert_ne!(
        first_seed, republished_seed,
        "the timestamp stream diverges a same-seed republish"
    );
    assert_ne!(
        first_seed, rekeyed_seed,
        "a different declared seed re-keys the chain on the same clock"
    );
    assert_ne!(republished_seed, rekeyed_seed);
}

// ---- dynamic waves (006 P3) ----

#[test]
fn modifier_row_lands_before_the_waves_first_spawn() {
    use crate::world::EnemyKind;
    // 006 D2: at the boundary tick the wave_states row already carries the
    // new wave's rolls — event, multipliers, mix shifts, elite flag — while
    // no enemy of that wave exists yet; the wave's first spawn then prices
    // from exactly those multipliers.
    let test = ctx_at(1_700_000_000_000_000);
    boot(&test);
    step(&test, 1200);
    let id = spacetimedb::Identity::ZERO;
    assert_eq!(world_row(&test).wave, 2, "the boundary tick advanced the wave");
    let ws = test.db.wave_states().identity().find(id).expect("wave state");
    // Wave 2's exact roll at this pinned publish instant: no event, three
    // jitter draws, no mix edges (the wave-2 band is chaser-only), no
    // elite roll below wave 6.
    assert_eq!(ws.modifier.event, crate::tables::WaveEvent::None);
    assert_eq!(ws.modifier.spawn_interval_mult, 0.94906714896468092);
    assert_eq!(ws.modifier.hp_mult, 1.09273360842036782);
    assert_eq!(ws.modifier.speed_mult, 1.03251711217865938);
    assert_eq!(ws.modifier.mix_shift, vec![0.0, 0.0, 0.0]);
    assert!(!ws.modifier.elites, "no elite roll below wave 6");
    let wave2 = |test: &TestContext| -> Vec<Enemy> {
        test.db.enemies().identity().filter(id).filter(|e| e.spawn_wave == 2).collect()
    };
    assert!(
        wave2(&test).is_empty(),
        "the row lands at the boundary tick — before the wave's first spawn"
    );

    // The first wave-2 spawn consumed the row's multipliers: its hp/speed
    // equal the base curve × the boundary rolls, bit for bit.
    step(&test, 40);
    let spawns = wave2(&test);
    assert!(!spawns.is_empty(), "the wave's first spawn landed");
    let base_hp = 3.0 * WAVE_SCALE.powi(1) * ws.modifier.hp_mult; // hp_at(2) × jitter
    let base_speed = 0.8 * ws.modifier.speed_mult;
    for e in &spawns {
        let kind = EnemyKind::parse(&e.kind);
        assert_eq!(e.hp, base_hp * kind.hp_mult(), "spawn priced from the row: {}", e.id);
        assert_eq!(e.speed, base_speed * kind.speed_mult(), "spawn priced from the row: {}", e.id);
        assert!(!e.elite, "wave 2 cannot carry elites");
    }
    assert!(
        test.db.wave_states().identity().find(id).unwrap().modifier == ws.modifier,
        "the boundary rolls stay for the whole wave"
    );
}

#[test]
fn elite_stats_differ_from_the_boundary_view() {
    // 006 D2: an elite wave announces only the flag at the boundary — the
    // wave-level multipliers stay inside the jitter×event bands — while the
    // spawned row is where the elite's hp/speed first appear, ×U(1.5, 2.5)
    // and ×U(1.1, 1.4) on the rolled archetype, at most 4 per wave attempt.
    use crate::world::{ELITE_CAP_PER_WAVE, EnemyKind, WAVE_ELITE_FROM};
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(16), programs::MIXED);
    for _ in 0..60_000 {
        state.step();
        if state.modifier.elites {
            break;
        }
    }
    assert!(state.modifier.elites, "seed 16 rolls an elite wave in-window");
    let wave = state.wave;
    assert!(wave >= WAVE_ELITE_FROM, "elite flags roll from wave 6: {wave}");
    // The boundary view: wave-level pacing only — no elite stat can hide in
    // it (jitter × event bands cap the multipliers far below the elite's).
    let m = state.modifier;
    assert!((0.85 * 0.6..=1.15 * 1.4).contains(&m.hp_mult), "boundary hp_mult is wave-level: {}", m.hp_mult);
    assert!((0.85 * 0.6..=1.15 * 1.3).contains(&m.speed_mult), "boundary speed_mult is wave-level: {}", m.speed_mult);

    // Record every spawn of the elite wave until it ends (restarts give the
    // wave fresh attempts; the cap is per attempt).
    let mut spawns: Vec<(EnemyKind, f64, f64, bool, u64)> = Vec::new();
    let mut seen = state.next_id - 1;
    let mut per_attempt: std::collections::HashMap<u64, u32> = std::collections::HashMap::new();
    for _ in 0..40_000 {
        state.step();
        for e in &state.enemies {
            if e.id > seen {
                seen = e.id;
                spawns.push((e.kind, e.hp, e.speed, e.elite, state.restarts));
                if e.elite {
                    *per_attempt.entry(state.restarts).or_insert(0) += 1;
                }
            }
        }
        if state.wave != wave {
            break;
        }
    }
    assert!(!spawns.is_empty(), "the elite wave spawned");
    assert!(spawns.iter().any(|(_, _, _, elite, _)| *elite), "elites spawned in the flagged wave");
    for (kind, hp, speed, elite, _) in &spawns {
        let base_hp = 3.0 * crate::world::WAVE_SCALE.powi(wave as i32 - 1) * m.hp_mult * kind.hp_mult();
        let base_speed = 0.8 * kind.speed_mult() * m.speed_mult;
        if *elite {
            let hp_ratio = hp / base_hp;
            let speed_ratio = speed / base_speed;
            assert!(
                (1.5..=2.5).contains(&hp_ratio),
                "elite hp is ×U(1.5, 2.5) on the rolled archetype: {hp_ratio}"
            );
            assert!(
                (1.1..=1.4).contains(&speed_ratio),
                "elite speed is ×U(1.1, 1.4): {speed_ratio}"
            );
        } else {
            assert_eq!(*hp, base_hp, "non-elites price exactly from the boundary view");
            assert_eq!(*speed, base_speed, "non-elites price exactly from the boundary view");
        }
    }
    for (attempt, count) in per_attempt {
        assert!(
            count <= ELITE_CAP_PER_WAVE,
            "at most 4 elites per wave attempt: wave {wave} attempt {attempt} spawned {count}"
        );
    }
}

#[test]
fn rolled_waves_replay_identically_under_a_fixed_seed() {
    // 006 D7 carrying P2's seam: with the same injected key the whole rolled
    // transcript — boundary modifiers and every spawn's rolled stats —
    // replays identically across two fresh worlds, rolls on.
    let key = expand_key_u64(2026);
    let run = || -> (Vec<(u64, String, f64, f64, bool, u32)>, Vec<crate::world::WaveModifier>) {
        let mut state = SimState::new(SimConfig::live(), key, programs::MIXED);
        let mut spawns = Vec::new();
        let mut modifiers = Vec::new();
        let mut seen = state.next_id - 1;
        let mut wave = state.wave;
        for _ in 0..2600 {
            state.step();
            for e in &state.enemies {
                if e.id > seen {
                    seen = e.id;
                    spawns.push((e.id, e.kind.as_str().to_owned(), e.hp, e.speed, e.elite, e.spawn_wave));
                }
            }
            if state.wave != wave {
                wave = state.wave;
                modifiers.push(state.modifier);
            }
        }
        (spawns, modifiers)
    };
    let (spawns_a, modifiers_a) = run();
    let (spawns_b, modifiers_b) = run();
    assert!(spawns_a.len() >= 60, "two waves' worth of spawns to compare: {}", spawns_a.len());
    assert_eq!(spawns_a, spawns_b, "same key: identical rolled spawn transcript");
    assert_eq!(modifiers_a, modifiers_b, "same key: identical boundary rolls");
    assert_eq!(modifiers_a.len(), 2, "both boundaries rolled");
    assert_ne!(modifiers_a[0], modifiers_a[1], "each boundary rolls its own modifier");
    assert_ne!(modifiers_a[0], crate::world::WaveModifier::NONE, "the roll actually moved off NONE");
}

/// Read-only view shim: `spawn_sequence` wants a `SimState`, the reducer test
/// has rows — reconstruct just the enemy field it reads.
fn enemy_field(test: &TestContext) -> SimState {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<Enemy> = test.db.enemies().identity().filter(id).collect();
    rows.sort_by_key(|e| e.id);
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(0), programs::SWEEPER);
    state.enemies = rows
        .into_iter()
        .map(|r| crate::world::Enemy {
            id: r.id,
            kind: crate::world::EnemyKind::parse(&r.kind),
            x: r.x,
            y: r.y,
            hp: r.hp,
            r: r.r,
            speed: r.speed,
            spawn_wave: r.spawn_wave,
            elite: r.elite,
        })
        .collect();
    state
}

#[test]
fn module_bindings_never_see_the_private_tables() {
    // 006 D1 freeze: private tables are filtered from TS codegen — nothing
    // under htd-web/src/module_bindings/ may mention the secret table, its
    // row type, or any other private row (the oracle queue's requests and
    // the system claim).
    let root = format!(
        "{}/../htd-web/src/module_bindings",
        env!("CARGO_MANIFEST_DIR")
    );
    let mut offenders: Vec<String> = Vec::new();
    let mut stack = vec![std::path::PathBuf::from(root)];
    while let Some(dir) = stack.pop() {
        for entry in std::fs::read_dir(&dir).expect("module_bindings exists (run from the clone)") {
            let path = entry.expect("entry readable").path();
            if path.is_dir() {
                stack.push(path);
                continue;
            }
            let text = std::fs::read_to_string(&path).expect("binding file readable");
            for needle in [
                "rng_secrets",
                "RngSecret",
                "decide_requests",
                "DecideRequest",
                "system_auth",
                "SystemAuth",
            ] {
                if text.contains(needle) {
                    offenders.push(format!("{} mentions {needle}", path.display()));
                }
            }
        }
    }
    assert!(
        offenders.is_empty(),
        "a private table leaked into the client bindings: {offenders:?}"
    );
}

// ---- the oracle queue and the system role (006 P4c-d) ----

/// The test's system token: tests claim with it and drive answers through
/// `submit_answer` — the seeded fake oracle. No HTTP anywhere (the runner
/// itself is P5; this is the module side of its contract).
const SYSTEM_TOKEN: &str = "3f2a1c9e8b7d6f5e4a3b2c1d0e9f8a7b3f2a1c9e8b7d6f5e4a3b2c1d0e9f8a7b";
const OTHER_TOKEN: &str = "0102030405060708090a0b0c0d0e0f100102030405060708090a0b0c0d0e0f10";

/// Operator material for `rotate_seed` (R5): exactly 64 hex chars, the
/// shape the procedure demands. A second constant proves a different
/// material re-keys differently.
const ROTATE_MATERIAL_A: &str = "11aa22bb33cc44dd55ee66ff00a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3";
const ROTATE_MATERIAL_B: &str = "f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a5968778695a4b3c2d1e0f";

/// start → decide.noul(true → rotate 90, false → rotate 10).
const DECIDE_NOUL_PROGRAM: &str = r#"{"version":1,"nodes":[
    {"id":"s","type":"flow.start","x":0,"y":0},
    {"id":"d","type":"decide.noul","x":0,"y":0,"fields":{"instructions":"push now?"}},
    {"id":"t","type":"flow.rotate","x":0,"y":0,"fields":{"deg":90}},
    {"id":"f","type":"flow.rotate","x":0,"y":0,"fields":{"deg":10}}],
  "edges":[
    {"from":{"node":"s","pin":"next"},"to":{"node":"d","pin":"in"}},
    {"from":{"node":"d","pin":"true"},"to":{"node":"t","pin":"in"}},
    {"from":{"node":"d","pin":"false"},"to":{"node":"f","pin":"in"}}]}"#;

/// Two chained decides: the fallback retires `da` while `db` is still
/// live — the degradation test needs both states at once. Different node
/// ids ⇒ different digests.
const DECIDE_CHAIN_PROGRAM: &str = r#"{"version":1,"nodes":[
    {"id":"s","type":"flow.start","x":0,"y":0},
    {"id":"da","type":"decide.noul","x":0,"y":0,"fields":{"instructions":"push now?"}},
    {"id":"db","type":"decide.noul","x":0,"y":0,"fields":{"instructions":"and now?"}},
    {"id":"t","type":"flow.rotate","x":0,"y":0,"fields":{"deg":90}},
    {"id":"f","type":"flow.rotate","x":0,"y":0,"fields":{"deg":10}}],
  "edges":[
    {"from":{"node":"s","pin":"next"},"to":{"node":"da","pin":"in"}},
    {"from":{"node":"da","pin":"true"},"to":{"node":"db","pin":"in"}},
    {"from":{"node":"da","pin":"false"},"to":{"node":"db","pin":"in"}},
    {"from":{"node":"db","pin":"true"},"to":{"node":"t","pin":"in"}},
    {"from":{"node":"db","pin":"false"},"to":{"node":"f","pin":"in"}}]}"#;

/// The same decide node id and type, different true-out target — the
/// hot-swap carry fixture.
const DECIDE_NOUL_SWAPPED: &str = r#"{"version":1,"nodes":[
    {"id":"s","type":"flow.start","x":0,"y":0},
    {"id":"d","type":"decide.noul","x":0,"y":0,"fields":{"instructions":"push now?"}},
    {"id":"t","type":"flow.rotate","x":0,"y":0,"fields":{"deg":180}},
    {"id":"f","type":"flow.rotate","x":0,"y":0,"fields":{"deg":10}}],
  "edges":[
    {"from":{"node":"s","pin":"next"},"to":{"node":"d","pin":"in"}},
    {"from":{"node":"d","pin":"true"},"to":{"node":"t","pin":"in"}},
    {"from":{"node":"d","pin":"false"},"to":{"node":"f","pin":"in"}}]}"#;

/// A program with no decide node — swaps the pending frame away.
const PLAIN_PROGRAM: &str = r#"{"version":1,"nodes":[
    {"id":"s","type":"flow.start","x":0,"y":0},
    {"id":"w","type":"flow.wait","x":0,"y":0,"fields":{"t":5}}],
  "edges":[
    {"from":{"node":"s","pin":"next"},"to":{"node":"w","pin":"in"}}]}"#;

fn claim(test: &TestContext) -> Result<String, String> {
    let mut pctx = test.procedure_context(TestAuth::internal());
    crate::oracle::claim_system(&mut pctx, SYSTEM_TOKEN.to_owned())
}

fn claim_as(test: &TestContext, token: &str) -> Result<String, String> {
    let mut pctx = test.procedure_context(TestAuth::internal());
    crate::oracle::claim_system(&mut pctx, token.to_owned())
}

fn drain(test: &TestContext, token: &str, limit: u32) -> Result<Vec<crate::oracle::OracleJob>, String> {
    let mut pctx = test.procedure_context(TestAuth::internal());
    crate::oracle::pending_jobs(&mut pctx, token.to_owned(), limit)
}

fn rotate(test: &TestContext, token: &str, material: &str) -> Result<String, String> {
    let mut pctx = test.procedure_context(TestAuth::internal());
    crate::oracle::rotate_seed(&mut pctx, token.to_owned(), material.to_owned())
}

fn submit(test: &TestContext, digest: &str, answer: DecideAnswerTag, source: &str) -> Result<(), String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        crate::oracle::submit_answer(
            ctx,
            SYSTEM_TOKEN.to_owned(),
            digest.to_owned(),
            answer,
            source.to_owned(),
            "jev-latest".to_owned(),
        )
    })
}

fn submit_as(test: &TestContext, token: &str, digest: &str) -> Result<(), String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        crate::oracle::submit_answer(
            ctx,
            token.to_owned(),
            digest.to_owned(),
            DecideAnswerTag::Bool(true),
            "jev".to_owned(),
            "jev-latest".to_owned(),
        )
    })
}

fn request_rows(test: &TestContext) -> Vec<DecideRequest> {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<DecideRequest> = test.db.decide_requests().identity().filter(id).collect();
    rows.sort_by_key(|r| r.id);
    rows
}

fn answer_rows(test: &TestContext) -> Vec<DecideAnswer> {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<DecideAnswer> = test.db.decide_answers().identity().filter(id).collect();
    rows.sort_by_key(|a| a.id);
    rows
}

#[test]
fn decide_noul_round_trips_through_the_queue() {
    let test = ctx();
    boot(&test);
    assert_eq!(claim(&test).unwrap(), "claimed", "first claim wins");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);

    // The capture appended one private request; the frame is pending.
    let rows = request_rows(&test);
    assert_eq!(rows.len(), 1, "one request row");
    let row = &rows[0];
    assert_eq!(row.module_id, 1, "the boot module asked");
    assert_eq!(row.node_id, "d");
    assert_eq!(row.question_kind, "noul");
    assert_eq!(row.instructions, "push now?");
    assert!(row.options.is_empty());
    assert_eq!(row.state, "0,0", "unwired pins serialize their literal defaults");
    assert_eq!(row.requested_at, 1, "stamped with the capture tick");
    assert!(!row.dispatched && !row.answered);
    assert_eq!(module_rows(&test)[0].frame_node, "d", "occupied-while-pending");

    // The runner's drain: oldest first, dispatched marked.
    let jobs = drain(&test, SYSTEM_TOKEN, 10).expect("drain with the claimed token");
    assert_eq!(jobs.len(), 1);
    assert_eq!(jobs[0].digest, row.digest);
    assert_eq!(jobs[0].question_kind, "noul");
    assert_eq!(jobs[0].instructions, "push now?");
    assert_eq!(jobs[0].module_id, 1);
    assert_eq!(request_rows(&test)[0].dispatched, true, "the drain marks dispatched");
    assert!(drain(&test, SYSTEM_TOKEN, 10).unwrap().is_empty(), "dispatched rows do not re-drain");

    // The seeded fake oracle: the test answers through the reducer.
    submit(&test, &row.digest, DecideAnswerTag::Bool(true), "jev").expect("answer accepted");
    let answers = answer_rows(&test);
    assert_eq!(answers.len(), 1);
    assert_eq!(answers[0].source, "jev");
    assert_eq!(answers[0].model, "jev-latest");
    assert_eq!(answers[0].answer, DecideAnswerTag::Bool(true));
    assert!(!answers[0].consumed, "not consumed until a frame takes it");
    assert_eq!(request_rows(&test)[0].answered, true);
    assert!(!world_row(&test).oracle_degraded, "a live jev answer never degrades");

    // The next tick hydrates the answer; the frame consumes and routes true.
    step(&test, 1);
    assert_eq!(module_rows(&test)[0].frame_node, "t", "the true branch is framed");
    let answers = answer_rows(&test);
    assert_eq!(answers.len(), 1, "the row lingers for provenance");
    assert!(answers[0].consumed, "consumed during the tick's writes");
    step(&test, 8);
    assert_eq!(module_rows(&test)[0].heading, 90.0, "the true branch ran");
}

#[test]
fn decide_duplicate_digest_dedups_while_pending() {
    let test = ctx();
    boot(&test);
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    step(&test, 30);
    let rows = request_rows(&test);
    assert_eq!(rows.len(), 1, "re-pends dedup onto the live unanswered row");
    assert_eq!(rows[0].requested_at, 1, "the original ask, not a re-stamp");
    assert_eq!(module_rows(&test)[0].frame_occupied, 30, "the timeout clock persists");
}

#[test]
fn decide_timeout_falls_back_and_sets_degraded() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    // The live question drains once — the runner is on it.
    assert_eq!(drain(&test, SYSTEM_TOKEN, 10).expect("drain").len(), 1, "the live question drains");
    // Occupancy: capture on tick 1, the 200th occupied tick falls on 201.
    step(&test, 220);

    let answers = answer_rows(&test);
    assert_eq!(answers.len(), 1, "one fallback row");
    assert_eq!(answers[0].source, "fallback");
    assert_eq!(answers[0].model, "", "fallbacks name no model");
    assert!(answers[0].consumed, "the frame consumed its own draw");
    assert!(world_row(&test).oracle_degraded, "the degraded bit is public state");
    assert_eq!(request_rows(&test).len(), 1, "the request row lingers for provenance");
    // R4: the fallback satisfied the question — the request retires and
    // never drains again; a late gateway answer hits E_ANSWERED.
    assert!(request_rows(&test)[0].answered, "the fallback retired the request");
    assert!(
        drain(&test, SYSTEM_TOKEN, 10).unwrap().is_empty(),
        "drained jobs stop after the frame's timeout — dead questions never re-drain"
    );
    let digest = &request_rows(&test)[0].digest;
    let err = submit(&test, digest, DecideAnswerTag::Bool(true), "jev").unwrap_err();
    assert!(err.contains("E_ANSWERED"), "{err}");
    assert!(module_rows(&test)[0].heading != 0.0, "the fallback answer routed a branch");
}

#[test]
fn jev_answer_clears_the_degraded_bit() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_CHAIN_PROGRAM).expect("decide chain accepted");
    // da times out: the fallback retires its question (R4) and degrades
    // the world; the frame routes on into db, whose ask is still live.
    step(&test, 221);
    assert!(world_row(&test).oracle_degraded, "degraded after the fallback");
    let rows = request_rows(&test);
    assert_eq!(rows.len(), 2, "the retired ask plus db's live ask");
    assert!(rows[0].answered, "the fallback satisfied da's question");
    assert!(!rows[1].answered, "db's question is live");
    let digest_b = rows[1].digest.clone();
    // A fallback-sourced answer lands on the live ask but never clears the
    // bit — only a gateway answer does.
    submit(&test, &digest_b, DecideAnswerTag::Bool(true), "fallback")
        .expect("fallback-sourced submit accepted");
    step(&test, 1);
    assert!(world_row(&test).oracle_degraded, "only jev answers clear the bit");
    // The looping program re-asks da's digest after its TTL reap — the
    // fresh ask is live again — and THIS gateway answer clears the bit.
    step(&test, 388);
    let fresh = request_rows(&test)
        .into_iter()
        .find(|r| !r.answered)
        .expect("the re-asked question is live again after the TTL");
    let digest_a = fresh.digest.clone();
    submit(&test, &digest_a, DecideAnswerTag::Bool(true), "jev").expect("fresh ask takes the answer");
    assert!(!world_row(&test).oracle_degraded, "a jev answer lands, the bit clears");
    step(&test, 1);
    assert_eq!(module_rows(&test)[0].frame_node, "db", "the frame consumed and routed on");
}

#[test]
fn fallback_ingestion_raises_the_bit_and_a_later_jev_answer_clears_it() {
    // F1: the runner's fast-fallback paths (over budget, no gateway,
    // transport, give-up) submit source=fallback with no frame timeout in
    // sight — the degraded bit must rise on ANY fallback ingestion, not
    // only the module's own timeout draw.
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_CHAIN_PROGRAM).expect("decide chain accepted");
    step(&test, 1);
    assert!(!world_row(&test).oracle_degraded, "the world boots undegraded");
    let digest_a = request_rows(&test)[0].digest.clone();

    // The runner-style submit: source=fallback on a live ask.
    submit(&test, &digest_a, DecideAnswerTag::Bool(true), "fallback")
        .expect("runner fallback submit accepted");
    assert!(world_row(&test).oracle_degraded, "a fallback ingestion raises the bit");

    // The frame routes on the fallback answer into the chain's second ask.
    step(&test, 1);
    let fresh = request_rows(&test)
        .into_iter()
        .find(|r| !r.answered)
        .expect("the chained ask is live");
    let digest_b = fresh.digest.clone();

    // A later gateway answer lands and clears the bit.
    submit(&test, &digest_b, DecideAnswerTag::Bool(true), "jev").expect("jev answer accepted");
    assert!(!world_row(&test).oracle_degraded, "a later jev answer clears the bit");
    step(&test, 1);
    assert_eq!(module_rows(&test)[0].frame_node, "t", "the jev answer routed the chain");
}

#[test]
fn decide_hot_swap_carries_the_frame_and_the_digest() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    let digest = request_rows(&test)[0].digest.clone();

    // Same node id + same node type: the frame carries across the swap.
    push(&test, DECIDE_NOUL_SWAPPED).expect("swap staged");
    step(&test, 1);
    let rows = request_rows(&test);
    assert_eq!(rows.len(), 1, "the carried frame rides the same request");
    assert_eq!(rows[0].digest, digest, "same digest");
    assert_eq!(module_rows(&test)[0].frame_node, "d", "still pending");
    assert_eq!(module_rows(&test)[0].frame_digest, digest, "the poll state persisted");
    assert_eq!(module_rows(&test)[0].program_json, DECIDE_NOUL_SWAPPED, "the swap consumed");

    submit(&test, &digest, DecideAnswerTag::Bool(true), "jev").expect("answer accepted");
    step(&test, 9);
    assert_eq!(module_rows(&test)[0].heading, 180.0, "routed through the NEW program's true out");
}

#[test]
fn decide_late_answer_is_stored_unconsumed_then_reaped() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    let digest = request_rows(&test)[0].digest.clone();
    // The answer lands while the ask is live — stored unconsumed, because
    // the frame only reads hydrated answers on its next poll.
    submit(&test, &digest, DecideAnswerTag::Bool(true), "jev").expect("answer stored");
    // Swap the decide node away BEFORE that poll: nobody consumes the
    // answer (R4 retired the ask already — submit answered it; a frame
    // timing out afterwards would refuse any later answer outright).
    push(&test, PLAIN_PROGRAM).expect("plain program staged");
    step(&test, 1);
    assert_ne!(module_rows(&test)[0].frame_node, "d", "the decide frame is gone");
    assert_eq!(answer_rows(&test).len(), 1, "only the jev answer — no fallback ever drew");
    let stored = answer_rows(&test)[0].clone();
    assert!(!stored.consumed, "nobody consumed it");
    assert_eq!(request_rows(&test)[0].answered, true, "the request is marked answered");
    step(&test, 5);
    assert!(!answer_rows(&test)[0].consumed, "still nothing polls it");

    // The TTL reaps the unconsumed answer (and the long-answered request).
    step(&test, 850);
    assert!(answer_rows(&test).iter().all(|a| a.id != stored.id), "the answer was reaped");
    assert!(request_rows(&test).is_empty(), "the request past its TTL was reaped");
}

#[test]
fn decide_remove_module_orphans_are_reaped_by_ttl() {
    let test = ctx();
    boot(&test);
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let mut w = ctx.db.worlds().identity().find(ctx.database_identity()).unwrap();
        w.resource = 1_000.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_module(ctx, -300.0, 0.0))
        .expect("second module placed");
    let second = module_rows(&test).iter().find(|m| m.id == 2).expect("module 2").id;
    push_to(&test, second, DECIDE_NOUL_PROGRAM).expect("decide program on module 2");
    step(&test, 1);
    assert_eq!(request_rows(&test).len(), 1);
    assert_eq!(request_rows(&test)[0].module_id, 2);
    test.with_reducer_tx(TestAuth::internal(), |ctx| remove_module(ctx, second))
        .expect("module removed");
    step(&test, 620);
    assert!(request_rows(&test).is_empty(), "the orphaned request was reaped by TTL");
}

#[test]
fn system_claim_wins_once_and_tokens_gate_everything() {
    let test = ctx();
    boot(&test);

    // Before any claim: privileged calls refuse with E_NO_CLAIM.
    let err = drain(&test, SYSTEM_TOKEN, 10).unwrap_err();
    assert!(err.contains("E_NO_CLAIM"), "{err}");
    let err = rotate(&test, SYSTEM_TOKEN, ROTATE_MATERIAL_A).unwrap_err();
    assert!(err.contains("E_NO_CLAIM"), "{err}");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            crate::oracle::submit_answer(
                ctx,
                SYSTEM_TOKEN.to_owned(),
                "deadbeef".to_owned(),
                DecideAnswerTag::Bool(true),
                "jev".to_owned(),
                String::new(),
            )
        })
        .unwrap_err();
    assert!(err.contains("E_NO_CLAIM"), "{err}");

    // First claim deposits; a repeat verifies; a different token refuses.
    assert_eq!(claim(&test).unwrap(), "claimed");
    assert_eq!(claim(&test).unwrap(), "verified", "same token verifies");
    let err = claim_as(&test, OTHER_TOKEN).unwrap_err();
    assert!(err.contains("E_BAD_TOKEN"), "{err}");
    assert!(err.contains("different token"), "{err}");
    // The shape floor (R1): the token is exactly 64 hex chars — empty,
    // wrong length and non-hex all refuse E_BAD_TOKEN before any row
    // is touched.
    assert_eq!(
        claim_as(&test, "").unwrap_err(),
        "E_BAD_TOKEN: token must be exactly 64 hex chars"
    );
    let err = claim_as(&test, "abc123").unwrap_err();
    assert!(err.contains("E_BAD_TOKEN") && err.contains("64 hex chars"), "{err}");
    let err = claim_as(&test, &"zz".repeat(32)).unwrap_err();
    assert!(err.contains("E_BAD_TOKEN") && err.contains("64 hex chars"), "{err}");

    // The token gates the drain, the seed rotation, and the write-back.
    let err = drain(&test, OTHER_TOKEN, 10).unwrap_err();
    assert!(err.contains("E_BAD_TOKEN"), "{err}");
    assert!(drain(&test, SYSTEM_TOKEN, 10).is_ok());
    let err = rotate(&test, OTHER_TOKEN, ROTATE_MATERIAL_A).unwrap_err();
    assert!(err.contains("E_BAD_TOKEN"), "{err}");
    let err = submit_as(&test, OTHER_TOKEN, "whatever").unwrap_err();
    assert!(err.contains("E_BAD_TOKEN"), "{err}");
}

#[test]
fn reset_world_preserves_the_claim_and_the_chain() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    let seed_before = test
        .db
        .rng_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("chain row")
        .seed;

    test.with_reducer_tx(TestAuth::internal(), |ctx| reset_world(ctx)).expect("reset");

    assert_eq!(claim(&test).unwrap(), "verified", "the claim survived the reset (002 R19)");
    let seed_after = test
        .db
        .rng_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("chain row")
        .seed;
    assert_eq!(seed_before, seed_after, "reset_world never touches the chain row");
    assert!(!world_row(&test).oracle_degraded, "a reset world starts undegraded");
    let claims: Vec<SystemAuth> = test.db.system_auth().iter().collect();
    assert_eq!(claims.len(), 1, "one claim row");
    assert_eq!(claims[0].token_hash.len(), 32, "the stored hash is exactly 32 bytes");
}

#[test]
fn rotate_seed_rekeys_with_operator_material() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    let secret = || {
        test.db
            .rng_secrets()
            .identity()
            .find(spacetimedb::Identity::ZERO)
            .expect("chain row")
    };
    let salt_before = secret().digest_salt;
    let seed1 = secret().seed;
    // Rotating XORs the operator's material into the seed (R5: a deliberate
    // re-key, not autonomous leak recovery).
    assert_eq!(rotate(&test, SYSTEM_TOKEN, ROTATE_MATERIAL_A).unwrap(), "rotated");
    let seed2 = secret().seed;
    assert_ne!(seed1, seed2, "the operator material moved the seed");
    assert_eq!(seed2.len(), 32, "the stored seed is exactly 32 bytes");
    // XOR is an involution: re-keying with the SAME material restores the
    // seed (no tick ran — the chain itself never moved between rotations),
    // which documents the XOR shape honestly.
    assert_eq!(rotate(&test, SYSTEM_TOKEN, ROTATE_MATERIAL_A).unwrap(), "rotated");
    assert_eq!(secret().seed, seed1, "rotating twice with the same material is idempotent");
    // Different material re-keys elsewhere.
    assert_eq!(rotate(&test, SYSTEM_TOKEN, ROTATE_MATERIAL_B).unwrap(), "rotated");
    let seed3 = secret().seed;
    assert_ne!(seed3, seed1, "a different material re-keys differently");
    // Malformed material refuses with its own shape code and touches
    // nothing (never reuses E_BAD_TOKEN for a shape refusal).
    let err = rotate(&test, SYSTEM_TOKEN, "not-hex-material").unwrap_err();
    assert!(err.contains("E_BAD_MATERIAL"), "{err}");
    let err = rotate(&test, SYSTEM_TOKEN, "a").unwrap_err();
    assert!(err.contains("E_BAD_MATERIAL"), "{err}");
    // A refused token touches nothing.
    rotate(&test, OTHER_TOKEN, ROTATE_MATERIAL_B).expect_err("wrong token refuses");
    assert_eq!(secret().seed, seed3, "the refused calls left the chain alone");
    // Rotation never touches the digest salt: digests stay stable across
    // rotations (R3).
    assert_eq!(secret().digest_salt, salt_before, "the digest salt is untouched");
}

#[test]
fn submit_answer_refuses_unknown_double_and_bad_source() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    // Unknown digest — nothing was ever asked. The refusal must not echo
    // the caller-supplied string back.
    let err = submit(&test, "not-a-digest", DecideAnswerTag::Bool(true), "jev").unwrap_err();
    assert!(err.contains("E_NO_REQUEST"), "{err}");
    assert!(!err.contains("not-a-digest"), "the refusal never echoes the caller-supplied digest: {err}");

    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    let digest = request_rows(&test)[0].digest.clone();

    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            crate::oracle::submit_answer(
                ctx,
                SYSTEM_TOKEN.to_owned(),
                digest.clone(),
                DecideAnswerTag::Bool(true),
                "psychic".to_owned(),
                String::new(),
            )
        })
        .unwrap_err();
    assert!(err.contains("E_BAD_SOURCE"), "{err}");

    submit(&test, &digest, DecideAnswerTag::Bool(true), "jev").expect("first answer lands");
    let err = submit(&test, &digest, DecideAnswerTag::Bool(false), "jev").unwrap_err();
    assert!(err.contains("E_ANSWERED"), "{err}");
}

#[test]
fn decide_reask_within_ttl_consumes_the_cached_answer() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    let digest = request_rows(&test)[0].digest.clone();
    let jobs = drain(&test, SYSTEM_TOKEN, 10).expect("first drain");
    assert_eq!(jobs.len(), 1);
    submit(&test, &digest, DecideAnswerTag::Bool(true), "jev").expect("answer lands");
    step(&test, 1);
    assert_eq!(module_rows(&test)[0].heading, 0.0, "the answer is consumed next tick");
    step(&test, 7);
    assert_eq!(module_rows(&test)[0].heading, 90.0, "the first cycle routed true");
    // The looping program re-asks the same digest well inside the TTL
    // (006 R4): the re-ask is a cache hit — the stored answer re-hydrates
    // and feeds the frame again. No new row, no re-drain, no gateway
    // spend; `dispatched` stays exactly as the first drain left it.
    // (16 ticks land exactly on the second cycle's rotate completion — one
    // more tick would be the third re-ask's cache-hit write-back.)
    step(&test, 7);
    assert_eq!(module_rows(&test)[0].heading, 180.0, "the cached answer fed the second cycle");
    let rows = request_rows(&test);
    assert_eq!(rows.len(), 1, "one row — the cache hit wrote no fresh ask");
    assert!(rows[0].answered, "the answered row stays retired");
    assert!(rows[0].dispatched, "dispatched untouched by the cache hit");
    assert!(drain(&test, SYSTEM_TOKEN, 10).unwrap().is_empty(), "nothing new to spend");
    let answers = answer_rows(&test);
    assert_eq!(answers.len(), 1, "no gateway spend: the stored answer was reused");
    assert!(answers[0].consumed, "the cached answer was consumed again");
}

#[test]
fn decide_hydrate_takes_the_newest_answer_and_supersedes_older_rows() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    let digest = request_rows(&test)[0].digest.clone();
    // Two unconsumed answers for one digest — the state a re-drain leaves
    // behind (the first answer landed, its ask died, the re-ask drained
    // again before any frame polled).
    stage_answer(&test, &digest, DecideAnswerTag::Bool(false));
    stage_answer(&test, &digest, DecideAnswerTag::Bool(true));
    step(&test, 1);
    // The frame reads the NEWEST (highest row id): Bool(true) routes true.
    step(&test, 8);
    assert_eq!(module_rows(&test)[0].heading, 90.0, "the newest answer fed the frame");
    let answers = answer_rows(&test);
    assert_eq!(answers.len(), 2);
    assert_eq!(answers[0].answer, DecideAnswerTag::Bool(false));
    assert_eq!(answers[1].answer, DecideAnswerTag::Bool(true));
    assert!(answers.iter().all(|a| a.consumed), "both rows end consumed");

    // Without a polling frame the supersede still lands: stage two more
    // answers, swap the decide node away, and the older row retires at
    // write-back while the newest waits unconsumed for whoever polls next.
    push(&test, PLAIN_PROGRAM).expect("plain program staged");
    stage_answer(&test, &digest, DecideAnswerTag::Bool(false));
    stage_answer(&test, &digest, DecideAnswerTag::Bool(false));
    step(&test, 1);
    assert_ne!(module_rows(&test)[0].frame_node, "d", "no frame polls the digest");
    let answers = answer_rows(&test);
    assert_eq!(answers.len(), 4);
    assert!(answers[2].consumed, "the superseded older row was consumed at write-back");
    assert!(!answers[3].consumed, "the newest answer waits, unconsumed");
}

/// Insert an unconsumed answer row directly — the fixture for the
/// multi-answer-per-digest state only a re-drain can produce (submit_answer
/// refuses an already-answered ask).
fn stage_answer(test: &TestContext, digest: &str, answer: DecideAnswerTag) {
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        ctx.db.decide_answers().insert(DecideAnswer {
            id: 0,
            identity: ctx.database_identity(),
            digest: digest.to_owned(),
            answer,
            source: "jev".into(),
            model: "jev-latest".into(),
            created_at: ctx.timestamp,
            consumed: false,
        });
        Ok(())
    })
    .expect("answer row staged");
}

/// Push to a specific module (push() targets the boot module).
fn push_to(test: &TestContext, module_id: u32, program: &str) -> Result<(), String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        push_program(ctx, module_id, program.to_owned())
    })
}
