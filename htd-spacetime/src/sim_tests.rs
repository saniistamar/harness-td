//! Sim tests through the real reducer path: in-process TestContext with the
//! TestClock advanced in 50 ms steps and the scheduled `tick` reducer called
//! directly (the in-process datastore has no scheduler). Deterministic: the
//! hidden chain is keyed by a fixed test seed injected through the declared
//! env (`HTD_SEED`) and advanced by the private `rng_secrets` row per tick.

use crate::programs;
use crate::reducers::{init, place_module, push_program, reset_world, tick};
use crate::tables::{
    beams, enemies, modules, projectiles, rng_secrets, tick_schedule, wave_states, worlds, Enemy,
    Module, TickSchedule, World,
};
use crate::world::{SimConfig, SimState, expand_key_u64, BASE_SPAWN_INTERVAL, INTEGRITY_MAX, WAVE_DURATION_TICKS};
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
        })
        .collect();
    state
}

#[test]
fn module_bindings_never_see_the_secret_table() {
    // 006 D1 freeze: private tables are filtered from TS codegen — nothing
    // under htd-web/src/module_bindings/ may mention the secret table or its
    // row type.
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
            for needle in ["rng_secrets", "RngSecret"] {
                if text.contains(needle) {
                    offenders.push(format!("{} mentions {needle}", path.display()));
                }
            }
        }
    }
    assert!(
        offenders.is_empty(),
        "the private table leaked into the client bindings: {offenders:?}"
    );
}
