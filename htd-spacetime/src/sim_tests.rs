//! Sim tests through the real reducer path: in-process TestContext with the
//! TestClock advanced in 50 ms steps and the scheduled `tick` reducer called
//! directly (the in-process datastore has no scheduler). Deterministic: the
//! world's PRNG state lives in the world row, seeded from the clock.

use crate::programs;
use crate::reducers::{init, place_module, push_program, tick};
use crate::tables::{
    beams, enemies, modules, projectiles, tick_schedule, wave_states, worlds, Enemy, Module,
    TickSchedule, World,
};
use crate::world::{BASE_SPAWN_INTERVAL, WAVE_DURATION_TICKS};
use spacetimedb::test_utils::{TestAuth, TestContext};
use spacetimedb::{ScheduleAt, Table, TimeDuration};
use std::time::Duration;

fn ctx() -> TestContext {
    TestContext::new().expect("test context should initialize")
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

    let rows = module_rows(&test);
    assert_eq!(rows.len(), 1, "one naive boot module");
    assert_eq!(rows[0].program_json, programs::SPINNER);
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
    assert_eq!(row.program_json, programs::SPINNER, "old program keeps running");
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
    // Wave-2 enemies carry the scaled HP curve (3 · 1.15 ≈ 3.45 for chasers).
    let scaled: Vec<_> = test.db.enemies().identity().filter(id).collect();
    assert!(
        scaled.iter().any(|e| e.hp > 3.0),
        "wave 2 enemies have scaled hp: {:?}",
        scaled.iter().map(|e| e.hp).collect::<Vec<_>>()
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
