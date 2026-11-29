//! Sim tests through the real reducer path: in-process TestContext with the
//! TestClock advanced in 50 ms steps and the scheduled `tick` reducer called
//! directly (the in-process datastore has no scheduler). Deterministic: the
//! hidden chain is keyed by a fixed test seed injected through the declared
//! env (`HTD_SEED`) and advanced by the private `rng_secrets` row per tick.

use crate::programs;
use crate::reducers::{
    buy_tech, init, join, load_program, place_tower, post_feed, remove_tower, reset_world, start,
    tick, FEED_CAP, FEED_MAX_BYTES,
};
use crate::tables::{
    beams, catalog_bosses, catalog_economy, catalog_enemies, catalog_manifest, catalog_nodes,
    catalog_scorecard, catalog_squads, catalog_tech_tree, catalog_waves, catalog_weapons,
    decide_answers, decide_requests, enemies, feed, players, projectiles, rng_secrets, runs,
    session_secrets, system_auth, tick_schedule, towers, wave_plans, wave_spawns, wave_splits,
    wave_states, worlds,
    CatalogEconomy, CatalogEnemy, CatalogManifest, CatalogNode, CatalogScorecard, CatalogSquad,
    CatalogTech, CatalogWave, CatalogWeapon, DecideAnswer, DecideAnswerTag, DecideRequest, Enemy,
    FeedRow, Player, SessionPhase, SystemAuth, TickSchedule, Tower, WavePlan, WaveSplit, World,
};
use crate::world::{
    SimConfig, SimState, DefenseProfile, WavePlan as SimPlan, expand_key_u64, plan_for,
    run_elapsed, HEALTH_MAX,
};
use spacetimedb::test_utils::{TestAuth, TestContext};
use spacetimedb::{ScheduleAt, Table, TimeDuration, Timestamp};
use std::time::Duration;

/// The fixed key tests publish with: exactly 64 hex chars, the shape the
/// sim demands of `HTD_SEED` at publish. Production seeds come from the
/// host env; tests inject this one through `TestContext::set_env`.
const DEV_SEED_HEX: &str = "a5f1c2d3e4b5968778695a4b3c2d1e0fa5f1c2d3e4b5968778695a4b3c2d1e0f";

/// A second valid publish seed, only for proving a re-key changes the chain.
const ALT_DEV_SEED_HEX: &str = "0f0e0d0c0b0a090807060504030201000f0e0d0c0b0a09080706050403020100";

fn ctx() -> TestContext {
    let test = TestContext::new().expect("test context should initialize");
    test.set_env("HTD_SEED", DEV_SEED_HEX)
        .expect("HTD_SEED is declared by the sim's env struct");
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

// ---- the session preamble (027 P1) ----

/// The test's join code, minted through the oracle procedure exactly as the
/// appliance does at boot (027 R3).
const TEST_CODE: &str = "party-joust-7";
/// The code every player reducer carries in the tests (027 D3).
const PLAYER_CODE: &str = TEST_CODE;

/// Mint the join code through the real procedure (system token, R3). The
/// claim comes first — the appliance claims the token at boot, before any
/// service runs, and the code mint rides the same claim.
fn set_code(test: &TestContext) -> Result<String, String> {
    claim(test)?;
    let mut pctx = test.procedure_context(TestAuth::internal());
    crate::oracle::set_join_code(&mut pctx, SYSTEM_TOKEN.to_owned(), TEST_CODE.to_owned())
}

/// Join a named player through the real reducer; returns the minted id
/// (R33: the counter, never the chain).
fn join_named(test: &TestContext, name: &str) -> Result<u32, String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        join(ctx, TEST_CODE.to_owned(), name.to_owned())
    })?;
    let id = spacetimedb::Identity::ZERO;
    Ok(test
        .db
        .players()
        .identity()
        .filter(id)
        .find(|p| p.name == name)
        .expect("the joined row")
        .id)
}

fn join_tx(test: &TestContext, code: &str, name: &str) -> Result<(), String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        join(ctx, code.to_owned(), name.to_owned())
    })
}

fn start_tx(test: &TestContext) -> Result<(), String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| start(ctx))
}

/// Boot + code + one player: the pregame lobby (R9 — live rows, gated tick).
fn lobby(test: &TestContext) -> u32 {
    boot(test);
    set_code(test).expect("the code mints");
    join_named(test, "host").expect("the host joins")
}

/// The lobby, started: a running world with one player (id 1). Every
/// tick-stepping test runs through this.
fn session(test: &TestContext) -> u32 {
    let player = lobby(test);
    start_tx(test).expect("start accepts the non-empty lobby");
    player
}

/// The two-player lobby, started: ids 1 and 2 on the roster (027 D4) — the
/// cross-actor Feed tests run on it.
fn session_pair(test: &TestContext) -> (u32, u32) {
    let first = lobby(test);
    let second = join_named(test, "second").expect("the second joins in pregame");
    start_tx(test).expect("start accepts the pair");
    (first, second)
}

fn player_rows(test: &TestContext) -> Vec<Player> {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<Player> = test.db.players().identity().filter(id).collect();
    rows.sort_by_key(|p| p.id);
    rows
}

/// Place one tower at (200, 0) — the stand-in for the retired boot tower;
/// returns the minted id. The first placement costs 10, inside walletStart.
fn place_one(test: &TestContext) -> u32 {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 200.0, 0.0)
    })
    .expect("tower placed");
    tower_rows(test).iter().map(|m| m.id).max().expect("the placed tower")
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

/// The authored record behind an enemy id — the fixture bodies' `record`.
fn record(id: &str) -> &'static crate::content::Enemy {
    crate::content::Content::shared()
        .enemy(id)
        .unwrap_or_else(|| panic!("data/game: {id} has a record"))
}

/// Pin a purse directly — purchases and placements read the row (027 D6).
fn fund(test: &TestContext, amount: f64) {
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let mut p = ctx.db.players().id().find(1).unwrap();
        p.credits = amount;
        ctx.db.players().id().update(p);
        Ok(())
    })
    .unwrap();
}

/// Buy energy-ladder tiers so a heavy program fits the player's pool
/// (027 D6/R29: a purchase moves the player's own cap, never the
/// allocation). One tier lifts the boot cap 30 to 32.
fn raise_energy_cap(test: &TestContext, tiers: usize) {
    fund(test, 1_000_000.0);
    for _ in 0..tiers {
        test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
            buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned())
        })
        .expect("tier affordable and in chain");
    }
}

/// Replace the naive boot tower with the flagship: place a fresh tower at
/// the boot position and load GUARD there (019 P4.5 — the load is measured
/// with the candidate in place). 027: no boot tower exists — the flagship
/// is tower 1, placed fresh; the cap is the player's own, and the R22
/// folded base 30 carries GUARD's draw 29 with no purchase.
fn install_flagship(test: &TestContext) {
    fund(test, 1_000_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 200.0, 0.0)
    })
    .expect("fresh tower placed");
    assert_eq!(
        player_rows(test)[0].credits,
        1_000_000.0 - 10.0,
        "one placement, debited"
    );
    push(test, programs::GUARD).expect("guard fits the boot pool");
    step(test, 1);
    assert_eq!(tower_rows(test)[0].program_json, programs::GUARD, "flagship active");
}

fn tower_rows(test: &TestContext) -> Vec<Tower> {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<Tower> = test.db.towers().identity().filter(id).collect();
    rows.sort_by_key(|m| m.id);
    rows
}

fn push(test: &TestContext, program: &str) -> Result<(), String> {
    push_to(test, tower_rows(test)[0].id, program)
}

/// Load a program into a specific tower under the test label. A refusal is
/// a feed row and returns `Ok` (024 D2), so the call's outcome is read
/// from `last_row(test, "load_refused")`, not from the result.
fn push_to(test: &TestContext, tower_id: u32, program: &str) -> Result<(), String> {
    push_to_as(test, 1, tower_id, program)
}

/// Load as a specific actor (027 R12): a cross-player act re-owns.
fn push_to_as(test: &TestContext, player_id: u32, tower_id: u32, program: &str) -> Result<(), String> {
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        load_program(
            ctx,
            PLAYER_CODE.to_owned(),
            player_id,
            tower_id,
            program.to_owned(),
            "test.json".to_owned(),
        )
    })
}

/// Set one player's purse directly (027 D6).
fn fund_as(test: &TestContext, player_id: u32, amount: f64) {
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let mut p = ctx.db.players().id().find(player_id).unwrap();
        p.credits = amount;
        ctx.db.players().id().update(p);
        Ok(())
    })
    .unwrap();
}

/// The last feed row of `kind` (system rows fold per kind per tick).
fn last_row(test: &TestContext, kind: &str) -> Option<FeedRow> {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<FeedRow> = test
        .db
        .feed()
        .identity()
        .filter(id)
        .filter(|r| r.kind == kind)
        .collect();
    rows.sort_by_key(|r| r.id);
    rows.pop()
}

#[test]
fn init_issues_the_pregame_world() {
    let test = ctx();
    boot(&test);
    let w = world_row(&test);
    assert_eq!(w.wave, 1);
    assert_eq!(w.highest_wave, 1);
    assert_eq!(w.health, crate::world::HEALTH_MAX);
    assert_eq!(w.kills, 0);
    assert_eq!(w.wave_kills, 0);
    // The session (027 D4): pregame, no run, no roster, no tick.
    assert_eq!(w.phase, SessionPhase::Pregame);
    assert_eq!(w.run_ordinal, 0, "no run issues until start");
    assert_eq!(w.next_player_id, 1, "the player counter is fresh");
    assert_eq!(test.db.players().identity().filter(spacetimedb::Identity::ZERO).count(), 0);
    assert_eq!(test.db.runs().identity().filter(spacetimedb::Identity::ZERO).count(), 0);
    assert_eq!(tower_rows(&test).len(), 0, "no boot tower (D4)");
    assert_eq!(
        test.db.tick_schedule().identity().filter(spacetimedb::Identity::ZERO).count(),
        0,
        "no tick schedule armed in pregame (R31)"
    );
    assert_eq!(test.db.wave_plans().identity().filter(spacetimedb::Identity::ZERO).count(), 0);
    // The private join-code row mints empty — the host sets it (R3).
    let secret = test
        .db
        .session_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("the session row exists");
    assert_eq!(secret.code, "", "the code is unset until the host mints it");
    // The chain still keys at issue.
    assert_eq!(
        test.db.rng_secrets().identity().find(spacetimedb::Identity::ZERO).expect("chain row").seed.len(),
        32
    );
}

#[test]
fn load_program_refuses_invalid_and_keeps_the_old_running() {
    let test = ctx();
    session(&test);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 200.0, 0.0)
    })
    .expect("a tower placed");
    push(&test, "{oops").expect("a refusal is a row, not an error");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_MALFORMED"), "refusal: {}", refused.text);
    assert!(refused.text.contains("test.json"), "the row names the program: {}", refused.text);
    let row = &tower_rows(&test)[0];
    assert_eq!(row.program_json, "", "nothing was running to keep");
    assert!(row.pending_json.is_empty(), "nothing staged");

    // A valid program stages and applies at the next tick (hot swap).
    // SWEEPER re-staged over its own live copy: candidate 7 + live 7 fits
    // the boot pool (019 P4.5) — the flagship would need the ladder.
    push(&test, programs::SWEEPER).expect("valid program accepted");
    let row = &tower_rows(&test)[0];
    assert_eq!(row.pending_json, programs::SWEEPER, "staged, not yet active");
    step(&test, 1);
    let row = &tower_rows(&test)[0];
    assert_eq!(row.program_json, programs::SWEEPER, "applied");
    assert!(row.pending_json.is_empty(), "swap consumed");
    assert!(!row.current_node.is_empty(), "interpreter is running the new program");
}


#[test]
fn the_live_branch_keeps_the_last_fired_weapon_across_a_wait_frame() {
    // The weapon family is the last fire's descriptor; a non-fire frame
    // must not reset the live branch to the registry default. The wave
    // program is the smallest case with a non-bolt weapon.
    let test = ctx();
    session(&test);
    place_one(&test);
    push(
        &test,
        r#"{"version":1,"nodes":[{"id":"n1","type":"flow.start","x":40,"y":180},{"id":"n2","type":"flow.rotate","x":280,"y":160,"fields":{"deg":30}},{"id":"n3","type":"flow.fire","x":520,"y":160},{"id":"n4","type":"flow.wait","x":740,"y":160,"fields":{"t":10}},{"id":"w1","type":"weapon.wave","x":40,"y":1040}],"edges":[{"from":{"node":"n1","pin":"next"},"to":{"node":"n2","pin":"in"}},{"from":{"node":"n2","pin":"next"},"to":{"node":"n3","pin":"in"}},{"from":{"node":"n3","pin":"next"},"to":{"node":"n4","pin":"in"}},{"from":{"node":"w1","pin":"out"},"to":{"node":"n3","pin":"weapon"}}]}"#,
    )
    .expect("a wave program fits the boot pool");
    step(&test, 20);
    let row = &tower_rows(&test)[0];
    assert_eq!(row.frame_weapon, "wave", "the last fired weapon persists");
}

#[test]
fn movement_changes_tower_position_and_arms_the_latch() {
    let test = ctx();
    session(&test);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 200.0, 0.0)
    })
    .expect("a tower placed");
    // RELOCATE draws 15, inside the boot purse's cap 30 (027 D6: caps are
    // the player's own).
    push(&test, programs::RELOCATE).expect("relocate accepted");
    step(&test, 2);
    let row = &tower_rows(&test)[0];
    assert!(
        row.program_json.contains("flow.move"),
        "relocate is the active program"
    );
    step(&test, 300);
    let row = &tower_rows(&test)[0];
    assert!((row.x - (-300.0)).abs() < 1e-9, "tower walked west: x = {}", row.x);
    assert!(
        row.latch.contains("\"n2\""),
        "init latch fired once for this load: {}",
        row.latch
    );
}

#[test]
fn kill_income_and_placement_costs_rise() {
    let test = ctx();
    session(&test);
    install_flagship(&test);
    // Enemies take ~900 ticks to reach guard's gated range from the rim, so
    // the income ramps late in the first wave.
    step(&test, 1500);
    let players = player_rows(&test);
    assert!(
        players[0].credits > 1_000_000.0 - 10.0,
        "kills paid the purse: {}",
        players[0].credits
    );
}

#[test]
fn placement_costs_rise_and_the_cap_holds() {
    let test = ctx();
    lobby(&test);
    // No boot tower (027 D4): the first placement is tower 1 and costs
    // 10·2⁰ = 10, charged to the player's own purse (D6).
    fund(&test, 100.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0)
    })
    .expect("first placement");
    assert_eq!(player_rows(&test)[0].credits, 90.0, "cost 10");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, 400.0)
    })
    .expect("second placement");
    assert_eq!(player_rows(&test)[0].credits, 70.0, "cost 20 — the count is the player's own");
    // The own cap is 6 (the manifest base; R22 folded the raises in):
    // refill, take the last slots, refuse the seventh tower.
    fund(&test, 1_000_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -500.0, 0.0)
    })
    .expect("third placement");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -300.0, 300.0)
    })
    .expect("fourth placement");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, -400.0)
    })
    .expect("fifth placement");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -500.0, -400.0)
    })
    .expect("sixth placement fills the own cap");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            place_tower(ctx, PLAYER_CODE.to_owned(), 1, 300.0, 300.0)
        })
        .unwrap_err();
    assert!(err.contains("E_TOWER_CAP"), "{err}");
    assert_eq!(tower_rows(&test).len(), 6);
}

#[test]
fn buy_tech_purchases_and_debits_the_purse() {
    // 027 D6/R29: the purchase path — a ladder tier buys with its
    // predecessor held, enough credits, and the charge lands on the
    // actor's purse with the actor's own cap. Pregame is live rows
    // (027 R9): the purchase works before start.
    let test = ctx();
    lobby(&test);
    fund(&test, 1_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned()))
        .expect("the ladder's first tier is purchasable");
    let players = player_rows(&test);
    assert_eq!(players[0].credits, 960.0, "the first tier costs 40");
    assert_eq!(players[0].energy_tier, 1, "the chain advanced");
    assert_eq!(players[0].energy_cap, 32, "base 30 + the tier's raise 2");
    fund(&test, 79.0);
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_POOR"), "the second tier costs 80 — {err}");
    fund(&test, 80.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned()))
        .expect("tier two buys with tier one held (R29)");
    let players = player_rows(&test);
    assert_eq!(players[0].energy_tier, 2);
    assert_eq!(players[0].energy_cap, 34, "the cap moves with the chain");
    assert_eq!(players[0].tower_tier, 0, "the other ladder untouched");
    assert_eq!(players[0].tower_cap, crate::content::Content::shared().tower_cap_base);
}

#[test]
fn buy_tech_refuses_retired_ids_unknown_and_poor() {
    // 027 D8/R29: scaling only — the one-off raises and unlock-effect
    // nodes deleted from the tree, so their retired ids refuse like any
    // unknown id; a thin purse refuses.
    let test = ctx();
    lobby(&test);
    // A retired one-off raise id: gone from the tree.
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energy2".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_NO_TECH"), "{err}");
    // A retired unlock-effect id refuses the same way.
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "beam".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_NO_TECH"), "{err}");
    // Unknown id.
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "nope".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_NO_TECH"), "{err}");
    // Poor: the tower ladder's first tier costs 60.
    fund(&test, 5.0);
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_POOR"), "{err}");
}

#[test]
fn buy_tech_buys_ladder_tiers_until_the_bound() {
    // 029's chain and bound: a tier costs cost × growth^(tiers held); the
    // tower ladder stops at its bound — and the player's own tower cap
    // moves with the raises (D6).
    let test = ctx();
    lobby(&test);
    fund(&test, 10_000.0);
    for (expected_cost, expected_cap) in [(60.0, 7), (120.0, 8), (240.0, 9), (480.0, 10)] {
        let before = player_rows(&test)[0].credits;
        test.with_reducer_tx(TestAuth::internal(), |ctx| {
            buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned())
        })
        .expect("the bounded ladder takes another tier");
        let players = player_rows(&test);
        assert_eq!(players[0].credits, before - expected_cost, "tier cost doubles");
        assert_eq!(players[0].tower_cap, expected_cap, "base 6 + the bought tiers");
        assert_eq!(players[0].tower_tier, (expected_cap - 6) as u32, "the chain counts the tiers");
    }
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_MAXED"), "{err}");
    // The energy ladder is unbounded: no bound refuses it (the doubling
    // price is the wall, not a bound).
    test.with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned()))
        .expect("the energy ladder's first tier");
    assert_eq!(
        player_rows(&test)[0].credits,
        10_000.0 - 900.0 - 40.0,
        "the four tower tiers and one energy tier debited"
    );
}

#[test]
fn the_ladder_tiers_survive_a_death_and_a_reset_restores_the_bases() {
    // 027 D2/R10: tier purchases persist across wave clears and death
    // restarts; a reset restores the manifest bases.
    let test = ctx();
    session(&test);
    fund(&test, 1_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned()))
        .expect("the purchase");
    // A death restart: drain health and let a leak land.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.health = 0.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    step(&test, 1);
    assert_eq!(world_row(&test).restarts, 1, "the wave restarted");
    let players = player_rows(&test);
    assert_eq!(players[0].energy_tier, 1, "the tiers survive the death");
    assert_eq!(players[0].energy_cap, 32, "the cap survives the death");
    reset_world_tx(&test);
    let players = player_rows(&test);
    assert_eq!(players[0].energy_tier, 0, "the tiers reset to the bases");
    assert_eq!(
        players[0].energy_cap,
        crate::content::Content::shared().energy_cap_base,
        "the cap resets to the base"
    );
    assert_eq!(
        players[0].credits,
        crate::world::boot_resource(),
        "the purse resets to walletStart"
    );
}

#[test]
fn waves_advance_on_the_clear_and_highest_wave_persists() {
    // 019 P2.4: the wave ends when every planned spawn has fired and the
    // field clears — an empty field leaks everything (027 D4: no boot
    // tower), so the run climbs without a defense.
    let test = ctx();
    session(&test);
    step(&test, 1400);
    let w = world_row(&test);
    assert_eq!(w.wave, 2, "the first clear crossed the boundary");
    assert_eq!(w.highest_wave, 2);
    let id = spacetimedb::Identity::ZERO;
    // A fresh plan exists for the new wave (the boundary planned it).
    let plans: Vec<WavePlan> = test.db.wave_plans().identity().filter(id).collect();
    assert!(plans.iter().any(|p| p.wave == 2), "wave 2 planned at the boundary");
    // Wave-2 enemies stamp the wave they spawned in (M2).
    let field: Vec<_> = test.db.enemies().identity().filter(id).collect();
    assert!(
        field.iter().all(|e| e.spawn_wave >= 1),
        "spawn_wave round-trips the rows"
    );
    assert!(
        field.iter().any(|e| e.spawn_wave == 2),
        "wave-2 spawns carry wave 2: {:?}",
        field.iter().map(|e| (e.kind.as_str(), e.spawn_wave)).collect::<Vec<_>>()
    );
}

#[test]
fn depleted_health_replans_the_wave_with_progress_kept() {
    let test = ctx();
    session(&test);
    install_flagship(&test);
    step(&test, 2);
    let plan_before = test
        .db
        .wave_plans()
        .identity()
        .filter(spacetimedb::Identity::ZERO)
        .find(|p| p.wave == 1)
        .expect("wave 1 planned on the first tick");
    let before = world_row(&test);
    let purse_before = player_rows(&test)[0].credits;
    let towers_before = tower_rows(&test).len();

    // Force a leak: pin health low and park an enemy on the leak ring.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.health = 3.0;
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
            boss: None,
        });
        Ok(())
    })
    .unwrap();

    step(&test, 1);
    let after = world_row(&test);
    assert_eq!(before.restarts, 0, "no restarts before the leak");
    assert_eq!(after.restarts, 1, "the wave restart is visible on the world row");
    assert_eq!(after.health, crate::world::HEALTH_MAX, "restart refills health");
    assert_eq!(after.wave, before.wave, "the wave number restarts, it does not reset");
    assert_eq!(after.highest_wave, before.highest_wave);
    assert_eq!(player_rows(&test)[0].credits, purse_before, "purses kept");
    assert_eq!(tower_rows(&test).len(), towers_before, "towers kept");
    let id = spacetimedb::Identity::ZERO;
    assert_eq!(test.db.enemies().identity().filter(id).count(), 0, "field cleared");

    // D2: the wave re-plans with a fresh nonce, every slot ready again; the
    // dead attempt's fired spawns retire with it.
    let plan_after = test
        .db
        .wave_plans()
        .identity()
        .filter(id)
        .find(|p| p.wave == 1)
        .expect("the wave re-planned");
    assert_ne!(plan_after.nonce, plan_before.nonce, "a fresh nonce seeds the attempt");
    assert!(plan_after.fired < plan_before.fired, "the re-plan starts unfired");
    assert!(plan_after.started_at > plan_before.started_at, "the plan counts from the new boundary");
    assert!(!plan_after.spawns.is_empty(), "the re-plan bought within the budget");
    let fired_rows = test.db.wave_spawns().identity().filter(id).count();
    assert_eq!(
        fired_rows, plan_after.fired as usize,
        "the fired rows are the new attempt's: {} rows",
        fired_rows
    );
}

#[test]
fn projectiles_and_beams_round_trip_the_rows() {
    let test = ctx();
    session(&test);
    // The sweeper fires bolts unconditionally: after ~4 loops its
    // projectiles are rows.
    place_one(&test);
    push(&test, programs::SWEEPER).expect("the sweeper stages");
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
fn load_program_refuses_oversized_payloads_before_parsing() {
    let test = ctx();
    lobby(&test);
    place_one(&test);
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
    push(&test, &payload).expect("a refusal is a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_TOO_LARGE"), "byte cap refused first: {}", refused.text);
    let row = &tower_rows(&test)[0];
    assert_eq!(row.program_json, "", "nothing was running");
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
fn the_refusal_order_is_no_tower_malformed_too_large_compile_energy() {
    // 019 P4.5's order: E_NO_TOWER → E_MALFORMED → E_TOO_LARGE → the
    // compile codes → E_ENERGY → the stage. A program that fails compile
    // AND would break the pool reports the compile codes — energy is
    // measured only on a program that would run.
    let test = ctx();
    lobby(&test);
    place_one(&test);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        load_program(ctx, PLAYER_CODE.to_owned(), 1, 99, programs::SWEEPER.to_owned(), "test.json".to_owned())
    })
    .expect("E_NO_TOWER lands as a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_NO_TOWER"), "no such tower first: {}", refused.text);
    push(&test, "{oops").expect("a refusal is a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_MALFORMED"), "malformed second: {}", refused.text);
    push(&test, &"x".repeat(70_000)).expect("a refusal is a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_TOO_LARGE"), "byte cap third: {}", refused.text);
    push(&test, r#"{"version":1,"nodes":[],"edges":[]}"#).expect("a refusal is a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(
        refused.text.contains("E_START_COUNT") && !refused.text.contains("E_ENERGY"),
        "compile codes before energy: {}",
        refused.text
    );
    // Load outcomes never fold (024 R1): four refusals in one tick keep
    // four rows, in post order, each carrying its own code.
    let id = spacetimedb::Identity::ZERO;
    let mut refused_rows: Vec<FeedRow> = test
        .db
        .feed()
        .identity()
        .filter(id)
        .filter(|r| r.kind == "load_refused")
        .collect();
    refused_rows.sort_by_key(|r| r.id);
    assert_eq!(refused_rows.len(), 4, "one row per refused load");
    assert!(refused_rows[0].text.contains("E_NO_TOWER"), "no-tower first");
    assert!(refused_rows[1].text.contains("E_MALFORMED"), "malformed second");
    assert!(refused_rows[2].text.contains("E_TOO_LARGE"), "too-large third");
    assert!(refused_rows[3].text.contains("E_START_COUNT"), "compile codes fourth");
    assert!(
        !refused_rows[3].text.contains("E_ENERGY"),
        "compile codes before energy"
    );
}

#[test]
fn staged_loads_cannot_overcommit_the_pool() {
    // 015 D1: a staged load reserves its candidate draw until the swap
    // lands — the third pending load is measured against the live draw
    // and the earlier reservations and refuses E_ENERGY; the old programs
    // keep running and nothing stages. After the swap lands the
    // reservation releases and the same program fits.
    let test = ctx();
    session(&test);
    fund(&test, 1_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0)
    })
    .expect("a first tower placed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -600.0, 0.0)
    })
    .expect("a second tower placed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, 400.0)
    })
    .expect("a third tower placed");
    let towers = tower_rows(&test);
    assert_eq!(towers.len(), 3, "three placements");
    // The sweep lands live on tower one (7). Three grenade spinners at 9
    // each: the first stages (7+9=16 ≤ the own cap 30), the second too
    // (16+9=25 ≤ 30), the third is measured with both reservations in
    // place (25+9=34 > 30) and refuses — the pool is the player's own
    // (027 D6/R16).
    let spinner = grenade_spinner_program();
    let first = towers[0].id;
    let second = towers[1].id;
    let third = towers[2].id;
    push_to(&test, first, programs::SWEEPER).expect("the sweep stages");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, programs::SWEEPER, "the sweep is live");
    push_to(&test, first, &spinner).expect("the first staged load fits");
    assert_eq!(&tower_rows(&test)[0].pending_json, &spinner, "reserved");
    push_to(&test, second, &spinner).expect("the second staged load fits");
    assert_eq!(&tower_rows(&test)[1].pending_json, &spinner, "reserved");
    push_to(&test, third, &spinner).expect("the refusal lands as a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_ENERGY"), "the third staged load overcommits: {}", refused.text);
    assert!(&tower_rows(&test)[2].pending_json.is_empty(), "nothing staged on the refusal");
    // The old programs still run; after the swap lands the reservation
    // releases and the freed draw covers the same program on tower three.
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, spinner, "first swap applied");
    assert!(tower_rows(&test)[0].pending_json.is_empty(), "reservation released");
    push_to(&test, third, &spinner).expect("the freed headroom covers the same program now");
    assert_eq!(&tower_rows(&test)[2].pending_json, &spinner, "staged on the freed pool");
}

#[test]
fn removing_a_tower_frees_its_draw() {
    // 015 D1: removal frees the draw. With a live sweep on tower one, a
    // second staged spinner refuses; removing tower one frees its live 7
    // and the same load fits.
    let test = ctx();
    session(&test);
    fund(&test, 300.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0)
    })
    .expect("first tower placed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, 400.0)
    })
    .expect("second tower placed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -600.0, 0.0)
    })
    .expect("third tower placed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, -400.0)
    })
    .expect("fourth tower placed");
    let spinner = grenade_spinner_program();
    push_to(&test, 1, programs::SWEEPER).expect("the sweep stages");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, programs::SWEEPER, "the sweep is live");
    push_to(&test, 2, &spinner).expect("first staged load reserves (7 live + 9 = 16 ≤ 30)");
    push_to(&test, 3, &spinner).expect("second staged load reserves (16 + 9 = 25 ≤ 30)");
    push_to(&test, 4, &spinner).expect("the refusal lands as a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_ENERGY"), "overcommitted with the sweep live: {}", refused.text);
    // Tower one goes; its live 7 frees.
    test.with_reducer_tx(TestAuth::internal(), |ctx| remove_tower(ctx, PLAYER_CODE.to_owned(), 1, 1))
        .expect("tower one removed");
    push_to(&test, 4, &spinner).expect("the freed draw covers the same load");
    assert_eq!(
        tower_rows(&test)[1].pending_json, spinner,
        "staged on the freed pool"
    );
}

/// The 4-node grenade spinner the staged-load tests share.
fn grenade_spinner_program() -> String {
    r#"{"version":1,"nodes":[
        {"id":"n1","type":"flow.start","x":0,"y":0},
        {"id":"n2","type":"flow.rotate","x":0,"y":0,"fields":{"deg":15}},
        {"id":"n3","type":"flow.fire","x":0,"y":0},
        {"id":"w1","type":"weapon.grenade","x":0,"y":0}
    ],"edges":[
        {"from":{"node":"n1","pin":"next"},"to":{"node":"n2","pin":"in"}},
        {"from":{"node":"n2","pin":"next"},"to":{"node":"n3","pin":"in"}},
        {"from":{"node":"w1","pin":"out"},"to":{"node":"n3","pin":"weapon"}}
    ]}"#
    .to_owned()
}

#[test]
fn reset_world_restores_boot_state_and_is_idempotent() {
    let test = ctx();
    session(&test);
    // Wreck the world: pressure on, mid-program tower, live projectiles,
    // an enemy parked on the leak ring.
    fund(&test, 1_000.0);
    place_one(&test);
    push(&test, programs::RELOCATE).expect("relocate staged");
    step(&test, 60);
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.health = 3.0;
        w.wave = 9;
        w.highest_wave = 9;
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
            boss: None,
        });
        Ok(())
    })
    .unwrap();

    reset_world_tx(&test);

    let w = world_row(&test);
    assert_eq!(w.wave, 1);
    assert_eq!(w.highest_wave, 1);
    assert_eq!(w.health, HEALTH_MAX);
    assert_eq!(w.tick_no, 0);
    assert_eq!(w.restarts, 0);
    assert_eq!(w.pause_skips, 0);
    assert_eq!(w.phase, SessionPhase::Running, "a reset stays running (R10)");
    let id = spacetimedb::Identity::ZERO;
    assert_eq!(test.db.enemies().identity().filter(id).count(), 0, "field cleared");
    assert_eq!(test.db.projectiles().identity().filter(id).count(), 0, "shots cleared");
    assert_eq!(test.db.beams().identity().filter(id).count(), 0, "tracers cleared");
    assert_eq!(test.db.wave_plans().identity().filter(id).count(), 0, "plan history cleared");
    assert_eq!(test.db.wave_spawns().identity().filter(id).count(), 0, "fired rows cleared");
    assert_eq!(tower_rows(&test).len(), 0, "no boot tower — the field stays empty (D4/R10)");
    // The roster survives: the purse and tiers reset to the bases (R10),
    // the identity stays.
    let players = player_rows(&test);
    assert_eq!(players.len(), 1);
    assert_eq!(players[0].id, 1);
    assert_eq!(players[0].name, "host");
    assert_eq!(players[0].credits, crate::world::boot_resource(), "the purse resets");
    assert_eq!(players[0].energy_tier, 0, "the tiers reset");
    assert_eq!(
        test.db.tick_schedule().identity().filter(id).count(),
        1,
        "exactly one schedule re-arms (R31)"
    );

    // A new run: the first tick plans wave 1 fresh from the kept chain.
    step(&test, 1);
    let plans: Vec<WavePlan> = test.db.wave_plans().identity().filter(id).collect();
    assert_eq!(plans.len(), 1, "wave 1 planned");
    assert_eq!(plans[0].wave, 1);
    assert_eq!(plans[0].fired, 0, "nothing fired yet");

    // Idempotent: resetting a reset world changes nothing observable.
    reset_world_tx(&test);
    let w2 = world_row(&test);
    assert_eq!(w2.wave, 1);
    assert_eq!(w2.restarts, 0);
    assert_eq!(tower_rows(&test).len(), 0);
    assert_eq!(test.db.enemies().identity().filter(id).count(), 0);
    assert_eq!(
        test.db.tick_schedule().identity().filter(id).count(),
        1,
        "still exactly one schedule"
    );
}

#[test]
fn reset_world_keeps_tower_ids_monotonic() {
    // The determinism note: entity-id counters carry across a reset — no
    // id reuse, ever (027: no boot tower re-issues tower 1).
    let test = ctx();
    session(&test);
    fund(&test, 1_000_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0)
    })
    .expect("first placement");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, 400.0)
    })
    .expect("second placement");
    assert_eq!(tower_rows(&test).iter().map(|m| m.id).max(), Some(2));

    reset_world_tx(&test);

    assert_eq!(tower_rows(&test).len(), 0, "the field wipes");
    // A placement after the reset continues from 3, without a collision.
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -500.0, 0.0)
    })
    .expect("placement after the reset");
    assert_eq!(tower_rows(&test).iter().map(|m| m.id).max(), Some(3));
    // Idempotent: the second reset keeps the counter forward.
    reset_world_tx(&test);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -500.0, -400.0)
    })
    .expect("placement after the second reset");
    assert_eq!(tower_rows(&test).iter().map(|m| m.id).max(), Some(4));
}

fn reset_world_tx(test: &TestContext) {
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        reset_world(ctx, PLAYER_CODE.to_owned(), 1)
    })
    .expect("reset_world should run");
}

#[test]
fn tick_records_last_tick_at_and_the_gap_guard_recovers_from_a_pause() {
    let test = ctx();
    session(&test);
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
    assert!(ws.budget > 0, "the wave row carries the live marks");
    let plan = |test: &TestContext| -> WavePlan {
        test.db
            .wave_plans()
            .identity()
            .filter(id)
            .next()
            .expect("wave 1 planned")
    };
    let (nonce, started_at, spawns, fired) = {
        let p = plan(&test);
        (p.nonce, p.started_at, p.spawns.clone(), p.fired)
    };
    assert_eq!(fired, 1, "tick 2 fired the tick-0 spawn");

    // A sprite pause resumed: 10 s of wall gap between ticks. The gap guard
    // steps the sim once and does NOT reset any wave window (019 D1: the
    // plan's ticks are wave-relative; a pause advances it one tick).
    test.clock.advance(TimeDuration::from_micros(10_000_000));
    step(&test, 1);
    let w = world_row(&test);
    assert_eq!(w.pause_skips, 1, "the gap guard counted the skip");
    assert_eq!(w.tick_no, 3, "the resumed tick simulated exactly one tick, not the gap");
    let p = plan(&test);
    assert_eq!(p.nonce, nonce, "the pause never re-plans");
    assert_eq!(p.started_at, started_at, "the pause never moves the boundary");
    assert_eq!(p.spawns, spawns, "the plan is untouched by the pause");
    assert_eq!(p.fired, fired, "no spawn was due: the plan did not jump the gap");

    // Cadence resumes normally afterwards.
    step(&test, 1);
    assert_eq!(world_row(&test).pause_skips, 1, "no new skip at normal cadence");
}

#[test]
fn live_window_holds_with_guard_at_seed_2026() {
    // The loop-proof contrast, pinned against tuning drift: the LIVE wave
    // model (plan-driven squads from data, health on) with guard never
    // leaks and never loses an health point while the run climbs by
    // clears (019 D1/D2).
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(2026), programs::GUARD);
    for _ in 0..7200 {
        state.step();
    }
    assert!(state.wave >= 4, "the run climbed past wave 3 by clears: {}", state.wave);
    assert_eq!(state.stats.leaks, 0, "no leaks in the live window");
    assert_eq!(state.health, HEALTH_MAX, "the Core never took damage");
    assert!(state.restarts == 0, "no deaths in the live window");
}

#[test]
fn kill_measurement_fields_track_the_kill_path() {
    // M1: the world row carries the measurement surface — lifetime kills
    // and per-wave kills (reset when the wave number changes).
    let test = ctx();
    session(&test);
    install_flagship(&test);
    step(&test, 2000);
    let w = world_row(&test);
    assert!(w.kills > 0, "lifetime kills counted: {}", w.kills);
    assert!(
        (w.wave_kills as u64) <= w.kills,
        "per-wave kills ride under the lifetime counter: lifetime {} vs wave {}",
        w.kills,
        w.wave_kills
    );
    if w.wave > 1 {
        // The boundary reset the wave-scoped counter; the waves before it
        // own the rest of the lifetime total.
        assert!(
            w.kills - w.wave_kills as u64 > 0,
            "wave {} opened with its own kill count: lifetime {} vs wave {}",
            w.wave,
            w.kills,
            w.wave_kills
        );
    }
}

#[test]
fn shipped_boot_module_kills() {
    // R41's regression pin: the shipped Module (`play/modules/boot.json`)
    // is the proven all-situation guard flagship, and the workspace's
    // opening tool earns kills at waves 1-2 — kills are the only income,
    // and a non-killing boot forecloses the ladders (the proof's 137 s
    // tape: 17 leaks, 0 kills). The file is read from disk, parsed in the
    // wire language, loaded through the real reducer path, and driven
    // through waves 1-2: kills recorded, purse grown.
    let shipped = std::fs::read_to_string(format!(
        "{}/../play/modules/boot.json",
        env!("CARGO_MANIFEST_DIR")
    ))
    .expect("play/modules/boot.json ships (run from the clone)");
    let shipped = shipped.trim_end();
    let program: crate::language::types::ProgramJson =
        serde_json::from_str(shipped).expect("the shipped Module parses in the wire language");
    assert_eq!(program.version, 1, "the shipped Module carries the language version");
    // The pin is the PROGRAM, not its bytes: the repo's formatter rewrites the
    // shipped JSON, and a byte comparison broke on formatting alone. R41's
    // intent stands — the shipped boot Module IS the guard flagship.
    let guard: crate::language::types::ProgramJson = serde_json::from_str(programs::GUARD)
        .expect("the guard flagship parses in the wire language");
    assert_eq!(
        program, guard,
        "the shipped Module is the pinned guard flagship"
    );

    let test = ctx();
    session(&test);
    let purse = player_rows(&test)[0].credits;
    let tower = place_one(&test);
    push_to(&test, tower, shipped).expect("the shipped Module loads into the boot pool");
    step(&test, 1);
    assert_eq!(
        tower_rows(&test)[0].program_json,
        shipped,
        "the shipped Module is the tower's live program"
    );
    // Waves 1-2 at the 50 ms tick: the flagship clears both on kills.
    step(&test, 5000);
    let w = world_row(&test);
    assert!(w.wave >= 2, "the run played through waves 1-2: wave {}", w.wave);
    assert!(w.kills >= 1, "the shipped Module killed at waves 1-2: {}", w.kills);
    let tower_row = tower_rows(&test)[0].clone();
    assert!(
        tower_row.kills >= 1,
        "the tower owns the kill (R27): {}",
        tower_row.kills
    );
    assert!(
        player_rows(&test)[0].credits > purse,
        "income accrued past the placement debit: {} -> {}",
        purse,
        player_rows(&test)[0].credits
    );
}

#[test]
fn shield_front_arc_blocks_beams_and_the_back_takes_damage() {
    // 019 P2.1: the shield's authored front arc (shieldArcDeg, 120) is the
    // beam rule. A shield approached inside its arc — the beam coming from
    // the Core side it faces — shrugs every beam off: tracers draw, no
    // damage lands, no hit is credited. A beam from behind the shield's
    // facing lands like on any body.
    use crate::world::SimConfig;
    // The pure fixture: no waves, no plan — only the two injected shields.
    let mut state = SimState::new(
        SimConfig { waves_enabled: false, health_enabled: false },
        expand_key_u64(5),
        programs::GUARD,
    );
    // Front: parked east of the tower, facing the Core (and the tower).
    let mut front = crate::world::Enemy {
        id: 9_999,
        record: record("shield"),
        x: 400.0,
        y: 0.0,
        hp: 16.0,
        r: 16.0,
        speed: 0.0,
        spawn_wave: 8,
        elite: false,
        boss: None,
        last_hit_by: 0,
    };
    // Back: parked between the tower and the Core — the tower sits in
    // the shield's rear arc.
    let back = crate::world::Enemy {
        id: 9_998,
        record: record("shield"),
        x: 100.0,
        y: 0.0,
        hp: 16.0,
        r: 16.0,
        speed: 0.0,
        spawn_wave: 8,
        elite: false,
        boss: None,
        last_hit_by: 0,
    };
    state.enemies.push(front);
    state.enemies.push(back);
    for _ in 0..120 {
        state.step();
    }
    front.hp = state.enemies.iter().find(|e| e.id == 9_999).map(|e| e.hp).unwrap_or(0.0);
    assert!((front.hp - 16.0).abs() < 1e-9, "front-arc beams dealt nothing: hp = {}", front.hp);
    assert!(state.stats.shots > 0, "guard fired at them");
    let back_alive = state.enemies.iter().find(|e| e.id == 9_998);
    assert!(
        back_alive.is_none() || back_alive.expect("present").hp < 16.0,
        "the rear-arc shield took beam damage"
    );
    assert!(state.stats.hits > 0, "rear-arc beams credited hits");
    assert_eq!(state.stats.kills, 1, "the rear shield died to the beam wall");
}

#[test]
fn kill_pays_every_player_at_rate() {
    // 027 D6/R28: a kill pays the record bounty (points / 2, no wave
    // multiplier) scaled by the STORED rate into EVERY player's purse —
    // two purses at rate 0.75 each take 0.75 of a chaser's bounty, at
    // wave 1 and wave 9 alike.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(11), programs::SWEEPER);
    state.rate = 0.75;
    state.players = vec![
        crate::world::SimPlayer { id: 1, credits: 0.0, wave_paid: 0.0, tower_cap: 4 },
        crate::world::SimPlayer { id: 2, credits: 0.0, wave_paid: 0.0, tower_cap: 4 },
    ];
    let pay_for = |state: &mut SimState, enemy: &'static crate::content::Enemy| -> f64 {
        state.enemies.push(crate::world::Enemy {
            id: state.next_id,
            record: enemy,
            x: 400.0,
            y: 0.0,
            hp: 1.0,
            r: 16.0,
            speed: 0.0,
            spawn_wave: state.wave,
            elite: false,
            boss: None,
            last_hit_by: 0,
        });
        state.next_id += 1;
        let last = state.enemies.len() - 1;
        let before: Vec<f64> = state.players.iter().map(|p| p.credits).collect();
        state.damage(last, 10.0, crate::content::WeaponFamily::Beam, 1);
        let deltas: Vec<f64> = state
            .players
            .iter()
            .zip(&before)
            .map(|(p, b)| p.credits - b)
            .collect();
        assert_eq!(deltas[0], deltas[1], "every purse is paid the same");
        deltas[0]
    };
    state.wave = 1;
    assert_eq!(pay_for(&mut state, record("chaser")), 0.75, "bounty 1.0 × rate 0.75");
    state.wave = 9;
    assert_eq!(pay_for(&mut state, record("chaser")), 0.75, "no wave multiplier");
    assert_eq!(pay_for(&mut state, record("swarm")), 0.375, "swarm is points / 2, scaled");
    assert_eq!(pay_for(&mut state, record("tank")), 2.25);
    assert_eq!(pay_for(&mut state, record("shield")), 3.0);
    let paid: Vec<f64> = state.players.iter().map(|p| p.wave_paid).collect();
    assert_eq!(paid, vec![7.125, 7.125], "each purse's own counter tracks its pay");
}

#[test]
fn per_player_ceiling_scales() {
    // 027 D6/R28: the per-wave ceiling is (budget/2) × rate on EACH
    // player's own paid counter — the budget stays a function of wave
    // only; the scale is the stored rate. Wave 3's budget is 24, so the
    // pool is 12; at rate 0.5 each purse tops at 6.0 and pays nothing
    // past it.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(12), programs::SWEEPER);
    state.rate = 0.5;
    state.players = vec![
        crate::world::SimPlayer { id: 1, credits: 0.0, wave_paid: 0.0, tower_cap: 4 },
        crate::world::SimPlayer { id: 2, credits: 50.0, wave_paid: 0.0, tower_cap: 4 },
    ];
    state.wave = 3;
    let pay_for = |state: &mut SimState, enemy: &'static crate::content::Enemy| -> f64 {
        state.enemies.push(crate::world::Enemy {
            id: state.next_id,
            record: enemy,
            x: 400.0,
            y: 0.0,
            hp: 1.0,
            r: 16.0,
            speed: 0.0,
            spawn_wave: state.wave,
            elite: false,
            boss: None,
            last_hit_by: 0,
        });
        state.next_id += 1;
        let last = state.enemies.len() - 1;
        state.damage(last, 10.0, crate::content::WeaponFamily::Beam, 1);
        state.players[0].credits
    };
    // A tank pays 1.5 per kill (bounty 3.0 × 0.5): four fill the ceiling.
    assert_eq!(pay_for(&mut state, record("tank")), 1.5);
    assert_eq!(pay_for(&mut state, record("tank")), 3.0);
    assert_eq!(pay_for(&mut state, record("tank")), 4.5);
    assert_eq!(pay_for(&mut state, record("tank")), 6.0, "the scaled ceiling lands exactly");
    assert_eq!(pay_for(&mut state, record("tank")), 6.0, "nothing past the ceiling");
    assert_eq!(pay_for(&mut state, record("shield")), 6.0);
    let paid: Vec<f64> = state.players.iter().map(|p| p.wave_paid).collect();
    assert_eq!(paid, vec![6.0, 6.0], "each purse's counter caps independently");
    let credits: Vec<f64> = state.players.iter().map(|p| p.credits).collect();
    assert_eq!(credits, vec![6.0, 56.0], "the second purse started flush — the cap is per purse");
}

#[test]
fn paid_counter_resets_on_death_and_clear() {
    // 027 R16: the per-wave paid counters turn when the wave restarts on
    // death AND at the clear — the ceilings refill; the credits stay.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(12), programs::SWEEPER);
    state.wave = 3; // budget 24 → the pool is 12 per purse
    let pay_for = |state: &mut SimState| -> f64 {
        state.enemies.push(crate::world::Enemy {
            id: state.next_id,
            record: record("tank"),
            x: 400.0,
            y: 0.0,
            hp: 1.0,
            r: 16.0,
            speed: 0.0,
            spawn_wave: state.wave,
            elite: false,
            boss: None,
            last_hit_by: 0,
        });
        state.next_id += 1;
        let last = state.enemies.len() - 1;
        state.damage(last, 10.0, crate::content::WeaponFamily::Beam, 1);
        state.players[0].wave_paid
    };
    assert_eq!(pay_for(&mut state), 3.0);
    assert_eq!(pay_for(&mut state), 6.0);
    assert_eq!(pay_for(&mut state), 9.0);
    assert_eq!(pay_for(&mut state), 12.0, "the pool is spent");
    assert_eq!(pay_for(&mut state), 12.0, "nothing past the pool");

    // A death restarts the wave; the paid counters TURN (R16 — the old
    // remainder rule is dead), the credits stay.
    let credits_before = state.players[0].credits;
    state.health = 0.0;
    state.step();
    assert_eq!(state.restarts, 1, "the wave restarted");
    assert_eq!(state.wave, 3, "the same wave re-plans");
    assert_eq!(state.players[0].wave_paid, 0.0, "the counter turned on the death");
    assert_eq!(state.players[0].credits, credits_before, "credits never roll back");
    assert_eq!(pay_for(&mut state), 3.0, "the refilled ceiling pays again");

    // The clear turns the counters too: park the sweeper where the wave
    // clears on its own, then ride the boundary.
    let wave = state.wave;
    let mut cleared = false;
    for _ in 0..4000 {
        if state.enemies.len() < 3 && state.players[0].wave_paid < 6.0 {
            state.enemies.push(crate::world::Enemy {
                id: state.next_id,
                record: record("tank"),
                x: 500.0,
                y: 0.0,
                hp: 1.0,
                r: 16.0,
                speed: 0.0,
                spawn_wave: state.wave,
                elite: false,
                boss: None,
                last_hit_by: 0,
            });
            state.next_id += 1;
            let last = state.enemies.len() - 1;
            state.damage(last, 10.0, crate::content::WeaponFamily::Beam, 1);
        }
        state.step();
        if state.wave != wave {
            assert_eq!(
                state.players[0].wave_paid, 0.0,
                "the clear turned the counter"
            );
            cleared = true;
            break;
        }
    }
    assert!(cleared, "the run cleared a wave");
}

#[test]
fn wave_1_bites_the_naive_boot_program() {
    // M6/M7: the boot sweeper's bolts cannot stop a planned squad — wave 1
    // leaks through visibly while the trickle earns almost nothing, and the
    // Core survives the bite.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(2026), programs::SWEEPER);
    for _ in 0..1400 {
        state.step();
    }
    assert!(state.wave >= 1, "the run is live");
    assert!(
        state.health < HEALTH_MAX,
        "wave 1 got through: health {}",
        state.health
    );
    assert!(state.health > 0.0, "the boot defense survives the bite");
    assert!(
        state.stats.kills <= 12,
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
        .map(|e| (e.id, e.record.id.to_owned(), e.y.atan2(e.x)))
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
    session(&test);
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
            .expect("HTD_SEED is declared by the sim's env struct");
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
fn the_plan_row_lands_before_the_waves_first_spawn() {
    // 019 D1/P2.3: the boundary plans the wave before its first spawn —
    // after the first tick the private row exists unfired, and the members
    // then spawn with the records' stats.
    let test = ctx_at(1_700_000_000_000_000);
    session(&test);
    step(&test, 1);
    let id = spacetimedb::Identity::ZERO;
    let plan = test
        .db
        .wave_plans()
        .identity()
        .filter(id)
        .next()
        .expect("the row lands at the boundary tick");
    assert_eq!(plan.wave, 1);
    assert_eq!(plan.started_at, 1, "the plan counts from the boundary tick");
    assert_eq!(plan.fired, 0, "nothing has fired yet");
    assert!(!plan.spawns.is_empty(), "the plan bought within the budget");
    assert!(plan.nonce != 0, "the nonce seeds the attempt");
    assert!(
        test.db.enemies().identity().filter(id).count() == 0,
        "no wave-1 enemy exists yet"
    );

    // The first spawn's members price exactly from the records: data, not
    // a wave curve. The squad's delayed members walk in over their delays
    // (the last lands ~40 ticks after the fire).
    step(&test, 45);
    let plan = test.db.wave_plans().identity().filter(id).next().unwrap();
    assert_eq!(
        plan.fired,
        plan.spawns.len() as u32,
        "the wave's spawn window fully fired on its plan ticks"
    );
    let spawned: Vec<Enemy> = test.db.enemies().identity().filter(id).collect();
    assert!(!spawned.is_empty(), "the squad's members walked in");
    let content = crate::content::Content::shared();
    let squad = content
        .squads
        .iter()
        .find(|s| s.id == plan.spawns[0].squad)
        .expect("the plan's squad resolves");
    for member in &squad.members {
        let record = content.enemy(&member.enemy).unwrap();
        assert!(
            spawned.iter().any(|e| e.hp == record.hp && e.speed == record.speed),
            "{} spawned with its record stats (hp {}, speed {})",
            record.id,
            record.hp,
            record.speed
        );
    }
}

// ---- the boundary planner (019 P2.3) ----

/// The plan constraints of 019 D1, asserted over one plan: the budget cap,
/// the per-slot X-gaps with the ⌊s·X/S⌋ first-readies, one spawn per tick
/// except the single pair, and every slot in play.
fn assert_plan_constraints(wave: u32, profiles: &[DefenseProfile], nonce: u64) -> SimPlan {
    let content = crate::content::Content::shared();
    let (budget, slots) = content.wave_params(wave);
    let x = content.cooldown_ticks();
    let candidates: Vec<usize> = (0..content.squads.len()).collect();
    let plan = plan_for(wave, &candidates, profiles, nonce);
    assert!(!plan.spawns.is_empty(), "w{wave}: the plan buys within the budget");

    // The budget cap: the multiset's cost never exceeds P; leftover lost.
    let cost: u32 = plan
        .spawns
        .iter()
        .map(|s| content.squads[s.squad].cost)
        .sum();
    assert!(cost <= budget, "w{wave}: plan cost {cost} over budget {budget}");

    // Slots: every spawn books a slot in range; a used slot obeys its
    // clock — the first fire no earlier than its ⌊s·X/S⌋ first-ready (every
    // slot is ready at the boundary; the stagger is the slot's clock), and
    // every refire at least X after the slot's previous fire.
    let mut per_slot: Vec<Vec<u32>> = vec![Vec::new(); slots as usize];
    for spawn in &plan.spawns {
        assert!(spawn.bearing >= 0.0, "w{wave}: bearing drawn from the chain");
        per_slot[spawn.slot as usize].push(spawn.tick);
    }
    for (s, ticks) in per_slot.iter().enumerate() {
        if ticks.is_empty() {
            continue; // the score-driven multiset may leave a slot unspent
        }
        let mut ticks = ticks.clone();
        ticks.sort();
        let first_ready = (s as u64 * x as u64 / slots as u64) as u32;
        assert!(
            ticks[0] >= first_ready,
            "w{wave}: slot {s} fired at {} before its first-ready {first_ready}",
            ticks[0]
        );
        for pair in ticks.windows(2) {
            assert!(
                pair[1] - pair[0] >= x,
                "w{wave}: slot {s} refired {} ticks after {} (cooldown {x})",
                pair[1],
                pair[0]
            );
        }
    }

    // The lane: at most one spawn per tick, except the one sanctioned pair.
    let mut per_tick: std::collections::HashMap<u32, u32> = std::collections::HashMap::new();
    for spawn in &plan.spawns {
        *per_tick.entry(spawn.tick).or_insert(0) += 1;
    }
    let pairs = per_tick.values().filter(|n| **n >= 2).count();
    assert!(
        per_tick.values().all(|n| *n <= 2),
        "w{wave}: no tick fires more than two spawns"
    );
    assert!(pairs <= 1, "w{wave}: at most one pair per plan, got {pairs}");
    plan
}

#[test]
fn a_plan_exists_for_every_wave_including_the_empty_profile() {
    for wave in 1..=30u32 {
        assert_plan_constraints(wave, &[DefenseProfile::default()], 0xABCD);
    }
}

#[test]
fn the_boundary_constraints_hold_for_a_live_profile() {
    // A beam-heavy single-tower defense: the boot program's shape.
    let profile = DefenseProfile {
        tower_count: 1,
        families: vec![crate::content::WeaponFamily::Beam],
        peak_energy: 12.0,
        tower_cap: 4,
        leaks: 3,
        kills: 9,
        health: 88.0,
        node_types: vec!["flow.fire".into(), "flow.start".into()],
    };
    for wave in [1u32, 4, 7, 10, 14, 25] {
        assert_plan_constraints(wave, &[profile.clone()], 7);
    }
}

#[test]
fn a_constructed_profile_scores_exactly_one_pair() {
    // 019 D1: the pair is emergent — the planner folds two consecutive
    // top-band spawns onto one tick, at most once per wave. The beam-heavy
    // profile selects several squads; exactly one pair forms.
    let profile = DefenseProfile {
        tower_count: 1,
        families: vec![crate::content::WeaponFamily::Beam],
        peak_energy: 12.0,
        tower_cap: 4,
        leaks: 0,
        kills: 0,
        health: 100.0,
        node_types: vec!["flow.fire".into(), "flow.start".into()],
    };
    let content = crate::content::Content::shared();
    let (_, slots) = content.wave_params(10);
    let plan = plan_for(10, &(0..crate::content::Content::shared().squads.len()).collect::<Vec<_>>(), &[profile], 2026);
    assert!(
        plan.spawns.len() >= slots as usize,
        "the wave bought several squads: {}", plan.spawns.len()
    );
    let mut per_tick: std::collections::HashMap<u32, u32> = std::collections::HashMap::new();
    for spawn in &plan.spawns {
        *per_tick.entry(spawn.tick).or_insert(0) += 1;
    }
    let pairs: Vec<&u32> = per_tick.values().filter(|n| **n >= 2).collect();
    assert_eq!(pairs.len(), 1, "exactly one pair: {:?}", per_tick);
    assert_eq!(*pairs[0], 2, "the pair is exactly two spawns");
}

// ---- P3.4: the C2 corrections (019 R25-R29, D2) ----

#[test]
fn a_delayed_squad_does_not_clear_until_its_members_walk_in() {
    // 019 R25: a fired spawn is not a delivered squad. One delayed spawn;
    // the delay-0 member dies the moment it walks in — the field empties
    // while the delayed members are still pending, and the wave must not
    // advance until they arrive, walk, and leak.
    let content = crate::content::Content::shared();
    let squad_idx = content
        .squads
        .iter()
        .position(|s| s.id == "tank-column")
        .expect("the tank-column squad");
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(9), programs::SWEEPER);
    state.plan = Some(SimPlan {
        wave: 1,
        started_at: 0,
        nonce: 1,
        boss: false,
        carriers: vec![],
        spawns: vec![crate::world::PlannedSpawn {
            tick: 0,
            slot: 0,
            squad: squad_idx,
            bearing: 2.1,
        }],
        fired: 0,
    });
    let last = state.plan.as_ref().expect("planned").last_arrival();
    assert_eq!(last, 61, "fire tick 1 + the squad's 3.0 s member delay");
    let mut killed_zero = false;
    let mut cleared_at = None;
    for tick in 1..=3000usize {
        state.step();
        if tick == 1 {
            assert_eq!(state.enemies.len(), 1, "the delay-0 member walked in on the fire tick");
            state.damage(0, 1000.0, crate::content::WeaponFamily::Beam, 1);
            assert!(state.enemies.is_empty(), "the field is empty with members pending");
            killed_zero = true;
        }
        if state.wave > 1 {
            cleared_at = Some(tick);
            break;
        }
        assert_eq!(
            state.wave, 1,
            "no advance while members are pending (tick {tick})"
        );
    }
    assert!(killed_zero, "the delay-0 member was killed");
    let cleared_at = cleared_at.expect("the wave cleared once the members walked in");
    assert!(
        cleared_at > last as usize,
        "the clear waited for the last arrival ({last}): cleared at {cleared_at}"
    );
}

#[test]
fn a_missing_plan_row_holds_on_a_live_field() {
    // 019 R26: a missing private plan row with a live field holds — no
    // fresh plan onto a live field. It re-plans at the field's clear.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(10), programs::SWEEPER);
    // The partial-wipe shape: a live field, no plan row.
    state.enemies.push(crate::world::Enemy {
        id: state.next_id,
        record: record("tank"),
        x: 400.0,
        y: 0.0,
        hp: 10_000.0,
        r: 16.0,
        speed: 0.0,
        spawn_wave: 1,
        elite: false,
        boss: None,
        last_hit_by: 0,
    });
    state.next_id += 1;
    for _ in 0..40 {
        state.step();
    }
    assert!(state.plan.is_none(), "the hold stood: no plan onto the live field");
    assert_eq!(state.wave, 1, "a held wave does not advance");
    assert_eq!(state.enemies.len(), 1, "the held field spawns nothing");
    // The field clears: the wave plans from the emptied field, same wave.
    let last = state.enemies.len() - 1;
    state.damage(last, 20_000.0, crate::content::WeaponFamily::Beam, 1);
    state.step();
    let plan = state.plan.as_ref().expect("the hold released at the clear");
    assert_eq!(plan.wave, 1, "the held wave plans; it does not advance");
    assert_eq!(plan.started_at, state.tick_no, "the plan counts from the clear tick");
    assert!(state.enemies.is_empty(), "the clear planned onto an empty field");
}

#[test]
fn the_profile_reads_the_player_cap_and_lifetime_leaks() {
    // 027 R24: the profile's tower cap is the PLAYER's own cap, and its
    // leaks read is the persistent lifetime counter — not a tick-local
    // residue.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(21), programs::SWEEPER);
    state.players[0].tower_cap += 2;
    let profile = state.defense_profiles().remove(0);
    assert_eq!(
        profile.tower_cap,
        state.players[0].tower_cap,
        "the cap reads the player's own counter, not a shared base"
    );
    // A body parked on the leak ring leaks on the next tick; the counter
    // (and the profile's read) carries it.
    state.enemies.push(crate::world::Enemy {
        id: state.next_id,
        record: record("chaser"),
        x: 35.0,
        y: 0.0,
        hp: 100.0,
        r: 10.0,
        speed: 0.0,
        spawn_wave: 1,
        elite: false,
        boss: None,
        last_hit_by: 0,
    });
    state.next_id += 1;
    state.step();
    assert!(state.leaks_lifetime >= 1, "the leak landed");
    assert_eq!(
        state.defense_profiles()[0].leaks,
        state.leaks_lifetime,
        "the profile reads the lifetime counter"
    );
}

#[test]
fn the_profile_peak_energy_is_the_allocation_with_staged_reservations() {
    // 019 P4.5/R51: peak energy is the allocation — every live draw plus
    // every staged reservation — the same read the shared meter and the
    // load gate use, never the largest single program draw.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(31), programs::SWEEPER);
    let sweep = crate::world::program_draw(programs::SWEEPER).unwrap();
    let staged_draw = crate::world::program_draw(programs::RELOCATE).unwrap();
    assert!(staged_draw > sweep, "the staged fixture outdraws the sweep");
    assert_eq!(state.defense_profiles()[0].peak_energy, sweep, "the live allocation is the sweep's draw");
    // A staged hot swap reserves its draw on top of the live one until the
    // swap lands.
    state.towers[0].rt.pending = Some(crate::world::compiled(programs::RELOCATE).unwrap());
    let profile = state.defense_profiles().remove(0);
    assert_eq!(
        profile.peak_energy,
        sweep + staged_draw,
        "the staged reservation rides on the live draw"
    );
    assert!(
        profile.peak_energy > staged_draw,
        "the allocation is not the largest single program draw: {} vs {staged_draw}",
        profile.peak_energy
    );
    // The swap lands: the reservation frees, the draw replaces the sweep.
    state.towers[0].rt.program = crate::world::compiled(programs::RELOCATE).unwrap();
    state.towers[0].rt.pending = None;
    assert_eq!(state.defense_profiles()[0].peak_energy, staged_draw);
}

#[test]
fn every_profile_field_feeds_a_score_feature() {
    // 019 R29: the tag features consume the whole profile — flipping any
    // one field moves some squad's score, so no field is dead.
    use crate::content::{Content, WeaponFamily};
    use crate::world::squad_score;
    let base = DefenseProfile {
        tower_count: 3,
        families: vec![WeaponFamily::Beam, WeaponFamily::Grenade],
        peak_energy: 24.0,
        tower_cap: 6,
        leaks: 4,
        kills: 9,
        health: 90.0,
        node_types: vec![
            "flow.start".into(),
            "flow.fire".into(),
            "flow.target".into(),
            "flow.move".into(),
        ],
    };
    let scores = |p: &[DefenseProfile]| -> Vec<f64> {
        Content::shared().squads.iter().map(|s| squad_score(s, p)).collect()
    };
    let base_scores = scores(&[base.clone()]);
    let flips: [(&str, DefenseProfile); 8] = [
        ("tower_count", DefenseProfile { tower_count: 1, ..base.clone() }),
        ("families", DefenseProfile { families: vec![WeaponFamily::Beam], ..base.clone() }),
        ("peak_energy", DefenseProfile { peak_energy: 0.0, ..base.clone() }),
        ("tower_cap", DefenseProfile { tower_cap: 3, ..base.clone() }),
        ("leaks", DefenseProfile { leaks: 0, ..base.clone() }),
        ("kills", DefenseProfile { kills: 0, ..base.clone() }),
        ("health", DefenseProfile { health: 40.0, ..base.clone() }),
        ("node_types", DefenseProfile { node_types: vec!["flow.start".into(), "flow.fire".into()], ..base.clone() }),
    ];
    for (name, flipped) in flips {
        assert_ne!(
            scores(&[flipped]),
            base_scores,
            "{name} is dead: flipping it moved no squad's score"
        );
    }
}

#[test]
fn the_score_band_survives_a_beam_only_maxed_kit() {
    // 019 R29/C2: at a maxed beam-only kit the 25% band cannot collapse to
    // one squad — the hidden chain must still have a choice.
    use crate::content::{Content, WeaponFamily};
    use crate::world::squad_score;
    let kit = DefenseProfile {
        tower_count: 5,
        families: vec![WeaponFamily::Beam],
        peak_energy: 30.0,
        tower_cap: 5,
        leaks: 6,
        kills: 40,
        health: 100.0,
        node_types: vec![
            "flow.start".into(),
            "flow.move".into(),
            "flow.fire".into(),
            "value.lead".into(),
            "flow.wait".into(),
        ],
    };
    let scores: Vec<f64> = Content::shared().squads.iter().map(|s| squad_score(s, &[kit.clone()])).collect();
    let top = scores.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
    let floor = top * (1.0 - 0.25);
    let in_band = scores.iter().filter(|s| **s >= floor).count();
    assert!(in_band >= 2, "the band collapsed to {in_band}: {scores:?}");
}

#[test]
fn the_economy_data_drives_the_wallet_and_the_costs() {
    // 019 R28 as carried by 027: the wallet start and the placement cost
    // are the data's numbers — an edited economy record changes the rules
    // the pure helpers apply, and the sim reads the singleton record and
    // nothing else. (The move cost is dead text: 027 R15 — no move verb
    // exists anywhere in the door or the sim.)
    use crate::world::{boot_resource, place_cost, place_cost_from};
    let economy = crate::content::Economy {
        wallet_start: 50,
        placement_base: 7,
        placement_exponent: 3,
        wave_buy_rule: "test".into(),
        post_budget_per_tick: 4,
        rate_by_roster_size: vec![1.0],
    };
    assert_eq!(place_cost_from(&economy, 0), 7.0);
    assert_eq!(place_cost_from(&economy, 2), 63.0, "7 · 3²");
    // The sim's accessors derive from the authored record — no copies.
    let authored = &crate::content::Content::shared().economy;
    assert_eq!(place_cost(0), place_cost_from(authored, 0));
    assert_eq!(place_cost(3), place_cost_from(authored, 3));
    assert_eq!(boot_resource(), authored.wallet_start as f64);
    let state = SimState::new(SimConfig::live(), expand_key_u64(0), programs::SWEEPER);
    assert_eq!(
        state.players[0].credits,
        authored.wallet_start as f64,
        "the boot purse is the data's start"
    );
}

#[test]
fn plan_rows_prune_to_the_last_twenty_waves() {
    // 019 R27: the boundary prunes the private plan rows and the public
    // fired-spawn rows to the last 20 waves — the endless run cannot grow
    // the trace without bound.
    let test = ctx();
    session(&test);
    let id = spacetimedb::Identity::ZERO;
    // Deep history: rows for waves 1..=40, then jump the run to wave 40.
    // Wave 40's seeded plan is empty, so the first tick crosses the
    // boundary to 41 and prunes.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let identity = ctx.database_identity();
        for wave in 1..=40u32 {
            ctx.db.wave_plans().insert(WavePlan {
                id: 0,
                identity,
                wave,
                started_at: 0,
                nonce: wave as u64,
                spawns: vec![],
                boss: false,
                carriers: vec![],
                fired: 0,
            });
            ctx.db.wave_spawns().insert(crate::tables::WaveSpawn {
                id: 0,
                identity,
                wave,
                index: 0,
                tick: 0,
                slot: 0,
                squad: "fast".into(),
                bearing: 0.0,
            });
        }
        let mut w = ctx.db.worlds().identity().find(identity).unwrap();
        w.wave = 40;
        w.highest_wave = 40;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    step(&test, 1);
    assert_eq!(world_row(&test).wave, 41, "the empty wave-40 plan cleared at once");
    let plans: Vec<u32> = test
        .db
        .wave_plans()
        .identity()
        .filter(id)
        .map(|p| p.wave)
        .collect();
    assert_eq!(plans.len(), 20, "the last 20 waves of plans remain: {plans:?}");
    assert!(plans.iter().all(|w| *w >= 22), "old plans pruned: {plans:?}");
    assert!(plans.contains(&41), "the boundary's fresh plan survived the prune");
    let spawns: Vec<u32> = test
        .db
        .wave_spawns()
        .identity()
        .filter(id)
        .map(|s| s.wave)
        .collect();
    assert!(!spawns.is_empty(), "fired rows survive for the kept waves");
    assert!(spawns.iter().all(|w| *w >= 22), "old fired rows pruned: {spawns:?}");
}

#[test]
fn a_mid_wave_load_keeps_the_plan_in_flight_and_shapes_the_next_boundary() {
    // 019 D2: a mid-wave load shapes the next boundary's plan, never the
    // plan in flight — its arrangement, nonce and start carry unchanged;
    // the boundary then plans from the loaded profile.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(17), programs::SWEEPER);
    state.step();
    let before = state.plan.clone().expect("wave 1 planned on the first tick");
    let profile_before = state.defense_profiles()[0].clone();
    // The load lands mid-wave: the sweeper (beam-only) becomes the mixed
    // program (beam + shell).
    state.towers[0].rt.program =
        crate::world::compiled(programs::MIXED).expect("the mixed program compiles");
    let mut boundary_profile = None;
    for _ in 0..4000 {
        state.step();
        if state.wave != 1 {
            boundary_profile = Some(state.defense_profiles()[0].clone());
            break;
        }
        let plan = state.plan.as_ref().expect("planned");
        assert_eq!(plan.nonce, before.nonce, "the plan in flight keeps its nonce");
        assert_eq!(plan.started_at, before.started_at, "the plan in flight keeps its start");
        assert_eq!(plan.spawns, before.spawns, "the plan in flight keeps its arrangement");
    }
    let profile_after = boundary_profile.expect("the wave cleared and the boundary planned");
    assert!(
        profile_after.families.contains(&crate::content::WeaponFamily::Grenade)
            && !profile_before.families.contains(&crate::content::WeaponFamily::Grenade),
        "the load changed the planner's input: {:?} -> {:?}",
        profile_before.families,
        profile_after.families
    );
    let plan2 = state.plan.as_ref().expect("the boundary planned wave 2");
    assert_eq!(plan2.wave, 2);
    let expected = plan_for(
        2,
        &(0..crate::content::Content::shared().squads.len()).collect::<Vec<_>>(),
        &[profile_after],
        plan2.nonce,
    );
    assert_eq!(
        plan2.spawns, expected.spawns,
        "the boundary plan is an exact replay of the loaded profile"
    );
}

#[test]
fn squads_spawn_their_formation_at_one_bearing_over_the_member_delays() {
    // 019 P2.2: a squad spawn walks its members in at the plan's rim
    // bearing — the authored offsets place them, the authored delays
    // stagger them — and one spawn spends one slot.
    use crate::world::formation_position;
    let content = crate::content::Content::shared();
    let squad_idx = content
        .squads
        .iter()
        .position(|s| s.id == "pincer")
        .expect("the pincer squad");
    let squad = &content.squads[squad_idx];
    let bearing = 2.1; // one bearing per squad spawn
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(4), programs::SWEEPER);
    state.plan = Some(crate::world::WavePlan {
        wave: 1,
        started_at: 0,
        nonce: 1,
        boss: false,
        carriers: vec![],
        spawns: vec![crate::world::PlannedSpawn {
            tick: 0,
            slot: 0,
            squad: squad_idx,
            bearing,
        }],
        fired: 0,
    });
    // The fire tick is wave-tick 1; the last member (delay 2.0 s) walks in
    // at wave-tick 41. Check right after the formation is complete: each
    // member stands at its authored offset minus the distance it walked
    // toward the Core since it landed.
    let steps = 41usize;
    for _ in 0..steps {
        state.step();
    }
    assert_eq!(state.enemies.len(), squad.members.len(), "the whole formation walked in");
    // Each member is the authored body at its offset (walked in since);
    // the ids follow due order (delay order), not member order.
    for (j, member) in squad.members.iter().enumerate() {
        let record = content.enemy(&member.enemy).unwrap();
        let spawned_at = 1usize + (member.delay * 20.0).round() as usize;
        let walked = (steps - spawned_at + 1) as f64 * record.speed;
        let p = formation_position(bearing, member.x, member.y);
        let d = (p.0 * p.0 + p.1 * p.1).sqrt();
        let scale = (d - walked) / d;
        let want = (p.0 * scale, p.1 * scale);
        let e = state
            .enemies
            .iter()
            .find(|e| (e.x - want.0).abs() < 1e-9 && (e.y - want.1).abs() < 1e-9)
            .unwrap_or_else(|| panic!("member {j} stands at its walked-in offset"));
        assert_eq!(e.record.id, member.enemy, "member {j} is the authored body");
        assert_eq!(e.hp, record.hp, "member {j} prices from the record");
        assert_eq!(e.speed, record.speed, "member {j} prices from the record");
    }
}

#[test]
fn delayed_members_walk_in_on_their_own_ticks() {
    // The authored delays stagger the formation: the delay-0 members walk
    // in on the fire tick, the 1.0 s tank 20 ticks later, the 2.0 s pair 40
    // ticks later.
    let content = crate::content::Content::shared();
    let squad_idx = content
        .squads
        .iter()
        .position(|s| s.id == "pincer")
        .expect("the pincer squad");
    let squad = &content.squads[squad_idx];
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(4), programs::SWEEPER);
    state.plan = Some(crate::world::WavePlan {
        wave: 1,
        started_at: 0,
        nonce: 1,
        boss: false,
        carriers: vec![],
        spawns: vec![crate::world::PlannedSpawn {
            tick: 0,
            slot: 0,
            squad: squad_idx,
            bearing: 2.1,
        }],
        fired: 0,
    });
    let members = squad.members.len();
    let at_tick = |state: &SimState| state.enemies.len();
    state.step();
    let zeros = squad.members.iter().filter(|m| m.delay == 0.0).count();
    assert_eq!(at_tick(&state), zeros, "only the delay-0 members walked in at the fire tick");
    // Between the 1.0 s and 2.0 s delays: the tank joined, the pair not yet.
    for _ in 0..28 {
        state.step();
    }
    let ones = squad.members.iter().filter(|m| m.delay > 0.0 && m.delay < 2.0).count();
    assert_eq!(at_tick(&state), zeros + ones, "the tank walked in, the 2.0 s pair pending");
    // Past the 2.0 s delay: the whole formation is in.
    for _ in 0..12 {
        state.step();
    }
    assert_eq!(at_tick(&state), members, "the whole formation is in");
}

#[test]
fn planned_waves_replay_identically_under_a_fixed_seed() {
    // 006 D7 carrying P2's seam: with the same injected key the whole
    // planned transcript — every boundary plan and every member's rolled-in
    // position — replays identically across two fresh worlds, rolls on.
    let key = expand_key_u64(2026);
    let run = || -> (Vec<(u64, String, f64, f64)>, Vec<u64>) {
        let mut state = SimState::new(SimConfig::live(), key, programs::MIXED);
        let mut spawns = Vec::new();
        let mut nonces = Vec::new();
        let mut seen = state.next_id - 1;
        let mut wave = state.wave;
        for _ in 0..3000 {
            state.step();
            for e in &state.enemies {
                if e.id > seen {
                    seen = e.id;
                    spawns.push((e.id, e.record.id.to_owned(), e.x, e.y));
                }
            }
            if state.wave != wave {
                wave = state.wave;
                nonces.push(state.plan.as_ref().expect("planned at the boundary").nonce);
            }
        }
        (spawns, nonces)
    };
    let (spawns_a, nonces_a) = run();
    let (spawns_b, nonces_b) = run();
    assert!(spawns_a.len() >= 12, "several squads' worth of spawns to compare: {}", spawns_a.len());
    assert_eq!(spawns_a, spawns_b, "same key: identical planned spawn transcript");
    assert_eq!(nonces_a, nonces_b, "same key: identical boundary nonces");
    assert!(nonces_a.len() >= 2, "at least two boundaries planned: {}", nonces_a.len());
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
            record: crate::content::Content::shared()
                .enemy(&r.kind)
                .unwrap_or_else(|| panic!("enemies: row kind {} has no record", r.kind)),
            x: r.x,
            y: r.y,
            hp: r.hp,
            r: r.r,
            speed: r.speed,
            spawn_wave: r.spawn_wave,
            elite: r.elite,
            boss: r.boss,
            last_hit_by: 0,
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
                "wave_plans",
                "WavePlan",
                "session_secrets",
                "SessionSecret",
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
/// itself is P5; this is the sim side of its contract).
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
    session(&test);
    place_one(&test);
    assert_eq!(claim(&test).unwrap(), "verified", "the session's claim verifies");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);

    // The capture appended one private request; the frame is pending.
    let rows = request_rows(&test);
    assert_eq!(rows.len(), 1, "one request row");
    let row = &rows[0];
    assert_eq!(row.tower_id, 1, "the boot tower asked");
    assert_eq!(row.node_id, "d");
    assert_eq!(row.question_kind, "noul");
    assert_eq!(row.instructions, "push now?");
    assert!(row.options.is_empty());
    assert_eq!(row.state, "0,0", "unwired pins serialize their literal defaults");
    assert_eq!(row.requested_at, 1, "stamped with the capture tick");
    assert!(!row.dispatched && !row.answered);
    assert_eq!(tower_rows(&test)[0].frame_node, "d", "occupied-while-pending");

    // The runner's drain: oldest first, dispatched marked.
    let jobs = drain(&test, SYSTEM_TOKEN, 10).expect("drain with the claimed token");
    assert_eq!(jobs.len(), 1);
    assert_eq!(jobs[0].digest, row.digest);
    assert_eq!(jobs[0].question_kind, "noul");
    assert_eq!(jobs[0].instructions, "push now?");
    assert_eq!(jobs[0].tower_id, 1);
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
    assert_eq!(tower_rows(&test)[0].frame_node, "t", "the true branch is framed");
    let answers = answer_rows(&test);
    assert_eq!(answers.len(), 1, "the row lingers for provenance");
    assert!(answers[0].consumed, "consumed during the tick's writes");
    step(&test, 8);
    assert_eq!(tower_rows(&test)[0].heading, 90.0, "the true branch ran");
}

#[test]
fn decide_duplicate_digest_dedups_while_pending() {
    let test = ctx();
    session(&test);
    place_one(&test);
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    step(&test, 30);
    let rows = request_rows(&test);
    assert_eq!(rows.len(), 1, "re-pends dedup onto the live unanswered row");
    assert_eq!(rows[0].requested_at, 1, "the original ask, not a re-stamp");
    assert_eq!(tower_rows(&test)[0].frame_occupied, 30, "the timeout clock persists");
}

#[test]
fn decide_timeout_falls_back_and_sets_degraded() {
    let test = ctx();
    session(&test);
    place_one(&test);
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
    assert!(tower_rows(&test)[0].heading != 0.0, "the fallback answer routed a branch");
}

#[test]
fn jev_answer_clears_the_degraded_bit() {
    let test = ctx();
    session(&test);
    place_one(&test);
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
    assert_eq!(tower_rows(&test)[0].frame_node, "db", "the frame consumed and routed on");
}

#[test]
fn fallback_ingestion_raises_the_bit_and_a_later_jev_answer_clears_it() {
    // F1: the runner's fast-fallback paths (over budget, no gateway,
    // transport, give-up) submit source=fallback with no frame timeout in
    // sight — the degraded bit must rise on ANY fallback ingestion, not
    // only the tower's own timeout draw.
    let test = ctx();
    session(&test);
    place_one(&test);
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
    assert_eq!(tower_rows(&test)[0].frame_node, "t", "the jev answer routed the chain");
}

#[test]
fn decide_hot_swap_carries_the_frame_and_the_digest() {
    let test = ctx();
    session(&test);
    place_one(&test);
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
    assert_eq!(tower_rows(&test)[0].frame_node, "d", "still pending");
    assert_eq!(tower_rows(&test)[0].frame_digest, digest, "the poll state persisted");
    assert_eq!(tower_rows(&test)[0].program_json, DECIDE_NOUL_SWAPPED, "the swap consumed");

    submit(&test, &digest, DecideAnswerTag::Bool(true), "jev").expect("answer accepted");
    step(&test, 9);
    assert_eq!(tower_rows(&test)[0].heading, 180.0, "routed through the NEW program's true out");
}

#[test]
fn decide_late_answer_is_stored_unconsumed_then_reaped() {
    let test = ctx();
    session(&test);
    place_one(&test);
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
    assert_ne!(tower_rows(&test)[0].frame_node, "d", "the decide frame is gone");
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
fn decide_remove_tower_orphans_are_reaped_by_ttl() {
    let test = ctx();
    session(&test);
    fund(&test, 1_000.0);
    place_one(&test);
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, -300.0, 0.0))
        .expect("second tower placed");
    let second = tower_rows(&test).iter().find(|m| m.id == 2).expect("tower 2").id;
    push_to(&test, second, DECIDE_NOUL_PROGRAM).expect("decide program on tower 2");
    step(&test, 1);
    assert_eq!(request_rows(&test).len(), 1);
    assert_eq!(request_rows(&test)[0].tower_id, 2);
    test.with_reducer_tx(TestAuth::internal(), |ctx| remove_tower(ctx, PLAYER_CODE.to_owned(), 1, second))
        .expect("tower removed");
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
    session(&test);
    place_one(&test);
    claim(&test).expect("claim");
    let seed_before = test
        .db
        .rng_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("chain row")
        .seed;

    test.with_reducer_tx(TestAuth::internal(), |ctx| reset_world(ctx, PLAYER_CODE.to_owned(), 1)).expect("reset");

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
    session(&test);
    place_one(&test);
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
    session(&test);
    place_one(&test);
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
    session(&test);
    place_one(&test);
    claim(&test).expect("claim");
    push(&test, DECIDE_NOUL_PROGRAM).expect("decide program accepted");
    step(&test, 1);
    let digest = request_rows(&test)[0].digest.clone();
    let jobs = drain(&test, SYSTEM_TOKEN, 10).expect("first drain");
    assert_eq!(jobs.len(), 1);
    submit(&test, &digest, DecideAnswerTag::Bool(true), "jev").expect("answer lands");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].heading, 0.0, "the answer is consumed next tick");
    step(&test, 7);
    assert_eq!(tower_rows(&test)[0].heading, 90.0, "the first cycle routed true");
    // The looping program re-asks the same digest well inside the TTL
    // (006 R4): the re-ask is a cache hit — the stored answer re-hydrates
    // and feeds the frame again. No new row, no re-drain, no gateway
    // spend; `dispatched` stays exactly as the first drain left it.
    // (16 ticks land exactly on the second cycle's rotate completion — one
    // more tick would be the third re-ask's cache-hit write-back.)
    step(&test, 7);
    assert_eq!(tower_rows(&test)[0].heading, 180.0, "the cached answer fed the second cycle");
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
    session(&test);
    place_one(&test);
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
    assert_eq!(tower_rows(&test)[0].heading, 90.0, "the newest answer fed the frame");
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
    assert_ne!(tower_rows(&test)[0].frame_node, "d", "no frame polls the digest");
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

// ---- the run, the feed, the rows and the snapshot (019 P5) ----

/// P5.1: the stopwatch. init issues run 1 at tick 0; elapsed is
/// `tick_no − run_start_tick`; a pause advances exactly one simulated tick
/// (excluded by construction); a reset zeroes the clock and starts the next
/// run.
#[test]
fn the_run_clock_excludes_pauses_and_a_reset_starts_a_new_run() {
    let test = ctx();
    session(&test);
    let w = world_row(&test);
    assert_eq!(w.run_start_tick, 0, "start issues the run at tick 0");
    assert_eq!(w.run_ordinal, 1, "start issues run 1");
    let run = test.db.runs().id().find(w.run_ordinal).expect("run 1 row");
    assert_eq!(run.run_start_tick, 0);
    assert_eq!(run.restarts, 0);
    assert_eq!(run.roster, 1, "the run tags its roster (R23)");
    assert_eq!(run.rate, 1.0, "the run tags its rate (R23/R28)");
    step(&test, 5);
    let w = world_row(&test);
    assert_eq!(w.tick_no, 5);
    assert_eq!(run_elapsed(w.run_start_tick, w.tick_no), 5);

    // A sprite pause resumed: 10 s of wall gap between ticks. The resumed
    // tick steps the sim once — elapsed advances one tick, never the gap.
    test.clock.advance(TimeDuration::from_micros(10_000_000));
    step(&test, 1);
    let w = world_row(&test);
    assert_eq!(w.tick_no, 6, "the pause advanced exactly one simulated tick");
    assert_eq!(run_elapsed(w.run_start_tick, w.tick_no), 6, "pause excluded by construction");
    assert_eq!(world_row(&test).run_ordinal, 1, "a pause never starts a new run");

    // A reset starts run 2: the clock zeroes, the ordinal increments, the
    // new run row lands, run 1's row freezes as history.
    reset_world_tx(&test);
    let w = world_row(&test);
    assert_eq!(w.tick_no, 0);
    assert_eq!(w.run_start_tick, 0);
    assert_eq!(w.run_ordinal, 2);
    assert_eq!(run_elapsed(w.run_start_tick, w.tick_no), 0);
    let run2 = test.db.runs().id().find(2).expect("run 2 row");
    assert_eq!(run2.run_start_tick, 0);
    assert_eq!(run2.restarts, 0);
    assert_eq!(run2.roster, 1, "the reset's run tags the roster kept (R10/R23)");
    assert_eq!(run2.rate, 1.0, "the reset's run carries the stored rate (R10/R28)");
    assert!(test.db.runs().id().find(1).is_some(), "run 1's row survives");
    // The new run is live: a tick plans its wave 1.
    step(&test, 1);
    assert_eq!(world_row(&test).run_ordinal, 2);
}

/// P5.2: the run row and the split rows. A clear writes a split keyed on
/// the run ordinal; a death bumps the run row's restarts; a reset starts a
/// new ordinal without touching the old run's history.
#[test]
fn the_run_row_and_the_splits_track_the_run() {
    let test = ctx();
    session(&test);
    install_flagship(&test);
    step(&test, 3000);
    let w = world_row(&test);
    assert!(w.wave >= 2, "wave 1 cleared: {}", w.wave);
    let id = spacetimedb::Identity::ZERO;
    let splits: Vec<WaveSplit> = test.db.wave_splits().identity().filter(id).collect();
    assert_eq!(
        splits.len() as u32,
        w.wave - 1,
        "one split per cleared wave of run 1"
    );
    let first = splits.iter().find(|s| s.wave == 1).expect("wave 1's split");
    assert_eq!(first.run, 1, "keyed on the run ordinal");
    assert!(first.clear_tick > 0 && first.clear_tick <= w.tick_no, "the clear tick is a sim tick");
    assert_eq!(first.restarts, 0, "wave 1 cleared without a death");
    // Splits are strictly ordered by wave: clear ticks ascend.
    let mut by_wave: Vec<&WaveSplit> = splits.iter().collect();
    by_wave.sort_by_key(|s| s.wave);
    for pair in by_wave.windows(2) {
        assert!(pair[0].clear_tick < pair[1].clear_tick, "clear ticks ascend");
    }

    // A death bumps the run row's restarts (the live mirror), and no split
    // lands for the restarted wave until it clears.
    let before: u32 = test.db.wave_splits().identity().filter(id).count() as u32;
    let wave = world_row(&test).wave;
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.health = 0.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    step(&test, 1);
    let w = world_row(&test);
    assert_eq!(w.wave, wave, "the death restarted the same wave");
    assert_eq!(w.restarts, 1);
    let run = test.db.runs().id().find(w.run_ordinal).expect("run row");
    assert_eq!(run.restarts, 1, "the run row mirrors the restart count");
    assert_eq!(
        test.db.wave_splits().identity().filter(id).count() as u32,
        before,
        "a death writes no split"
    );

    // The cleared wave's split carries the run's restart count as of the
    // clear — after the death, the next clear records restarts 1.
    step(&test, 3000);
    let w = world_row(&test);
    assert!(w.wave > wave, "the restarted wave cleared: {}", w.wave);
    let splits: Vec<WaveSplit> = test.db.wave_splits().identity().filter(id).collect();
    let restart_split = splits.iter().find(|s| s.wave == wave).expect("the restarted wave's split");
    assert_eq!(restart_split.run, 1);
    assert_eq!(restart_split.restarts, 1, "the split carries the run's restart count at the clear");

    // A reset starts run 2; run 1's history stays.
    reset_world_tx(&test);
    assert_eq!(world_row(&test).run_ordinal, 2);
    assert!(test.db.runs().id().find(1).is_some());
    assert!(test.db.runs().id().find(2).is_some());
    assert!(
        test.db.wave_splits().identity().filter(id).count() > 0,
        "run 1's splits survive the reset"
    );
    // No new split until the new run clears its first wave.
    step(&test, 1);
    let splits: Vec<WaveSplit> = test.db.wave_splits().identity().filter(id).collect();
    assert!(splits.iter().all(|s| s.run == 1), "run 2 has cleared nothing yet");
}

/// P5.3: the feed. All ten system kinds land through the real reducer
/// path; agent prose arrives through `post_feed`; the kind set has
/// nothing else in it (no spawn row, no AI voice, no reason).
#[test]
fn the_feed_carries_the_system_rows_and_the_prose() {
    let test = ctx();
    session(&test);
    let feed_rows = |test: &TestContext| -> Vec<FeedRow> {
        let id = spacetimedb::Identity::ZERO;
        let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
        rows.sort_by_key(|r| r.id);
        rows
    };
    // The empty field leaks everything (027 D4: no boot tower) — leak rows
    // with the damage; the first squad walks in from the rim, so the first
    // leak lands inside 900 ticks.
    step(&test, 900);
    assert!(feed_rows(&test).iter().any(|r| r.kind == "leak" && r.text.contains("health")));
    // Purchase.
    fund(&test, 1_000.0);
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned()))
        .expect("the ladder tier affordable");
    assert!(feed_rows(&test).iter().any(|r| r.kind == "purchase" && r.text.contains("energyTier")));
    // Place and remove.
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0))
        .expect("placed");
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| remove_tower(ctx, PLAYER_CODE.to_owned(), 1, 1))
        .expect("removed");
    assert!(feed_rows(&test).iter().any(|r| r.kind == "place" && r.text.contains("tower 1")));
    assert!(feed_rows(&test).iter().any(|r| r.kind == "remove" && r.text.contains("tower 1")));
    // A tower to load into: the second placement (the first was removed).
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0))
        .expect("placed");
    // A refused load carries the codes it refused with, in a row that
    // survives (024 D2: the reducer has no refusal Err path); an accepted
    // one names the program and its draw.
    let bad_program = "{\"version\":1,\"nodes\":[],\"edges\":[]}";
    push(&test, bad_program).expect("the refusal lands as a row");
    assert!(
        last_row(&test, "load_refused").expect("refusal row").text.contains("E_START_COUNT"),
        "the refusal carries its codes"
    );
    // A ladder tier lifts the pool for RELOCATE (15) over the live draw.
    fund(&test, 1_000.0);
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned()))
        .expect("the ladder tier affordable");
    push(&test, programs::RELOCATE).expect("relocate staged");
    let accepted = last_row(&test, "load_accepted").expect("acceptance row");
    assert_eq!(accepted.text, "tower 2 program live", "the headline is the party fact: {}", accepted.text);
    assert!(
        accepted.details.contains("module: test.json") && accepted.details.contains("draw:"),
        "the module and its draw ride the details: {}",
        accepted.details
    );
    // Movement is telemetry, not feed (024 D13): the relocate walks, and
    // no `move` row lands.
    step(&test, 300);
    assert!(feed_rows(&test).iter().all(|r| r.kind != "move"), "no move row");
    // Core death: one event, one row carrying the restart count.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.health = 0.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    step(&test, 1);
    assert!(world_row(&test).restarts >= 1, "the depleted core died");
    let death = last_row(&test, "core_death").expect("the death row");
    assert!(death.text.contains("restart"), "the row carries the restart count: {}", death.text);
    assert!(feed_rows(&test).iter().all(|r| r.kind != "wave_restart"), "the pair is folded");
    // The wave clear: hold the field with GUARD. RELOCATE (15) is live, so
    // the pool needs 44 — the test bought two tiers earlier (34), five
    // more lift it to 44 (40·2^(t−1) each — the doubling is the wall).
    fund(&test, 10_000_000.0);
    for _ in 0..5 {
        test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
            buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned())
        })
        .expect("the cap ladder takes another tier");
    }
    push(&test, programs::GUARD).expect("guard staged");
    step(&test, 4000);
    let w = world_row(&test);
    assert!(w.wave >= 2, "a wave cleared: {}", w.wave);
    let rows_after_clear = feed_rows(&test);
    let clear_row = rows_after_clear
        .iter()
        .find(|r| r.kind == "wave_clear")
        .expect("the wave clear row");
    assert!(clear_row.text.contains("cleared") && clear_row.text.contains("×"), "{}", clear_row.text);
    // Agent prose, and the refusals.
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        post_feed(ctx, PLAYER_CODE.to_owned(), 1, "switching to grenades next wave".to_owned())
    })
    .expect("prose accepted");
    assert!(feed_rows(&test).iter().any(|r| r.kind == "agent"));

    // A reset closes the run: the player's boundary row lands (024 D13).
    reset_world_tx(&test);
    assert!(
        feed_rows(&test).iter().any(|r| r.kind == "reset" && r.text.contains("run 2")),
        "the reset row names the new run"
    );

    // The row set: the system kinds, the agent voice, and the session
    // events the preamble landed (join, start). No spawn row, no move row,
    // no AI voice, no reason row — the kinds name the absence.
    let mut kinds: Vec<String> = feed_rows(&test).into_iter().map(|r| r.kind).collect();
    kinds.sort();
    kinds.dedup();
    let mut expected = vec![
        "agent",
        "join",
        "leak",
        "load_accepted",
        "load_refused",
        "place",
        "purchase",
        "remove",
        "reset",
        "start",
        "core_death",
        "wave_clear",
    ];
    expected.sort_unstable();
    assert_eq!(kinds, expected, "the feed carries the system kinds, the agent voice and the session events, nothing else");
}

/// P5.3: `post_feed` refuses empty (`E_MALFORMED`) and oversized prose
/// (`E_TOO_LARGE` above 1 KiB), and the cap drops the oldest rows past 256.
/// The flood steps the tick every budget-sized burst — R20's budget counts
/// posts per actor per tick (R20 landed with 027; the cap semantics are
/// unchanged by it).
#[test]
fn post_feed_refuses_bad_prose_and_caps_the_table() {
    let test = ctx();
    session(&test);
    let post = |test: &TestContext, text: &str| -> Result<(), String> {
        test.with_reducer_tx(TestAuth::internal(), |ctx| post_feed(ctx, PLAYER_CODE.to_owned(), 1, text.to_owned()))
    };
    post(&test, "").expect_err("empty prose refuses");
    // E_MALFORMED for the empty payload.
    let err = post(&test, "").unwrap_err();
    assert!(err.contains("E_MALFORMED"), "{err}");
    // E_TOO_LARGE above 1 KiB; exactly 1 KiB lands.
    let err = post(&test, &"x".repeat(FEED_MAX_BYTES + 1)).unwrap_err();
    assert!(err.contains("E_TOO_LARGE"), "{err}");
    post(&test, &"x".repeat(FEED_MAX_BYTES)).expect("exactly 1 KiB lands");

    // The cap: flood past 256 rows; the oldest drop, the newest stay. The
    // budget allows four posts per tick, so each burst of four is followed
    // by a tick.
    let budget = crate::content::Content::shared().economy.post_budget_per_tick as usize;
    for i in 0..(FEED_CAP + 44) {
        if i % budget == 0 {
            step(&test, 1);
        }
        post(&test, &format!("prose-{i:03}")).expect("prose accepted");
    }
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
    assert_eq!(rows.len(), FEED_CAP, "the cap holds");
    rows.sort_by_key(|r| r.id);
    assert!(rows.iter().all(|r| !r.text.contains("prose-000")), "the oldest dropped");
    assert!(
        rows.last().map(|r| r.text.contains(&format!("prose-{:03}", FEED_CAP + 43))) == Some(true),
        "the newest prose survives"
    );
}

/// 019 R51: system rows aggregate per kind per tick — two placements inside
/// one tick land one `place` row carrying both texts, and agent prose never
/// folds (the two voices stay separate).
#[test]
fn the_system_rows_aggregate_per_kind_per_tick() {
    let test = ctx();
    session(&test);
    let feed_rows = |test: &TestContext, kind: &str| -> Vec<FeedRow> {
        let id = spacetimedb::Identity::ZERO;
        let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
        rows.retain(|r| r.kind == kind);
        rows.sort_by_key(|r| r.id);
        rows
    };
    // Two placements inside one tick window: one row, both texts joined.
    fund(&test, 1_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0))
        .expect("placed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, -600.0, 0.0))
        .expect("placed");
    let place_rows = feed_rows(&test, "place");
    assert_eq!(place_rows.len(), 1, "the tick's placements fold into one row");
    assert!(
        place_rows[0].text.contains("tower 1") && place_rows[0].text.contains("tower 2"),
        "the folded row carries both placements: {}",
        place_rows[0].text
    );
    // The leak row keeps its count-and-damage shape (the tick posts it
    // once, already aggregated).
    step(&test, 900);
    let leaks = feed_rows(&test, "leak");
    assert!(
        leaks.iter().all(|r| r.text.contains("leaked") && r.text.contains("health")),
        "leak rows carry the count and the damage: {:?}",
        leaks.iter().map(|r| r.text.clone()).collect::<Vec<_>>()
    );
    // One leak row per leaking tick: the tick's leaks fold, the ticks don't.
    let mut ticks: Vec<u64> = leaks.iter().map(|r| r.tick).collect();
    ticks.sort();
    let before = ticks.len();
    ticks.dedup();
    assert_eq!(ticks.len(), before, "one leak row per tick: {:?}", leaks.iter().map(|r| (r.tick, r.text.clone())).collect::<Vec<_>>());
    // Agent prose never folds: each post stays its own row.
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        post_feed(ctx, PLAYER_CODE.to_owned(), 1, "first prose".to_owned())
    })
    .expect("prose accepted");
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        post_feed(ctx, PLAYER_CODE.to_owned(), 1, "second prose".to_owned())
    })
    .expect("prose accepted");
    let agent_rows = feed_rows(&test, "agent");
    assert_eq!(agent_rows.len(), 2, "agent prose stays per-post");
}

// ---- the Feed's actor, details, fold key and budget (027 D11/R13/R19/R20/R36) ----

/// Every feed row carries its actor and its facts (027 D11/R19): the
/// action rows name the acting player, the world and session rows carry
/// the system (0); the details are the `key: value` facts joined with
/// `· `; the voice stays derivable from `kind`.
#[test]
fn feed_rows_carry_actor_and_details() {
    let test = ctx();
    session(&test);
    // The session events: join attributes the player, start is the system's.
    // R47: the join's headline is the name; the details column stays empty —
    // the colour rides the author chip and the roster, the id the actor.
    let join_row = last_row(&test, "join").expect("the join row");
    assert_eq!(join_row.actor, 1);
    assert_eq!(join_row.text, "host joined", "the join's headline: {}", join_row.text);
    assert!(join_row.details.is_empty(), "the join carries no KV details: {}", join_row.details);
    let start_row = last_row(&test, "start").expect("the start row");
    assert_eq!(start_row.actor, 0);
    assert_eq!(start_row.details, "roster: 1 · rate: 1");
    // The action rows carry their facts.
    place_one(&test);
    let place_row = last_row(&test, "place").expect("the place row");
    assert_eq!(place_row.actor, 1);
    assert_eq!(place_row.details, "cost: 10");
    fund(&test, 1_000.0);
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned())
    })
    .expect("the ladder tier affordable");
    let purchase_row = last_row(&test, "purchase").expect("the purchase row");
    assert_eq!(purchase_row.actor, 1);
    assert_eq!(purchase_row.details, "node: energyTier · tier: 1 · cost: 40");
    push(&test, programs::RELOCATE).expect("relocate staged");
    let accepted = last_row(&test, "load_accepted").expect("the acceptance row");
    assert_eq!(accepted.actor, 1);
    assert!(
        accepted.details.starts_with("tower: 1 · module: test.json · draw: "),
        "the load's facts: {}",
        accepted.details
    );
    // Prose: the poster is the actor, the details stay empty — the prose
    // carries itself.
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        post_feed(ctx, PLAYER_CODE.to_owned(), 1, "switching to grenades".to_owned())
    })
    .expect("prose accepted");
    let prose = last_row(&test, "agent").expect("the prose row");
    assert_eq!(prose.actor, 1);
    assert_eq!(prose.details, "", "prose carries no fact pairs");
}

/// The fold key gains the actor (027 R13): same kind, same tick, same
/// actor folds into one row — per actor, so two players' placements land
/// two rows where a kind-only key would merge them.
#[test]
fn folds_per_kind_and_actor() {
    let test = ctx();
    session_pair(&test);
    let rows_of = |test: &TestContext, kind: &str| -> Vec<FeedRow> {
        let id = spacetimedb::Identity::ZERO;
        let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
        rows.retain(|r| r.kind == kind);
        rows.sort_by_key(|r| r.id);
        rows
    };
    let place_as = |test: &TestContext, player_id: u32, x: f64| -> Result<(), String> {
        test.with_reducer_tx(TestAuth::internal(), |ctx| {
            place_tower(ctx, PLAYER_CODE.to_owned(), player_id, x, 0.0)
        })
    };
    fund_as(&test, 1, 1_000.0);
    fund_as(&test, 2, 1_000.0);
    // Two placements per player, all inside tick 0.
    place_as(&test, 1, 600.0).expect("placed");
    place_as(&test, 1, 400.0).expect("placed");
    place_as(&test, 2, -600.0).expect("placed");
    place_as(&test, 2, -400.0).expect("placed");
    let places = rows_of(&test, "place");
    assert_eq!(places.len(), 2, "the fold is per (kind, actor): {:?}", places.iter().map(|r| (r.actor, r.text.clone())).collect::<Vec<_>>());
    let first = places.iter().find(|r| r.actor == 1).expect("player 1's row");
    let second = places.iter().find(|r| r.actor == 2).expect("player 2's row");
    assert!(first.text.contains("tower 1") && first.text.contains("tower 2"), "{}", first.text);
    assert!(second.text.contains("tower 3") && second.text.contains("tower 4"), "{}", second.text);
    assert_eq!(first.details, "cost: 10", "the fold keeps the first row's facts");
    assert_eq!(second.details, "cost: 10");
}

/// Different players' rows never merge attribution (027 R13/D11): each row
/// carries exactly its own actor's facts — a kind-only fold would have
/// folded both towers into one attributed row.
#[test]
fn cross_player_rows_never_merge() {
    let test = ctx();
    session_pair(&test);
    let rows_of = |test: &TestContext, kind: &str| -> Vec<FeedRow> {
        let id = spacetimedb::Identity::ZERO;
        let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
        rows.retain(|r| r.kind == kind);
        rows.sort_by_key(|r| r.id);
        rows
    };
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0))
        .expect("placed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 2, -600.0, 0.0))
        .expect("placed");
    let places = rows_of(&test, "place");
    assert_eq!(places.len(), 2, "same kind, same tick, different actors: two rows");
    let one = places.iter().find(|r| r.actor == 1).expect("player 1's row");
    let two = places.iter().find(|r| r.actor == 2).expect("player 2's row");
    assert!(one.text.contains("tower 1") && !one.text.contains("tower 2"), "{}", one.text);
    assert!(two.text.contains("tower 2") && !two.text.contains("tower 1"), "{}", two.text);
    assert_eq!(one.details, "cost: 10");
    assert_eq!(two.details, "cost: 10");
    // The prose too: two voices, four rows, each attributed to its poster.
    for (player, text) in [(1u32, "one"), (2, "two"), (1, "three"), (2, "four")] {
        test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
            post_feed(ctx, PLAYER_CODE.to_owned(), player, text.to_owned())
        })
        .expect("prose accepted");
    }
    let prose = rows_of(&test, "agent");
    assert_eq!(prose.len(), 4, "each post stays its own attributed row");
    assert_eq!(prose.iter().filter(|r| r.actor == 1).count(), 2);
    assert_eq!(prose.iter().filter(|r| r.actor == 2).count(), 2);
}

/// The post budget (027 R20): the (budget+1)th post from one actor within
/// one tick refuses `E_POST_BUDGET`, lands no row, and the budget is per
/// actor and per tick.
#[test]
fn post_budget_refuses() {
    let test = ctx();
    session_pair(&test);
    let post = |test: &TestContext, player_id: u32, text: &str| -> Result<(), String> {
        test.with_reducer_tx(TestAuth::internal(), |ctx| {
            post_feed(ctx, PLAYER_CODE.to_owned(), player_id, text.to_owned())
        })
    };
    let agent_rows = |test: &TestContext, player_id: u32| -> Vec<FeedRow> {
        let id = spacetimedb::Identity::ZERO;
        let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
        rows.retain(|r| r.kind == "agent" && r.actor == player_id);
        rows.sort_by_key(|r| r.id);
        rows
    };
    let budget = crate::content::Content::shared().economy.post_budget_per_tick;
    for i in 0..budget {
        post(&test, 1, &format!("burst-{i}")).expect("the post lands inside the budget");
    }
    let err = post(&test, 1, "one too many").unwrap_err();
    assert!(err.contains("E_POST_BUDGET"), "{err}");
    assert!(err.contains(&budget.to_string()), "the refusal names the budget: {err}");
    assert_eq!(agent_rows(&test, 1).len() as u32, budget, "the refusal landed no row");
    // Per actor: player 2's first post of the same tick is untouched.
    post(&test, 2, "another voice").expect("the other actor's budget is their own");
    // Per tick: one tick later the budget is whole again.
    step(&test, 1);
    post(&test, 1, "a fresh tick").expect("the budget refills each tick");
}

/// The wave-ended event carries the wave's split (027 R36): one
/// `wave_clear` row per split row, its details naming the wave and the
/// clear's seconds against the run's clock.
#[test]
fn wave_ended_carries_split() {
    let test = ctx();
    session(&test);
    install_flagship(&test);
    step(&test, 3000);
    let w = world_row(&test);
    assert!(w.wave >= 2, "wave 1 cleared: {}", w.wave);
    let id = spacetimedb::Identity::ZERO;
    let mut splits: Vec<WaveSplit> = test.db.wave_splits().identity().filter(id).collect();
    splits.sort_by_key(|s| s.wave);
    let mut clears: Vec<FeedRow> = test
        .db
        .feed()
        .identity()
        .filter(id)
        .filter(|r| r.kind == "wave_clear")
        .collect();
    clears.sort_by_key(|r| r.id);
    assert_eq!(clears.len(), splits.len(), "one wave-ended event per cleared wave");
    for split in &splits {
        let row = clears
            .iter()
            .find(|r| r.details.starts_with(&format!("wave: {} · split: ", split.wave)))
            .expect("the wave's event");
        assert_eq!(row.actor, 0, "the wave-ended event is the system's");
        let run_start = test.db.runs().id().find(split.run).expect("the run row").run_start_tick;
        let split_s = (split.clear_tick - run_start) as f64 * crate::world::TICK_MS as f64 / 1000.0;
        assert_eq!(
            row.details,
            format!("wave: {} · split: {split_s:.1}", split.wave),
            "the details carry the wave's split"
        );
    }
}

/// The cap and the leak rows are unchanged by the fold key and the budget
/// (027 D11): the leak rows stay one per leaking tick with their facts,
/// and the 256-row cap still drops the oldest rows.
#[test]
fn cap_and_leak_filter_unchanged() {
    let test = ctx();
    session(&test);
    let rows_of = |test: &TestContext, kind: &str| -> Vec<FeedRow> {
        let id = spacetimedb::Identity::ZERO;
        let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
        rows.retain(|r| r.kind == kind);
        rows.sort_by_key(|r| r.id);
        rows
    };
    // The leak rows: the empty field leaks everything — one row per
    // leaking tick, the system's, the count and damage in the details.
    step(&test, 900);
    let leaks = rows_of(&test, "leak");
    assert!(!leaks.is_empty(), "the empty field leaks");
    assert!(leaks.iter().all(|r| r.actor == 0), "the leak rows are the system's");
    assert!(
        leaks.iter().all(|r| r.details.contains("count: ")
            && r.details.contains("damage: ")
            && r.details.contains("health: ")),
        "the leak facts: {:?}",
        leaks.first().map(|r| r.details.clone())
    );
    let mut ticks: Vec<u64> = leaks.iter().map(|r| r.tick).collect();
    ticks.sort_unstable();
    ticks.dedup();
    assert_eq!(ticks.len(), leaks.len(), "one leak row per leaking tick");
    // The cap: flood past 256 rows — four posts per tick, R20's budget —
    // and the oldest drop while the newest stay.
    let budget = crate::content::Content::shared().economy.post_budget_per_tick as usize;
    let post = |test: &TestContext, text: &str| -> Result<(), String> {
        test.with_reducer_tx(TestAuth::internal(), |ctx| post_feed(ctx, PLAYER_CODE.to_owned(), 1, text.to_owned()))
    };
    for i in 0..(FEED_CAP + 44) {
        if i % budget == 0 {
            step(&test, 1);
        }
        post(&test, &format!("prose-{i:03}")).expect("prose accepted");
    }
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<FeedRow> = test.db.feed().identity().filter(id).collect();
    assert_eq!(rows.len(), FEED_CAP, "the cap holds");
    rows.sort_by_key(|r| r.id);
    assert!(rows.iter().all(|r| !r.text.contains("prose-000")), "the oldest dropped");
    assert!(
        rows.last().map(|r| r.text.contains("prose-299")) == Some(true),
        "the newest prose survives"
    );
}

/// P5.4: the public read surface. One catalog table per collection with one
/// row per record whose JSON round-trips to the exact record; the wave row
/// carries the budget, the slots and each slot's ready tick; the tower row
/// is the execution-state row (the framed node and the weapon in force).
/// The plan itself stays behind the private wall (the bindings freeze test
/// scans the generated tree for `wave_plans`/`WavePlan`).
#[test]
fn the_public_surface_carries_the_catalogs_and_the_wave_marks() {
    let test = ctx();
    session(&test);
    // A live sweeper: the execution-state assertions read its fire frame.
    place_one(&test);
    push(&test, programs::SWEEPER).expect("the sweeper stages");
    let id = spacetimedb::Identity::ZERO;
    let c = crate::content::Content::shared();

    // The collections: ids match the records, the JSON round-trips exactly.
    let enemies: Vec<CatalogEnemy> = test.db.catalog_enemies().identity().filter(id).collect();
    assert_eq!(enemies.len(), c.enemies.len());
    for row in &enemies {
        let record = c.enemy(&row.id).expect("the row id is a record id");
        let parsed: crate::content::Enemy = serde_json::from_str(&row.json).expect("enemy json parses");
        assert_eq!(&parsed, record, "the row json is the record");
    }
    let squads: Vec<CatalogSquad> = test.db.catalog_squads().identity().filter(id).collect();
    assert_eq!(squads.len(), c.squads.len());
    for row in &squads {
        let record = c.squads.iter().find(|s| s.id == row.id).expect("squad id");
        let parsed: crate::content::Squad = serde_json::from_str(&row.json).expect("squad json parses");
        assert_eq!(&parsed, record);
    }
    let weapons: Vec<CatalogWeapon> = test.db.catalog_weapons().identity().filter(id).collect();
    assert_eq!(weapons.len(), c.weapons.len());
    for row in &weapons {
        let record = c.weapons.iter().find(|w| w.id == row.id).expect("weapon id");
        let parsed: crate::content::Weapon = serde_json::from_str(&row.json).expect("weapon json parses");
        assert_eq!(&parsed, record);
    }
    let tech: Vec<CatalogTech> = test.db.catalog_tech_tree().identity().filter(id).collect();
    assert_eq!(tech.len(), c.tech_tree.len());
    for row in &tech {
        let record = c.tech_tree.iter().find(|t| t.id == row.id).expect("tech id");
        let parsed: crate::content::TechNode = serde_json::from_str(&row.json).expect("tech json parses");
        assert_eq!(&parsed, record);
    }
    let nodes: Vec<CatalogNode> = test.db.catalog_nodes().identity().filter(id).collect();
    assert_eq!(nodes.len(), c.nodes.len());
    for row in &nodes {
        let record = c.node_def(&row.id).expect("node key");
        let parsed: crate::language::types::NodeDef =
            serde_json::from_str(&row.json).expect("node json parses");
        assert_eq!(&parsed, record);
    }
    // The singletons: one row each, the whole file's record.
    let manifest: Vec<CatalogManifest> = test.db.catalog_manifest().identity().filter(id).collect();
    assert_eq!(manifest.len(), 1);
    let parsed: crate::content::Manifest =
        serde_json::from_str(&manifest[0].json).expect("manifest json parses");
    assert_eq!(&parsed, &c.manifest());
    assert_eq!(manifest[0].id, "manifest");
    let waves: Vec<CatalogWave> = test.db.catalog_waves().identity().filter(id).collect();
    assert_eq!(waves.len(), 1);
    let parsed: crate::content::Waves = serde_json::from_str(&waves[0].json).expect("waves json parses");
    assert_eq!(&parsed, &c.waves);
    let economy: Vec<CatalogEconomy> = test.db.catalog_economy().identity().filter(id).collect();
    assert_eq!(economy.len(), 1);
    let parsed: crate::content::Economy =
        serde_json::from_str(&economy[0].json).expect("economy json parses");
    assert_eq!(&parsed, &c.economy);
    let scorecard: Vec<CatalogScorecard> = test.db.catalog_scorecard().identity().filter(id).collect();
    assert_eq!(scorecard.len(), 1);
    let parsed: crate::content::Scorecard =
        serde_json::from_str(&scorecard[0].json).expect("scorecard json parses");
    assert_eq!(&parsed, &c.scorecard);
    // The boss pool (027 R35): one row per pool entry, keyed by kind.
    let bosses: Vec<crate::tables::CatalogBoss> =
        test.db.catalog_bosses().identity().filter(id).collect();
    assert_eq!(bosses.len(), c.bosses.len());
    for row in &bosses {
        let entry = c
            .bosses
            .iter()
            .find(|b| b.catalog_id() == row.id)
            .expect("the row id is an entry's kind");
        let parsed: crate::content::Boss = serde_json::from_str(&row.json).expect("boss json parses");
        assert_eq!(&parsed, entry);
    }

    // The wave marks: the row reads the data ladder's budget and slots, and
    // each slot's mark derives from the fired prefix — first-readies lifted
    // by every fire's refill. (By tick 2 wave 1 has usually fired its first
    // spawn, so the fired-prefix form is the invariant, not first-readies.)
    step(&test, 2);
    let x = c.cooldown_ticks();
    let first_readies = |slots: u32| -> Vec<u32> {
        (0..slots).map(|s| ((s as u64 * x as u64) / slots as u64) as u32).collect()
    };
    let expected_marks = |slots: u32| -> Vec<u32> {
        let mut expected = first_readies(slots);
        let fired: Vec<crate::tables::WaveSpawn> =
            test.db.wave_spawns().identity().filter(id).collect();
        for spawn in &fired {
            let slot = spawn.slot as usize;
            expected[slot] = expected[slot].max(spawn.tick + x);
        }
        expected
    };
    let ws = test.db.wave_states().identity().find(id).unwrap();
    let (budget, slots) = c.wave_params(world_row(&test).wave);
    assert_eq!(ws.budget, budget, "the row carries the wave's budget");
    assert_eq!(ws.slots, slots, "the row carries the wave's slot count");
    assert_eq!(ws.slot_ready.len() as u32, slots, "one mark per slot");
    assert_eq!(ws.slot_ready, expected_marks(slots), "the marks derive from the fired prefix");

    // A fire moves the spent slot's mark to its refill tick.
    let mut fired: Option<(u32, u32)> = None;
    for _ in 0..200 {
        step(&test, 1);
        let spawns: Vec<crate::tables::WaveSpawn> =
            test.db.wave_spawns().identity().filter(id).collect();
        if let Some(spawn) = spawns.first() {
            fired = Some((spawn.slot, spawn.tick));
            break;
        }
    }
    let (slot, tick) = fired.expect("wave 1 fired within the window");
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert_eq!(
        ws.slot_ready[slot as usize],
        tick + x,
        "the spent slot refills X ticks after its fire"
    );
    assert_eq!(ws.slot_ready, expected_marks(ws.slots), "the marks track every fire");

    // The execution-state row: the framed node and the weapon in force
    // ride the tower row (the boot sweeper's fire frame carries bolt).
    step(&test, 10);
    let m = &tower_rows(&test)[0];
    assert_eq!(m.frame_weapon, "bolt", "the fire frame's weapon in force");
    assert!(!m.frame_node.is_empty(), "the live node id rides the row");

    // Authored data: a reset never touches the catalogs, and a reset world
    // re-reads the wave marks for wave 1.
    reset_world_tx(&test);
    let ws = test.db.wave_states().identity().find(id).unwrap();
    assert_eq!(ws.budget, c.wave_params(1).0);
    assert_eq!(ws.slot_ready, first_readies(c.wave_params(1).1));
    assert_eq!(
        test.db.catalog_enemies().identity().filter(id).count(),
        c.enemies.len(),
        "the catalogs survive the reset"
    );
}

/// P5.5: the refusal vocabulary is covered where the codes are emitted.
/// `E_TOWER_CAP` at placement, `E_POOR` at placement and purchase,
/// `E_NO_TECH` on the purchase path (the retired one-off and unlock ids
/// refuse the same way), `E_MAXED` at the ladder bound, `E_ENERGY` on the
/// load path — and the scan test (`refusal_codes_are_complete`) proves
/// the snapshot's vocabulary covers every literal in the sources, with
/// `KNOWN_CODES` pinned to it on the client
/// (`htd-web/tests/rust-snapshot.test.ts`).
#[test]
fn the_refusal_codes_are_covered_at_their_gates() {
    let test = ctx();
    lobby(&test);
    // E_TOWER_CAP: the player's own cap gates placement (027 D6).
    fund(&test, 1_000_000.0);
    // E_CORE sits on the same path, below the cap gate — probe it while
    // the world is below its cap.
    test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0))
        .expect("within the own cap");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, 0.0))
        .unwrap_err();
    assert!(err.contains("E_CORE"), "{err}");
    for pos in [(0.0, 400.0), (-500.0, 0.0), (-300.0, 300.0), (-500.0, -400.0), (300.0, -400.0)] {
        test.with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, pos.0, pos.1))
            .expect("within the own cap");
    }
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| place_tower(ctx, PLAYER_CODE.to_owned(), 1, -600.0, -300.0))
        .unwrap_err();
    assert!(err.contains("E_TOWER_CAP"), "{err}");
    assert_eq!(tower_rows(&test).len(), 6, "the own cap 6");
    // The session gates (027): E_CODE, E_NO_PLAYER, E_STARTED,
    // E_ROSTER_FULL, E_DUP_NAME, E_RUNNING, E_EMPTY_ROSTER and E_PREGAME
    // carry their own named tests below.
    // E_NO_TECH / E_NOT_LADDER / E_MAXED / E_POOR on the purchase path
    // (027 R29 — the ladders are the only buys).
    fund(&test, 10_000.0);
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "nope".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_NO_TECH"), "{err}");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "grenade2".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_NO_TECH"), "{err}");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "beam".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_NO_TECH"), "{err}");
    fund(&test, 5.0);
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_POOR"), "{err}");
    fund(&test, 10_000.0);
    for _ in 0..4 {
        test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
            buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned())
        })
        .expect("the bounded ladder takes another tier");
    }
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_MAXED"), "{err}");
    // E_ENERGY: the load path's allocation refusal is a row, never an
    // Err. Pregame never steps (R9), so the probe rides a staged
    // reservation: the sweeper's 7 plus GUARD's 29 overcommits the boot
    // cap 30 on the second tower.
    push(&test, programs::SWEEPER).expect("the sweeper stages");
    let second = tower_rows(&test)[1].id;
    push_to(&test, second, programs::GUARD).expect("a refusal is a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_ENERGY"), "{}", refused.text);
    // E_TOO_LARGE sits on the same load path.
    push(&test, &"x".repeat(crate::reducers::MAX_PROGRAM_BYTES + 1)).expect("a refusal is a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_TOO_LARGE"), "{}", refused.text);
}

// ---- the session: the phase machine, the players, the credential (027 P1) ----

/// Join mints in pregame: the id from the counter, the colour by unused
/// palette index, the purse at walletStart, the caps at the manifest
/// bases — and each join lands its own event row (they never fold).
#[test]
fn join_in_pregame_mints_and_events() {
    let test = ctx();
    boot(&test);
    set_code(&test).expect("the code mints");
    join_tx(&test, TEST_CODE, "ada").expect("the first join");
    join_tx(&test, TEST_CODE, "grace").expect("the second join");
    let players = player_rows(&test);
    assert_eq!(players.len(), 2);
    assert_eq!(players[0].id, 1, "ids mint from the counter");
    assert_eq!(players[1].id, 2);
    let palette = &crate::content::Content::shared().player_palette;
    assert_eq!(players[0].palette_index, 0, "the first unused slot");
    assert_eq!(players[1].palette_index, 1, "minting without replacement");
    assert_eq!(players[0].colour, palette[0], "the colour is the data's hue");
    assert_eq!(players[1].colour, palette[1]);
    assert_eq!(players[0].name, "ada");
    let economy = &crate::content::Content::shared().economy;
    assert_eq!(players[0].credits, economy.wallet_start as f64, "the purse seeds at walletStart");
    let manifest = crate::content::Content::shared().manifest();
    assert_eq!(players[0].energy_cap, manifest.energy_cap_base, "the cap seeds at the base");
    assert_eq!(players[0].tower_cap, manifest.tower_cap_base);
    assert_eq!(players[0].energy_tier, 0, "the ladders seed at 0");
    assert_eq!(players[0].tower_tier, 0);
    assert_eq!(players[0].wave_paid, 0.0);
    // Each join is its own event row — they never fold (tick 0 for both).
    let id = spacetimedb::Identity::ZERO;
    let mut joins: Vec<FeedRow> =
        test.db.feed().identity().filter(id).filter(|r| r.kind == "join").collect();
    joins.sort_by_key(|r| r.id);
    assert_eq!(joins.len(), 2, "one event per join");
    assert_eq!(joins[0].text, "ada joined", "{}", joins[0].text);
    assert_eq!(joins[1].text, "grace joined", "{}", joins[1].text);
}

/// Once running, the roster is locked: join refuses (D4/R11).
#[test]
fn join_after_start_refuses() {
    let test = ctx();
    session(&test);
    let err = join_tx(&test, TEST_CODE, "latecomer").unwrap_err();
    assert!(err.contains("E_STARTED"), "{err}");
    assert_eq!(player_rows(&test).len(), 1, "nothing minted");
}

/// The rate table's length is the roster cap (R11): the seventh refuses.
#[test]
fn join_at_cap_refuses() {
    let test = ctx();
    boot(&test);
    set_code(&test).expect("the code mints");
    for name in ["ada", "grace", "linus", "marge", "niklaus", "ole-johan"] {
        join_tx(&test, TEST_CODE, name).unwrap_or_else(|e| panic!("join {name} should land: {e}"));
    }
    assert_eq!(player_rows(&test).len(), 6, "the roster fills");
    let err = join_tx(&test, TEST_CODE, "seventh").unwrap_err();
    assert!(err.contains("E_ROSTER_FULL"), "{err}");
    assert_eq!(player_rows(&test).len(), 6, "the seventh never mints");
}

/// Duplicate names refuse — the door's pick-by-name stays unambiguous
/// (R11).
#[test]
fn join_duplicate_name_refuses() {
    let test = ctx();
    boot(&test);
    set_code(&test).expect("the code mints");
    join_tx(&test, TEST_CODE, "ada").expect("the first ada");
    let err = join_tx(&test, TEST_CODE, "ada").unwrap_err();
    assert!(err.contains("E_DUP_NAME"), "{err}");
    assert_eq!(player_rows(&test).len(), 1);
}

/// start refuses the empty roster (R8): no state change, no schedule.
#[test]
fn start_empty_roster_refuses() {
    let test = ctx();
    boot(&test);
    let err = start_tx(&test).unwrap_err();
    assert!(err.contains("E_EMPTY_ROSTER"), "{err}");
    let w = world_row(&test);
    assert_eq!(w.phase, SessionPhase::Pregame, "still pregame");
    assert_eq!(
        test.db.tick_schedule().identity().filter(spacetimedb::Identity::ZERO).count(),
        0,
        "nothing armed"
    );
}

/// start refuses twice (R8): the second call is a refusal, never a second
/// schedule.
#[test]
fn start_twice_refuses() {
    let test = ctx();
    session(&test);
    let err = start_tx(&test).unwrap_err();
    assert!(err.contains("E_RUNNING"), "{err}");
    assert_eq!(
        test.db.tick_schedule().identity().filter(spacetimedb::Identity::ZERO).count(),
        1,
        "exactly one schedule (R31)"
    );
}

/// start computes and stores the run's rate from the roster via the rate
/// table (R28, D6): one player at 1.0, four at 0.5.
#[test]
fn start_stores_rate() {
    let test = ctx();
    boot(&test);
    set_code(&test).expect("the code mints");
    join_named(&test, "solo").expect("the solo join");
    start_tx(&test).expect("start");
    assert_eq!(world_row(&test).rate, 1.0, "roster 1 → rate index 0");
    assert_eq!(world_row(&test).phase, SessionPhase::Running);

    let four = ctx();
    boot(&four);
    set_code(&four).expect("the code mints");
    for name in ["a", "b", "c", "d"] {
        join_named(&four, name).expect("the join");
    }
    start_tx(&four).expect("start");
    assert_eq!(world_row(&four).rate, 0.5, "roster 4 → rate index 3");
}

/// start arms the tick schedule exactly once (R31); pregame armed nothing.
#[test]
fn start_arms_schedule_once() {
    let test = ctx();
    boot(&test);
    let id = spacetimedb::Identity::ZERO;
    assert_eq!(test.db.tick_schedule().identity().filter(id).count(), 0, "pregame: disarmed");
    set_code(&test).expect("the code mints");
    join_named(&test, "host").expect("the join");
    start_tx(&test).expect("start");
    assert_eq!(test.db.tick_schedule().identity().filter(id).count(), 1, "armed exactly once");
    // The running world steps normally under the one schedule.
    step(&test, 1);
    assert_eq!(test.db.tick_schedule().identity().filter(id).count(), 1);
}

/// The credential (D3): a wrong code refuses every player reducer before
/// any row work, and an unknown player refuses the same way.
#[test]
fn bad_code_and_player_refuse() {
    let test = ctx();
    lobby(&test);
    place_one(&test);
    let wrong_code = "not-the-code".to_owned();
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            place_tower(ctx, wrong_code.clone(), 1, 600.0, 0.0)
        })
        .unwrap_err();
    assert!(err.contains("E_CODE"), "{err}");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            buy_tech(ctx, "also-wrong".to_owned(), 1, "energy2".to_owned())
        })
        .unwrap_err();
    assert!(err.contains("E_CODE"), "{err}");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            post_feed(ctx, PLAYER_CODE.to_owned(), 99, "ghost".to_owned())
        })
        .unwrap_err();
    assert!(err.contains("E_NO_PLAYER"), "{err}");
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            remove_tower(ctx, PLAYER_CODE.to_owned(), 7, 1)
        })
        .unwrap_err();
    assert!(err.contains("E_NO_PLAYER"), "{err}");
    assert_eq!(tower_rows(&test).len(), 1, "the refused place never minted");
    let players = player_rows(&test);
    assert_eq!(players[0].energy_tier, 0, "the refused buy never minted");
    assert_eq!(
        players[0].credits,
        20.0,
        "the refused buy never debited — the placement's 10 is the only spend"
    );
    // The unset code matches nothing: before the host mints, everything
    // refuses E_CODE.
    let fresh = ctx();
    boot(&fresh);
    let err = join_tx(&fresh, "", "early").unwrap_err();
    assert!(err.contains("E_CODE"), "{err}");
}

/// The join code is the oracle's to set (R3): the system token gates the
/// procedure, a re-mint replaces the code, and an empty code refuses.
#[test]
fn set_join_code_via_oracle() {
    let test = ctx();
    boot(&test);
    claim(&test).expect("claim");
    // Wrong token refuses; the row stays empty.
    let mut pctx = test.procedure_context(TestAuth::internal());
    let err =
        crate::oracle::set_join_code(&mut pctx, OTHER_TOKEN.to_owned(), "sneaky".to_owned()).unwrap_err();
    assert!(err.contains("E_BAD_TOKEN"), "{err}");
    assert_eq!(
        test.db.session_secrets().identity().find(spacetimedb::Identity::ZERO).expect("row").code,
        "",
        "the refused call left the code unset"
    );
    // The empty code refuses its own shape.
    let mut pctx = test.procedure_context(TestAuth::internal());
    let err =
        crate::oracle::set_join_code(&mut pctx, SYSTEM_TOKEN.to_owned(), String::new()).unwrap_err();
    assert!(err.contains("E_MALFORMED"), "{err}");
    // The real mint: join accepts.
    let mut pctx = test.procedure_context(TestAuth::internal());
    assert_eq!(
        crate::oracle::set_join_code(&mut pctx, SYSTEM_TOKEN.to_owned(), TEST_CODE.to_owned()).unwrap(),
        "set"
    );
    join_tx(&test, TEST_CODE, "ada").expect("the code opens the door");
    // A re-mint (the leak recovery, R14): the old code dies, the new one
    // works — the rotation is not a session boundary.
    let mut pctx = test.procedure_context(TestAuth::internal());
    crate::oracle::set_join_code(&mut pctx, SYSTEM_TOKEN.to_owned(), "fresh-code".to_owned())
        .expect("the re-mint");
    let err = join_tx(&test, TEST_CODE, "grace").unwrap_err();
    assert!(err.contains("E_CODE"), "the old code is dead: {err}");
    join_tx(&test, "fresh-code", "grace").expect("the new code opens the door");
}

/// reset is a running-state verb (R32): pregame refuses — a pregame reset
/// would be a force-start by another name.
#[test]
fn reset_in_pregame_refuses() {
    let test = ctx();
    lobby(&test);
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            reset_world(ctx, PLAYER_CODE.to_owned(), 1)
        })
        .unwrap_err();
    assert!(err.contains("E_PREGAME"), "{err}");
    assert_eq!(world_row(&test).phase, SessionPhase::Pregame, "still pregame");
}

/// A reset keeps the roster and folds the run: ids, names, colours stay;
/// the purses and tiers reset to the bases; the new run row tags the
/// roster size and the stored rate (R10/R23); run 1's splits stay
/// history; exactly one schedule re-arms (R31).
#[test]
fn reset_keeps_roster_and_folded_runs() {
    let test = ctx();
    boot(&test);
    set_code(&test).expect("the code mints");
    join_named(&test, "ada").expect("the join");
    join_named(&test, "grace").expect("the join");
    start_tx(&test).expect("start");
    assert_eq!(world_row(&test).rate, 0.75, "two players at the table");
    // A run with history: a tower on the field and a cleared wave's split.
    fund(&test, 1_000.0);
    place_one(&test);
    step(&test, 1500);
    assert!(world_row(&test).wave >= 2, "wave 1 cleared: {}", world_row(&test).wave);
    let id = spacetimedb::Identity::ZERO;
    let run1_splits = test.db.wave_splits().identity().filter(id).filter(|s| s.run == 1).count();
    assert!(run1_splits >= 1, "run 1 has splits to fold");
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let mut p = ctx.db.players().id().find(1).unwrap();
        p.credits = 777.0;
        p.energy_tier = 3;
        p.tower_tier = 2;
        p.wave_paid = 12.0;
        ctx.db.players().id().update(p);
        Ok(())
    })
    .unwrap();

    reset_world_tx(&test);

    // The roster stays whole; the purses reset to the bases.
    let players = player_rows(&test);
    assert_eq!(players.len(), 2, "the roster survives");
    assert_eq!(players[0].name, "ada");
    assert_eq!(players[1].name, "grace");
    let manifest = crate::content::Content::shared().manifest();
    assert_eq!(players[0].credits, crate::world::boot_resource(), "the purse resets");
    assert_eq!(players[0].energy_tier, 0, "the tiers reset");
    assert_eq!(players[0].tower_tier, 0);
    assert_eq!(players[0].wave_paid, 0.0);
    assert_eq!(players[0].energy_cap, manifest.energy_cap_base);
    assert_eq!(players[0].tower_cap, manifest.tower_cap_base);
    assert_eq!(tower_rows(&test).len(), 0, "towers wipe");
    // The fold: run 2 carries the roster size and the stored rate; run 1's
    // splits stay as history.
    let run2 = test.db.runs().id().find(2).expect("run 2 row");
    assert_eq!(run2.roster, 2, "the run tags its roster (R23)");
    assert_eq!(run2.rate, 0.75, "the run tags its rate (R23)");
    assert_eq!(
        test.db.wave_splits().identity().filter(id).filter(|s| s.run == 1).count(),
        run1_splits,
        "run 1's splits survive the fold"
    );
    // Still running at wave 1, one schedule.
    assert_eq!(world_row(&test).phase, SessionPhase::Running);
    assert_eq!(world_row(&test).wave, 1);
    assert_eq!(test.db.tick_schedule().identity().filter(id).count(), 1, "R31");
}

/// Pregame is live rows with the tick gated (R9/D4): place, load, buy and
/// post all land against real rows at tick 0 — and start merges nothing;
/// the staged swap waits for the first tick.
#[test]
fn pregame_place_loads_are_live() {
    let test = ctx();
    lobby(&test);
    assert_eq!(world_row(&test).tick_no, 0, "the tick is gated");
    // Place: charged at the act (R9), the purse 30 → 20 (D6).
    place_one(&test);
    assert_eq!(player_rows(&test)[0].credits, 20.0, "the placement charged");
    // Load: stages against the real pool, acceptance row lands.
    push(&test, programs::SWEEPER).expect("the load stages");
    assert_eq!(tower_rows(&test)[0].pending_json, programs::SWEEPER, "staged live");
    assert!(last_row(&test, "load_accepted").is_some(), "the acceptance row");
    // Buy and post: both live in pregame.
    fund(&test, 1_000.0);
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned())
    })
    .expect("the purchase lands");
    test.with_reducer_tx::<_, String>(TestAuth::internal(), |ctx| {
        post_feed(ctx, PLAYER_CODE.to_owned(), 1, "setup chatter".to_owned())
    })
    .expect("the prose lands");
    assert!(last_row(&test, "agent").is_some(), "the prose row");
    assert_eq!(world_row(&test).tick_no, 0, "still no ticks");
    // start merges nothing: the staged swap waits for the first tick.
    start_tx(&test).expect("start");
    let row = &tower_rows(&test)[0];
    assert_eq!(row.program_json, "", "nothing applied at start");
    assert_eq!(row.pending_json, programs::SWEEPER, "the stage survives start");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, programs::SWEEPER, "the first tick applies it");
}

/// Session minting stays off the chain (R33): ids mint sequentially,
/// colours by index, and the hidden seed row never moves across joins.
#[test]
fn mints_never_touch_rng_secrets() {
    let test = ctx();
    boot(&test);
    set_code(&test).expect("the code mints");
    let seed_before = test
        .db
        .rng_secrets()
        .identity()
        .find(spacetimedb::Identity::ZERO)
        .expect("chain row")
        .seed;
    for name in ["ada", "grace", "linus"] {
        join_tx(&test, TEST_CODE, name).expect("the join");
    }
    let players = player_rows(&test);
    let ids: Vec<u32> = players.iter().map(|p| p.id).collect();
    assert_eq!(ids, vec![1, 2, 3], "ids mint sequentially");
    let palette = &crate::content::Content::shared().player_palette;
    for (n, p) in players.iter().enumerate() {
        assert_eq!(p.palette_index, n as u32, "the lowest unused slot");
        assert_eq!(p.colour, palette[n], "the colour is the palette's, by index");
    }
    assert_eq!(
        test.db.rng_secrets().identity().find(spacetimedb::Identity::ZERO).expect("chain row").seed,
        seed_before,
        "the chain never moved"
    );
}








// ---- the ledgers (027 P1: per-player purses, the rate, the planner) ----

/// The two-player lobby, started: ids 1 and 2 (rate 0.75, R28).
fn session_two(test: &TestContext) -> (u32, u32) {
    boot(test);
    set_code(test).expect("the code mints");
    let a = join_named(test, "ada").expect("the first join");
    let b = join_named(test, "grace").expect("the second join");
    start_tx(test).expect("start");
    (a, b)
}

#[test]
fn placement_charges_actor_counts_own_towers() {
    // 027 D6/R12: placement prices the ACTOR's purse and counts the
    // ACTOR's own towers — a second player's first tower costs the base,
    // never the board's count; the own cap gates the act.
    let test = ctx();
    let (_a, _b) = session_two(&test);
    fund(&test, 35.0); // ada's purse
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0)
    })
    .expect("ada's first tower");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, 400.0)
    })
    .expect("ada's second tower");
    let players = player_rows(&test);
    assert_eq!(players[0].credits, 5.0, "10 + 20 debited from ada");
    assert_eq!(players[1].credits, crate::world::boot_resource(), "grace untouched");
    // grace's FIRST tower costs 10 — the count is her own, not the board's.
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 2, -600.0, 0.0)
    })
    .expect("grace's first tower at the base price");
    let players = player_rows(&test);
    assert_eq!(players[1].credits, 20.0, "the base price, counting her own towers");
    assert_eq!(tower_rows(&test).iter().find(|m| m.owner == 2).map(|m| m.placed_cost), Some(10.0));
    // ada is poor now: her third tower (40) refuses on the purse.
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            place_tower(ctx, PLAYER_CODE.to_owned(), 1, -500.0, 0.0)
        })
        .unwrap_err();
    assert!(err.contains("E_POOR"), "{err}");
    // grace can afford the rest and her own cap 6 gates the act.
    fund_as(&test, 2, 1_000.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 2, 0.0, -400.0)
    })
    .expect("grace's second tower");
    for pos in [(-500.0, -400.0), (-300.0, 400.0), (300.0, -400.0), (-300.0, -400.0)] {
        test.with_reducer_tx(TestAuth::internal(), |ctx| {
            place_tower(ctx, PLAYER_CODE.to_owned(), 2, pos.0, pos.1)
        })
        .expect("grace fills her own cap");
    }
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| {
            place_tower(ctx, PLAYER_CODE.to_owned(), 2, 300.0, 300.0)
        })
        .unwrap_err();
    assert!(err.contains("E_TOWER_CAP"), "{err}");
}

#[test]
fn cross_player_act_reowns_and_prices() {
    // 027 R12: a mutating act on another player's Tower re-owns it to the
    // actor and prices the actor; a refusal changes nothing (R16).
    let test = ctx();
    let (_a, _b) = session_two(&test);
    fund(&test, 100.0);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 600.0, 0.0)
    })
    .expect("ada's tower");
    // grace loads into ada's tower: the act re-owns and prices her cap.
    push_to_as(&test, 2, 1, programs::SWEEPER).expect("grace's load lands");
    let row = &tower_rows(&test)[0];
    assert_eq!(row.owner, 2, "the tower re-owned to the actor");
    assert_eq!(row.program_json, "", "staged, not yet live");
    assert!(
        last_row(&test, "load_accepted")
            .expect("the acceptance row")
            .details
            .contains("draw: 7"), "grace's own priced load carries its draw"
    );
    // The refusal path keeps the owner and the running program: GUARD
    // draws 29 over grace's free 30 − 7 — ada still owns the tower.
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, -600.0, 0.0)
    })
    .expect("ada's second tower");
    push_to_as(&test, 2, 2, programs::GUARD).expect("the over-cap load refuses as a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_ENERGY"), "{}", refused.text);
    let row = tower_rows(&test).into_iter().find(|m| m.id == 2).expect("ada's tower");
    assert_eq!(row.owner, 1, "a refused act never re-owns");
    assert!(row.pending_json.is_empty(), "a refused act never stages");
    // grace removes ada's tower: the re-own prices the refund to grace.
    let purse_before = player_rows(&test);
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        remove_tower(ctx, PLAYER_CODE.to_owned(), 2, 1)
    })
    .expect("grace removes ada's tower");
    let players = player_rows(&test);
    assert_eq!(players[0].credits, purse_before[0].credits, "ada is not refunded");
    assert_eq!(players[1].credits, purse_before[1].credits + 10.0, "the refund prices the actor");
}

#[test]
fn remove_refunds_and_deallocates() {
    // 027 R15: removal refunds the placement price IN FULL and
    // deallocates the Tower's energy; remove-and-replace prices the same
    // as the first placement (the count is the player's own).
    let test = ctx();
    session(&test);
    fund(&test, 100.0);
    place_one(&test);
    assert_eq!(player_rows(&test)[0].credits, 90.0, "the placement debited 10");
    push(&test, programs::SWEEPER).expect("the sweeper stages");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, programs::SWEEPER, "live");
    assert_eq!(player_rows(&test)[0].energy_used, 7.0, "the live draw rides the allocation");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        remove_tower(ctx, PLAYER_CODE.to_owned(), 1, 1)
    })
    .expect("the tower removed");
    let players = player_rows(&test);
    assert_eq!(players[0].credits, 100.0, "the full refund landed");
    assert_eq!(players[0].energy_used, 0.0, "the energy deallocated");
    assert_eq!(tower_rows(&test).len(), 0);
    // Replace: the own count is back to 0, so the price is 10 again.
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 0.0, 400.0)
    })
    .expect("the replacement places at the base price");
    assert_eq!(player_rows(&test)[0].credits, 90.0, "remove-and-replace costs nothing net");
}

#[test]
fn overcap_load_refuses_keeps_program() {
    // 027 R16: a load that would overdraw the OWNER's free cap refuses
    // with the over-cap code and leaves the previous program loaded.
    let test = ctx();
    session(&test);
    place_one(&test);
    push(&test, programs::SWEEPER).expect("the sweeper stages");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, programs::SWEEPER, "the sweeper is live");
    // GUARD draws 29 over the free cap 30 − 7: refused, the sweeper keeps
    // running, nothing stages.
    push(&test, programs::GUARD).expect("the refusal is a row");
    let refused = last_row(&test, "load_refused").expect("the refusal row");
    assert!(refused.text.contains("E_ENERGY"), "{}", refused.text);
    let row = &tower_rows(&test)[0];
    assert_eq!(row.program_json, programs::SWEEPER, "the previous program stays loaded");
    assert!(row.pending_json.is_empty(), "nothing staged");
    // The ladder moves the player's own cap; the same load still refuses
    // while the sweeper runs (the live 7 overcommits 36 over 32 — the
    // gate counts the live draw). Remove and re-place, then the raised
    // pool takes GUARD.
    raise_energy_cap(&test, 1); // cap 32
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        remove_tower(ctx, PLAYER_CODE.to_owned(), 1, 1)
    })
    .expect("the sweeper tower removed");
    test.with_reducer_tx(TestAuth::internal(), |ctx| {
        place_tower(ctx, PLAYER_CODE.to_owned(), 1, 200.0, 0.0)
    })
    .expect("a fresh tower placed");
    push(&test, programs::GUARD).expect("the load fits the raised pool");
    assert_eq!(&tower_rows(&test)[0].pending_json, &programs::GUARD, "staged");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, programs::GUARD, "applied at the next tick");
}

#[test]
fn buy_tier_refuses_until_predecessor() {
    // 027 R29: each ladder is a chain — the tier counter is the chain, so
    // tiers only advance in order (the cap climbs one raise per tier), a
    // retired id refuses like any unknown one, and the bound refuses past
    // itself.
    let test = ctx();
    lobby(&test);
    fund(&test, 10_000.0);
    // A retired one-off raise id is gone from the tree — it refuses like
    // any unknown id (027 R22).
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energy3".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_NO_TECH"), "{err}");
    // The ladder walks its chain one tier at a time.
    for tier in 1..=3u32 {
        test.with_reducer_tx(TestAuth::internal(), |ctx| {
            buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "energyTier".to_owned())
        })
        .expect("the next tier buys with its predecessor held");
        let players = player_rows(&test);
        assert_eq!(players[0].energy_tier, tier, "the chain advanced by one");
        assert_eq!(players[0].energy_cap, 30 + 2 * tier, "the cap climbed one raise");
    }
    // The tower ladder's bound: 4 tiers then refuse.
    for _ in 0..4 {
        test.with_reducer_tx(TestAuth::internal(), |ctx| {
            buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned())
        })
        .expect("the bounded ladder takes a tier");
    }
    let err = test
        .with_reducer_tx(TestAuth::internal(), |ctx| buy_tech(ctx, PLAYER_CODE.to_owned(), 1, "towerTier".to_owned()))
        .unwrap_err();
    assert!(err.contains("E_MAXED"), "{err}");
}

#[test]
fn resource_reads_owner_purse() {
    // 027 R25: `value.resource` reads the interpreting Tower's OWNER's
    // credits — two towers, two owners, two purses, one program.
    use crate::language::interpret::Runtime;
    let json = r#"{"version":1,"nodes":[
        {"id":"n1","type":"flow.start","x":0,"y":0},
        {"id":"n2","type":"flow.rotate","x":0,"y":0},
        {"id":"v1","type":"value.resource","x":0,"y":0}
    ],"edges":[
        {"from":{"node":"n1","pin":"next"},"to":{"node":"n2","pin":"in"}},
        {"from":{"node":"v1","pin":"out"},"to":{"node":"n2","pin":"deg"}}
    ]}"#;
    let mut state = SimState::new(
        SimConfig { waves_enabled: false, health_enabled: false },
        expand_key_u64(33),
        "",
    );
    state.players = vec![
        crate::world::SimPlayer { id: 1, credits: 100.0, wave_paid: 0.0, tower_cap: 4 },
        crate::world::SimPlayer { id: 2, credits: 7.0, wave_paid: 0.0, tower_cap: 4 },
    ];
    let prog = crate::world::compiled(json).expect("the purse program compiles");
    let mut rich = Runtime::new(prog.clone(), 200.0, 0.0);
    rich.tower_id = 1;
    let mut poor = Runtime::new(prog, -200.0, 0.0);
    poor.tower_id = 2;
    state.towers = vec![
        crate::world::TowerUnit { id: 1, owner: 1, kills: 0, damage: 0.0, rt: rich },
        crate::world::TowerUnit { id: 2, owner: 2, kills: 0, damage: 0.0, rt: poor },
    ];
    for _ in 0..7 {
        state.step();
    }
    assert_eq!(state.towers[0].rt.heading, 100.0, "the rich owner's purse read");
    assert_eq!(state.towers[1].rt.heading, 7.0, "the poor owner's purse read — same program, own purse");
}

#[test]
fn planner_punishes_narrow_program_in_wide_board() {
    // 027 R24: one narrow program inside a wide board still draws its
    // punish squads — a tag punishes when ANY player's profile triggers
    // it, and the budget stays wave-only.
    use crate::content::{Content, WeaponFamily};
    use crate::world::squad_score;
    let wide = DefenseProfile {
        tower_count: 4,
        families: vec![WeaponFamily::Beam, WeaponFamily::Grenade],
        peak_energy: 24.0,
        tower_cap: 6,
        leaks: 2,
        kills: 20,
        health: 90.0,
        node_types: vec![
            "flow.start".into(),
            "flow.fire".into(),
            "flow.target".into(),
            "flow.move".into(),
        ],
    };
    // The narrow seat: one tower, beam-only, a thin vocabulary.
    let narrow = DefenseProfile {
        tower_count: 1,
        families: vec![WeaponFamily::Beam],
        peak_energy: 7.0,
        tower_cap: 4,
        leaks: 2,
        kills: 20,
        health: 90.0,
        node_types: vec!["flow.start".into(), "flow.fire".into()],
    };
    let content = Content::shared();
    let pincer = content.squads.iter().find(|s| s.id == "pincer").expect("the pincer squad");
    let score = |profiles: &[DefenseProfile]| squad_score(pincer, profiles);
    assert!(
        score(&[wide.clone(), narrow.clone()]) > score(&[wide.clone()]),
        "the narrow profile's Pincer trigger lifts the punish squad: {} vs {}",
        score(&[wide.clone(), narrow.clone()]),
        score(&[wide.clone()])
    );
    // The plans differ: the wide-only board and the wide-plus-narrow board
    // field different squads under the same nonce.
    let candidates: Vec<usize> = (0..content.squads.len()).collect();
    let wide_only = plan_for(5, &candidates, &[wide.clone()], 2026);
    let with_narrow = plan_for(5, &candidates, &[wide.clone(), narrow], 2026);
    assert_ne!(
        wide_only.spawns, with_narrow.spawns,
        "the narrow seat reshapes the plan"
    );
    // The budget is untouched by the roster: both plans buy within
    // wave 5's budget.
    let (budget, _) = content.wave_params(5);
    for plan in [&wide_only, &with_narrow] {
        let cost: u32 = plan.spawns.iter().map(|s| content.squads[s.squad].cost).sum();
        assert!(cost <= budget, "plan cost {cost} over budget {budget}");
    }
}

#[test]
fn tower_counters_attribute_owner() {
    // 027 R27: Towers carry kill and damage counters attributed to the
    // owner — a beam wall and a bolt spinner each credit their own kills;
    // the rows carry the counters and the owner stamp.
    use crate::language::interpret::Runtime;
    let beam_json = r#"{"version":1,"nodes":[
        {"id":"n1","type":"flow.start","x":0,"y":0},
        {"id":"n3","type":"flow.fire","x":0,"y":0},
        {"id":"w1","type":"weapon.beam","x":0,"y":0}
    ],"edges":[
        {"from":{"node":"n1","pin":"next"},"to":{"node":"n3","pin":"in"}},
        {"from":{"node":"w1","pin":"out"},"to":{"node":"n3","pin":"weapon"}}
    ]}"#;
    let bolt_json = r#"{"version":1,"nodes":[
        {"id":"n1","type":"flow.start","x":0,"y":0},
        {"id":"n2","type":"flow.rotate","x":0,"y":0,"fields":{"deg":180}},
        {"id":"n3","type":"flow.fire","x":0,"y":0},
        {"id":"w1","type":"weapon.bullet","x":0,"y":0}
    ],"edges":[
        {"from":{"node":"n1","pin":"next"},"to":{"node":"n2","pin":"in"}},
        {"from":{"node":"n2","pin":"next"},"to":{"node":"n3","pin":"in"}},
        {"from":{"node":"w1","pin":"out"},"to":{"node":"n3","pin":"weapon"}}
    ]}"#;
    let mut state = SimState::new(
        SimConfig { waves_enabled: false, health_enabled: false },
        expand_key_u64(34),
        "",
    );
    state.players = vec![
        crate::world::SimPlayer { id: 1, credits: 0.0, wave_paid: 0.0, tower_cap: 4 },
        crate::world::SimPlayer { id: 2, credits: 0.0, wave_paid: 0.0, tower_cap: 4 },
    ];
    let beam = crate::world::compiled(beam_json).expect("the beam program compiles");
    let bolt = crate::world::compiled(bolt_json).expect("the bolt program compiles");
    let mut beam_rt = Runtime::new(beam, 200.0, 0.0);
    beam_rt.tower_id = 1;
    let mut bolt_rt = Runtime::new(bolt, -200.0, 0.0);
    bolt_rt.tower_id = 2;
    state.towers = vec![
        crate::world::TowerUnit { id: 1, owner: 1, kills: 0, damage: 0.0, rt: beam_rt },
        crate::world::TowerUnit { id: 2, owner: 2, kills: 0, damage: 0.0, rt: bolt_rt },
    ];
    // One stationary body per tower, each at hp 1: the beam kills its
    // target inside its first tick; the bolt walks ~21 ticks westward.
    let chaser = record("chaser");
    for (id, x) in [(9_001u64, 400.0), (9_002, -400.0)] {
        state.enemies.push(crate::world::Enemy {
            id,
            record: chaser,
            x,
            y: 0.0,
            hp: 1.0,
            r: 16.0,
            speed: 0.0,
            spawn_wave: 1,
            elite: false,
            boss: None,
            last_hit_by: 0,
        });
    }
    for _ in 0..40 {
        state.step();
    }
    let beam_tower = state.towers.iter().find(|m| m.id == 1).expect("the beam tower");
    let bolt_tower = state.towers.iter().find(|m| m.id == 2).expect("the bolt tower");
    assert_eq!(state.stats.kills, 2, "both bodies died: {}", state.stats.kills);
    assert!(beam_tower.kills >= 1 && beam_tower.damage >= 1.0, "the beam tower credits its kill: {:?}", beam_tower);
    assert!(bolt_tower.kills >= 1 && bolt_tower.damage >= 1.0, "the bolt tower credits its kill: {:?}", bolt_tower);

    // The rows carry the counters and the owner stamp: a live world's
    // tower row syncs the sim's attribution.
    let test = ctx();
    session(&test);
    place_one(&test);
    let row = &tower_rows(&test)[0];
    assert_eq!(row.owner, 1, "the placement stamps the owner");
    assert_eq!(row.placed_cost, 10.0, "the placement price rides the row");
    assert_eq!(row.kills, 0);
    push(&test, programs::SWEEPER).expect("the sweeper stages");
    step(&test, 1);
    assert_eq!(tower_rows(&test)[0].program_json, programs::SWEEPER);
    step(&test, 1500);
    let row = &tower_rows(&test)[0];
    assert!(
        row.kills > 0 && row.damage > 0.0,
        "the row carries the attributed counters: kills {} damage {}",
        row.kills,
        row.damage
    );
}

// ---- the boss rounds (027 P1: D9, R19, R21, R26, R30, R35) ----

/// A fresh context pinned to a fixed instant: the publish timestamp XORs
/// into the hidden chain key, so the boss waves' nonces — and with them
/// the carrier picks — replay identically run to run.
fn boss_ctx() -> TestContext {
    ctx_at(1_772_000_000_000_000)
}

/// The plan row for `wave`, if one stands.
fn plan_row_for(test: &TestContext, wave: u32) -> Option<WavePlan> {
    let id = spacetimedb::Identity::ZERO;
    test.db.wave_plans().identity().filter(id).find(|p| p.wave == wave)
}

/// Move the run onto `wave`: seed (or hollow) that wave's plan row so the
/// next tick clears it and the boundary plans `wave + 1` with a fresh
/// nonce — the wave-history jump, kept in one place for the boss tests.
fn jump_wave(test: &TestContext, wave: u32) {
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let identity = ctx.database_identity();
        match ctx.db.wave_plans().identity().filter(identity).find(|p| p.wave == wave) {
            Some(mut row) => {
                row.started_at = 0;
                row.spawns = vec![];
                row.fired = 0;
                ctx.db.wave_plans().id().update(row);
            }
            None => {
                ctx.db.wave_plans().insert(WavePlan {
                    id: 0,
                    identity,
                    wave,
                    started_at: 0,
                    nonce: wave as u64,
                    spawns: vec![],
                    boss: false,
                    carriers: vec![],
                    fired: 0,
                });
            }
        }
        let mut w = ctx.db.worlds().identity().find(identity).unwrap();
        w.wave = wave;
        w.highest_wave = w.highest_wave.max(wave);
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
}

/// Step until the world reaches `wave` (bounded — an unheld field leaks
/// its way clear within a wave's schedule plus its walk-in).
fn step_until_wave(test: &TestContext, wave: u32) {
    for _ in 0..4000 {
        if world_row(test).wave >= wave {
            return;
        }
        step(test, 1);
    }
    panic!("the run never reached wave {wave}");
}

/// Step until a carrier body is on the field, and return it (bounded —
/// the wave's carriers fire within the spawn schedule and walk in on
/// their member delays).
fn step_until_carrier(test: &TestContext) -> Enemy {
    let id = spacetimedb::Identity::ZERO;
    for _ in 0..4000 {
        let found: Option<Enemy> = test
            .db
            .enemies()
            .identity()
            .filter(id)
            .find(|e| e.boss.is_some());
        if let Some(carrier) = found {
            return carrier;
        }
        step(test, 1);
    }
    panic!("no carrier walked onto the field");
}

/// The boss_round rows, in id order.
fn boss_round_rows(test: &TestContext) -> Vec<FeedRow> {
    let id = spacetimedb::Identity::ZERO;
    let mut rows: Vec<FeedRow> = test
        .db
        .feed()
        .identity()
        .filter(id)
        .filter(|r| r.kind == "boss_round")
        .collect();
    rows.sort_by_key(|r| r.id);
    rows
}

#[test]
fn boss_flag_on_tenth_wave() {
    let test = boss_ctx();
    session(&test);
    // Wave 9's boundary plans wave 10: the flag lands on the plan row —
    // the enabling datum (D9/R35) — and its public wave-state mirror.
    jump_wave(&test, 9);
    step(&test, 1);
    assert_eq!(world_row(&test).wave, 10);
    let plan = plan_row_for(&test, 10).expect("wave 10 planned");
    assert!(plan.boss, "the plan row carries the boss flag");
    let id = spacetimedb::Identity::ZERO;
    assert!(
        test.db.wave_states().identity().find(id).expect("wave state row").boss,
        "the flag travels on the public wave state for the UI"
    );
    // The announcement names round and wave only (R19): nothing of the
    // modifier — not its kind, not its family, not its tint.
    let event = boss_round_rows(&test).pop().expect("the boss round announced");
    assert_eq!(event.details, "round: 1 · wave: 10");
    assert_eq!(event.text, "boss round 1 · wave 10");
    for leak in ["hp", "armour", "resist", "beam", "#"] {
        assert!(
            !event.text.contains(leak) && !event.details.contains(leak),
            "the plan never leaks the modifier (R19): {leak}"
        );
    }
    // The jumped wave-9 row is plain: the flag rides the cadence only.
    assert!(!plan_row_for(&test, 9).expect("wave 9 row").boss);
    // Crossing the boss wave plans wave 11 plain, and the round stays
    // announced exactly once.
    jump_wave(&test, 10);
    step_until_wave(&test, 11);
    assert!(!plan_row_for(&test, 11).expect("wave 11 planned").boss);
    let rounds = boss_round_rows(&test);
    assert_eq!(rounds.len(), 1, "one announcement per boss round");
    assert_eq!(rounds[0].details, "round: 1 · wave: 10");
}

#[test]
fn carrier_count_rule() {
    let content = crate::content::Content::shared();
    // The count rule is data (D9): one carrier at wave 10, one more every
    // carrier step, capped at six.
    for (wave, want) in
        [(10u32, 1u32), (20, 1), (30, 2), (40, 2), (50, 3), (70, 4), (90, 5), (110, 6), (130, 6)]
    {
        assert_eq!(content.carrier_count(wave, 6), want, "wave {wave}");
    }
    for wave in [1u32, 9, 11, 19, 21, 99] {
        assert_eq!(content.carrier_count(wave, 6), 0, "wave {wave} is off the cadence");
    }
    // The plan's slot count caps the rule.
    assert_eq!(content.carrier_count(110, 3), 3, "never past the plan's slots");
    // And the plans carry exactly the rule's carriers, on the cadence only.
    let candidates: Vec<usize> = (0..content.squads.len()).collect();
    for (wave, want) in [(10u32, 1u32), (30, 2), (50, 3)] {
        let plan = plan_for(wave, &candidates, &[DefenseProfile::default()], 0xABCD);
        assert!(plan.boss, "wave {wave} plans as a boss round");
        assert_eq!(plan.carriers.len() as u32, want, "wave {wave}");
    }
    let plan = plan_for(12, &candidates, &[DefenseProfile::default()], 0xABCD);
    assert!(!plan.boss && plan.carriers.is_empty(), "off the cadence no carrier rides the plan");
}

#[test]
fn nonce_pick_deterministic_per_plan() {
    let content = crate::content::Content::shared();
    let candidates: Vec<usize> = (0..content.squads.len()).collect();
    // The same nonce replays the same carriers — member slots and pool
    // entries (D9: the plan's nonce picks them).
    let a = plan_for(30, &candidates, &[DefenseProfile::default()], 7);
    let b = plan_for(30, &candidates, &[DefenseProfile::default()], 7);
    assert_eq!(a.carriers, b.carriers, "the pick is a pure function of the nonce");
    // Every pick is well-formed: distinct member slots inside the wave's
    // member count, pool indices inside the pool.
    let member_slots = |plan: &SimPlan| -> u32 {
        plan.spawns
            .iter()
            .map(|s| content.squads[s.squad].members.len() as u32)
            .sum()
    };
    let picks: Vec<Vec<(u32, u8)>> = (0u64..40)
        .map(|n| {
            plan_for(30, &candidates, &[DefenseProfile::default()], n)
                .carriers
                .iter()
                .map(|c| (c.member, c.boss))
                .collect()
        })
        .collect();
    for pick in &picks {
        assert_eq!(pick.len(), 2, "wave 30 fields two carriers");
        let mut members: Vec<u32> = pick.iter().map(|c| c.0).collect();
        members.sort();
        members.dedup();
        assert_eq!(members.len(), 2, "carriers ride distinct member slots: {pick:?}");
        for (member, boss) in pick {
            assert!(*member < member_slots(&a), "member slot {member} inside the plan");
            assert!((*boss as usize) < content.bosses.len(), "pool index {boss} inside the pool");
        }
    }
    // And the nonce genuinely re-rolls: not every plan lands the same pick.
    let first = &picks[0];
    assert!(
        picks.iter().any(|p| p != first),
        "a fresh nonce re-rolls the carriers (R30's fresh luck)"
    );
}

#[test]
fn retry_replans_carriers() {
    let test = boss_ctx();
    session(&test);
    jump_wave(&test, 9);
    // A near-dead core: the unheld boss wave leaks it dead mid-round, and
    // the death re-plans the same wave.
    test.with_reducer_tx::<_, ()>(TestAuth::internal(), |ctx| {
        let id = ctx.database_identity();
        let mut w = ctx.db.worlds().identity().find(id).unwrap();
        w.health = 5.0;
        ctx.db.worlds().identity().update(w);
        Ok(())
    })
    .unwrap();
    step(&test, 1);
    let attempt = plan_row_for(&test, 10).expect("wave 10 planned");
    assert_eq!(attempt.carriers.len(), 1, "the count rule holds at wave 10");
    // The retry: a fresh nonce, fresh carriers — a retry is a new plan
    // (R30). The round is not re-announced.
    let restarts = world_row(&test).restarts;
    let mut retry = None;
    for _ in 0..4000 {
        step(&test, 1);
        let w = world_row(&test);
        if w.restarts > restarts {
            assert_eq!(w.wave, 10, "the death restarts the boss wave itself");
            retry = Some(plan_row_for(&test, 10).expect("the retry's plan"));
            break;
        }
    }
    let retry = retry.expect("the core died to the boss wave");
    assert!(retry.boss, "the retry plans a boss round");
    assert_ne!(retry.nonce, attempt.nonce, "the re-plan draws a fresh nonce");
    assert_eq!(retry.carriers.len(), 1, "the count rule holds on the retry");
    assert_ne!(
        retry.carriers, attempt.carriers,
        "the retry re-rolls carrier and modifier (R30's fresh luck)"
    );
    let rounds = boss_round_rows(&test);
    assert_eq!(rounds.len(), 1, "the round is announced once, not per attempt");
    assert_eq!(rounds[0].details, "round: 1 · wave: 10");
}

#[test]
fn hp_armour_resist_apply_at_hit_paths() {
    let content = crate::content::Content::shared();
    let record = content.enemy("chaser").expect("the chaser record");
    // One carrier at a time against one path: the shaped hit is the hp
    // delta, and the tower's damage counter credits the shaped amount
    // (027 R27).
    let carrier = |boss: u8, wave: u32| -> SimState {
        let mut state = SimState::new(SimConfig::live(), expand_key_u64(9), programs::SWEEPER);
        state.enemies.push(crate::world::Enemy {
            id: 1,
            record,
            x: 150.0,
            y: 0.0,
            // A survivable pool: the fixture measures the shaped hit, not
            // the kill.
            hp: 100.0,
            r: 20.0,
            speed: 0.0,
            spawn_wave: wave,
            elite: false,
            boss: Some(boss),
            last_hit_by: 0,
        });
        state
    };
    let hp_idx = content
        .bosses
        .iter()
        .position(|b| b.kind == crate::content::BossKind::Hp).unwrap() as u8;
    let armour_idx = content
        .bosses
        .iter()
        .position(|b| b.kind == crate::content::BossKind::Armour).unwrap() as u8;
    let resist_idx = content
        .bosses
        .iter()
        .position(|b| b.kind == crate::content::BossKind::Resist).unwrap() as u8;
    let tier10 = content.boss_tier(10);

    // hp: no flat, no resist — the full hit lands; the max-health scale is
    // the spawn-walk's read (tint_index_set_and_disjoint pins the row).
    let mut state = carrier(hp_idx, 10);
    state.damage(0, 4.0, crate::content::WeaponFamily::Beam, 1);
    assert_eq!(100.0 - state.enemies[0].hp, 4.0, "the hp carrier takes the full hit");
    assert_eq!(state.towers[0].damage, 4.0);

    // armour at the beam's hit path: the flat subtraction, tier 1.
    let mut state = carrier(armour_idx, 10);
    state.fire_beam(1, 0.0, 0.0, 0.0);
    assert_eq!(
        100.0 - state.enemies[0].hp,
        4.0 - content.bosses[armour_idx as usize].armour(tier10),
        "the beam lands the armour-shaped hit"
    );
    assert_eq!(state.towers[0].damage, 100.0 - state.enemies[0].hp, "the counter credits the shaped amount");

    // armour at the wave cone's hit path (the cone's chip is 1).
    let mut state = carrier(armour_idx, 10);
    state.fire_wave(1, 0.0, 0.0, 0.0);
    assert_eq!(
        100.0 - state.enemies[0].hp,
        1.0 - content.bosses[armour_idx as usize].armour(tier10),
        "the cone lands the armour-shaped chip"
    );

    // armour at the bolt's hit path (the chip is 1): the curve at tier 3
    // (wave 30) eats it whole — the carrier takes zero.
    let mut state = carrier(armour_idx, 30);
    state.damage(0, 1.0, crate::content::WeaponFamily::Bullet, 1);
    assert_eq!(state.enemies[0].hp, 100.0, "the tiered armour eats the bolt");

    // armour at the shell's splash path (grenade, 4): same flat read.
    let mut state = carrier(armour_idx, 10);
    state.damage(0, 4.0, crate::content::WeaponFamily::Grenade, 1);
    assert_eq!(
        100.0 - state.enemies[0].hp,
        4.0 - content.bosses[armour_idx as usize].armour(tier10),
        "the splash lands the armour-shaped hit"
    );

    // resist at the named family's hit path: beam lands 80% at tier 1
    // (the /100 curve read rounds — compare within an epsilon).
    let mut state = carrier(resist_idx, 10);
    state.fire_beam(1, 0.0, 0.0, 0.0);
    let want = 4.0 * (1.0 - content.bosses[resist_idx as usize].resist_pct(tier10) / 100.0);
    assert!(
        ((100.0 - state.enemies[0].hp) - want).abs() < 1e-9,
        "the resisted beam lands its reduced share: {} vs {}",
        100.0 - state.enemies[0].hp,
        want
    );
    // The cone is not the resisted family: full chip.
    let mut state = carrier(resist_idx, 10);
    state.fire_wave(1, 0.0, 0.0, 0.0);
    assert_eq!(100.0 - state.enemies[0].hp, 1.0, "the unresisted family passes whole");

    // A plain body passes every hit whole.
    let mut state = SimState::new(SimConfig::live(), expand_key_u64(9), programs::SWEEPER);
    state.enemies.push(crate::world::Enemy {
        id: 1,
        record,
        x: 150.0,
        y: 0.0,
        hp: 100.0,
        r: 20.0,
        speed: 0.0,
        spawn_wave: 10,
        elite: false,
        boss: None,
        last_hit_by: 0,
    });
    state.fire_beam(1, 0.0, 0.0, 0.0);
    assert_eq!(100.0 - state.enemies[0].hp, 4.0, "a plain body takes the full hit");
}

#[test]
fn magnitudes_scale_with_wave() {
    let content = crate::content::Content::shared();
    // The tier math (R21: the curve is a curve of the wave, tier 1 at the
    // first boss wave).
    assert_eq!(content.boss_tier(10), 1);
    assert_eq!(content.boss_tier(30), 3);
    assert_eq!(content.boss_tier(110), 11);
    assert_eq!(content.boss_tier(12), 0, "off the cadence there is no tier");
    let kind = |k: crate::content::BossKind| -> &crate::content::Boss {
        content.bosses.iter().find(|b| b.kind == k).expect("one entry per kind")
    };
    let hp = kind(crate::content::BossKind::Hp);
    let armour = kind(crate::content::BossKind::Armour);
    let resist = kind(crate::content::BossKind::Resist);
    assert_eq!(resist.family, Some(crate::content::WeaponFamily::Beam));
    // hp: a percentage of the carrier's own max, growing with the tier.
    assert_eq!(hp.hp_multiplier(1), 1.5);
    assert_eq!(hp.hp_multiplier(3), 1.7);
    assert_eq!(hp.hp_multiplier(11), 2.5);
    // armour: flat, growing. resist: a percentage, growing.
    assert_eq!(armour.armour(1), 0.5);
    assert_eq!(armour.armour(3), 1.0);
    assert_eq!(armour.armour(5), 1.5);
    assert_eq!(resist.resist_pct(1), 20.0);
    assert_eq!(resist.resist_pct(3), 30.0);
    assert_eq!(resist.resist_pct(5), 40.0);
    assert!(hp.hp_multiplier(1) < hp.hp_multiplier(3) && hp.hp_multiplier(3) < hp.hp_multiplier(11));
    assert!(armour.armour(1) < armour.armour(3) && armour.armour(3) < armour.armour(5));
    assert!(resist.resist_pct(1) < resist.resist_pct(3) && resist.resist_pct(3) < resist.resist_pct(5));
    // And the applied reads move with the wave: the same armour carrier
    // eats a tier-1 bolt by half and a tier-3 bolt whole.
    let record = content.enemy("chaser").expect("the chaser record");
    let armour_idx = content.bosses.iter().position(|b| b.kind == crate::content::BossKind::Armour).unwrap() as u8;
    let bitten = |wave: u32| -> f64 {
        let mut state = SimState::new(SimConfig::live(), expand_key_u64(9), programs::SWEEPER);
        state.enemies.push(crate::world::Enemy {
            id: 1,
            record,
            x: 150.0,
            y: 0.0,
            hp: record.hp,
            r: 20.0,
            speed: 0.0,
            spawn_wave: wave,
            elite: false,
            boss: Some(armour_idx),
            last_hit_by: 0,
        });
        state.damage(0, 1.0, crate::content::WeaponFamily::Bullet, 1);
        record.hp - state.enemies[0].hp
    };
    assert_eq!(bitten(10), 0.5, "tier 1: the bolt still chips");
    assert_eq!(bitten(30), 0.0, "tier 3: the curve eats the bolt whole");
    assert!(bitten(10) > bitten(30), "the carrier hardens as the wave climbs");
}

#[test]
fn tint_index_set_and_disjoint() {
    let content = crate::content::Content::shared();
    // The tints are a disjoint data set (R17/R34): three distinct #rrggbb
    // hues, outside the player palette and outside the reserved chrome
    // hues (amber, sage, ivory — the watch's shell colours).
    let chrome = ["#e0a24a", "#c37f32", "#7d5228", "#a8c288", "#f2e4cf"];
    let mut tints: Vec<&str> = content.bosses.iter().map(|b| b.tint.as_str()).collect();
    tints.sort();
    tints.dedup();
    assert_eq!(tints.len(), 3, "the pool carries three distinct tints");
    for tint in &tints {
        let bytes = tint.as_bytes();
        assert!(
            bytes.len() == 7 && bytes[0] == b'#' && bytes[1..].iter().all(|b| b.is_ascii_hexdigit()),
            "tint {tint} is #rrggbb"
        );
        assert!(
            !content.player_palette.iter().any(|hue| hue == tint),
            "tint {tint} never reads as a player colour (R17)"
        );
        assert!(!chrome.contains(tint), "tint {tint} never reads as chrome (R34)");
    }
    // The enemy row carries the pool index (R35), and a live carrier's
    // index resolves inside the pool against its spawn wave.
    let test = boss_ctx();
    session(&test);
    jump_wave(&test, 9);
    step(&test, 1);
    let carrier = step_until_carrier(&test);
    let idx = carrier.boss.expect("the carrier rides the pool") as usize;
    let entry = &content.bosses[idx];
    let record = content.enemy(&carrier.kind).expect("the carrier's record");
    let want = record.hp * entry.hp_multiplier(content.boss_tier(carrier.spawn_wave));
    assert_eq!(carrier.hp, want, "the carrier walked in at its curve-scaled max");
    assert_eq!(
        content.boss_round(carrier.spawn_wave),
        1,
        "the carrier fields in the first boss round"
    );
}

#[test]
fn scorecard_green_after_rebaseline() {
    // R26: the harness re-ran under armour and resist — every row crosses
    // the first boss round (assert_pins pins the crossing) and the
    // contrast guards hold every situation against the re-baselined
    // outcomes.
    let rows = crate::scorecard::all_rows();
    crate::scorecard::assert_pins(&rows);
}
