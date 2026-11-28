//! Language tests: a port of `prototype/tests/{interpreter,validate}.test.ts`
//! plus the 002 additions (refusal codes, checked math, move, init latch,
//! target selection). Deterministic, in-process, no DB.

use super::compile::{compile, compile_program};
use super::interpret::{DECIDE_TIMEOUT_TICKS, Runtime, current_node, decision_digest, hot_swap, tick_runtime};
use super::types::{FieldValue, Host, WorldReader, CompiledProgram, DecisionAnswer, DecisionKind, DecisionRequest, NUM_CAP};
use crate::programs;
use crate::language::types::{EdgeJson, NodeJson, PinRef, ProgramJson};
use std::collections::HashMap;

// ---- helpers ----

fn n(id: &str, type_: &str, fields: &[(&str, i64)]) -> NodeJson {
    let mut f = HashMap::new();
    for (k, v) in fields {
        f.insert(k.to_string(), FieldValue::Num(*v as f64));
    }
    NodeJson { id: id.into(), type_: type_.into(), x: 0.0, y: 0.0, fields: f }
}

fn s_field(node: &mut NodeJson, key: &str, value: &str) {
    node.fields.insert(key.to_string(), FieldValue::Str(value.to_string()));
}

fn nb(id: &str, type_: &str, fields: &[(&str, bool)]) -> NodeJson {
    let mut f = HashMap::new();
    for (k, v) in fields {
        f.insert(k.to_string(), FieldValue::Bool(*v));
    }
    NodeJson { id: id.into(), type_: type_.into(), x: 0.0, y: 0.0, fields: f }
}

fn e(from: &str, fpin: &str, to: &str, tpin: &str) -> EdgeJson {
    EdgeJson {
        from: PinRef { node: from.into(), pin: fpin.into() },
        to: PinRef { node: to.into(), pin: tpin.into() },
    }
}

fn prog_json(nodes: Vec<NodeJson>, edges: Vec<EdgeJson>) -> String {
    let p = ProgramJson { version: 1, nodes, edges };
    serde_json::to_string(&p).unwrap()
}

fn compile_ok(json: &str) -> CompiledProgram {
    match compile(json) {
        Ok(p) => p,
        Err(errors) => panic!(
            "program should compile: {}",
            errors.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ")
        ),
    }
}

fn codes(json: &str) -> Vec<&'static str> {
    match compile(json) {
        Ok(_) => vec![],
        Err(errors) => errors.iter().map(|e| e.code).collect(),
    }
}

/// The test readers' fixed digest salt (006 R3): every digest assertion
/// re-derives through the same constant, so the tests pin the shape, not a
/// literal hash.
const TEST_SALT: [u8; 32] = [0xA5; 32];

/// Port of the prototype's test reader.
struct TestReader {
    heading: f64,
    bearing: f64,
    distance: f64,
    count: f64,
    tick: f64,
    resource: f64,
    /// The selected enemy's tag read (016 D6); the default reader has no
    /// target in range, so the read is false (016 D8's no-target rule).
    tag_present: bool,
    /// Decide answers awaiting their frames (006 P4): `decision_answer`
    /// pops one — consumption semantics identical to the live reader.
    answers: HashMap<String, DecisionAnswer>,
    /// Digests this reader handed out (consumption receipts for tests).
    taken: Vec<String>,
}

impl Default for TestReader {
    fn default() -> Self {
        TestReader {
            heading: 0.0,
            bearing: 90.0,
            distance: 100.0,
            count: 2.0,
            tick: 5.0,
            resource: 12.0,
            tag_present: false,
            answers: HashMap::new(),
            taken: Vec::new(),
        }
    }
}

impl WorldReader for TestReader {
    fn heading(&self) -> f64 {
        self.heading
    }
    fn bearing(&self) -> f64 {
        self.bearing
    }
    fn lead_bearing(&mut self, _weapon: &crate::content::Weapon) -> f64 {
        self.bearing + 5.0
    }
    fn distance(&mut self) -> f64 {
        self.distance
    }
    fn target_tag(&self, _tag: crate::language::types::Tag) -> bool {
        self.tag_present
    }
    fn count(&self) -> f64 {
        self.count
    }
    fn tick(&self) -> f64 {
        self.tick
    }
    fn resource(&self) -> f64 {
        self.resource
    }
    fn random(&mut self, min: f64, max: f64) -> f64 {
        (min + max) / 2.0
    }
    fn decision_answer(&mut self, digest: &str) -> Option<DecisionAnswer> {
        let answer = self.answers.remove(digest)?;
        self.taken.push(digest.to_owned());
        Some(answer)
    }

    fn digest_salt(&self) -> [u8; 32] {
        TEST_SALT
    }
}

#[derive(Default)]
struct Recorder {
    fired: Vec<(&'static str, f64)>,
    /// Queued decide requests in capture order (006 P4).
    pends: Vec<DecisionRequest>,
    /// Fallback answers drawn on decide timeouts (digest, answer).
    fallbacks: Vec<(String, DecisionAnswer)>,
    degraded: bool,
}

impl Host for Recorder {
    fn spawn(&mut self, weapon: &'static str, heading_deg: f64) {
        self.fired.push((weapon, heading_deg));
    }
    fn pend_decision(&mut self, request: DecisionRequest) {
        self.pends.push(request);
    }
    fn fallback_decision(&mut self, digest: String, answer: DecisionAnswer) {
        self.fallbacks.push((digest, answer));
        self.degraded = true;
    }
}

fn tick_n(rt: &mut Runtime, k: usize, world: &mut TestReader, host: &mut Recorder) {
    for _ in 0..k {
        tick_runtime(rt, world, host);
    }
}

// ---- interpreter ----

#[test]
fn enters_the_first_node_on_the_first_tick() {
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("r", "flow.rotate", &[("deg", 90)])],
        vec![e("s", "next", "r", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 1, &mut TestReader::default(), &mut Recorder::default());
    let f = rt.frame.as_ref().unwrap();
    assert_eq!(f.node_id, "r");
    assert_eq!(f.ticks_left, 6);
    assert_eq!(rt.heading, 0.0);
}

#[test]
fn applies_rotate_after_its_tick_cost() {
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("r", "flow.rotate", &[("deg", 90)])],
        vec![e("s", "next", "r", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 6, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(rt.heading, 0.0, "still turning");
    tick_n(&mut rt, 1, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(rt.heading, 90.0);
    assert!(rt.frame.is_none());
    assert!(rt.restarting);
}

#[test]
fn blocks_wait_then_proceeds() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("w", "flow.wait", &[("t", 3)]),
            n("r", "flow.rotate", &[("deg", 180)]),
        ],
        vec![e("s", "next", "w", "in"), e("w", "next", "r", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 3, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(current_node(&rt), "w");
    tick_n(&mut rt, 1, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(current_node(&rt), "r");
    assert_eq!(rt.frame.as_ref().unwrap().ticks_left, 6);
}

#[test]
fn routes_if_by_its_condition() {
    let body = |cond: bool| {
        prog_json(
            vec![
                n("s", "flow.start", &[]),
                nb("i", "flow.if", &[("cond", cond)]),
                n("a", "flow.rotate", &[("deg", 10)]),
                n("b", "flow.rotate", &[("deg", 20)]),
            ],
            vec![
                e("s", "next", "i", "in"),
                e("i", "true", "a", "in"),
                e("i", "false", "b", "in"),
            ],
        )
    };
    let mut t = Runtime::new(compile_ok(&body(true)), 0.0, 0.0);
    tick_n(&mut t, 2, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(current_node(&t), "a");
    let mut f = Runtime::new(compile_ok(&body(false)), 0.0, 0.0);
    tick_n(&mut f, 2, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(current_node(&f), "b");
}

#[test]
fn idles_one_tick_at_a_dead_end_then_restarts() {
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("w", "flow.wait", &[("t", 1)])],
        vec![e("s", "next", "w", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 1, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(current_node(&rt), "w");
    tick_n(&mut rt, 1, &mut TestReader::default(), &mut Recorder::default());
    assert!(rt.frame.is_none());
    assert!(rt.restarting);
    tick_n(&mut rt, 1, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(current_node(&rt), "w");
    assert!(!rt.restarting);
}

#[test]
fn lets_both_if_branches_converge() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            nb("i", "flow.if", &[("cond", false)]),
            n("r1", "flow.rotate", &[("deg", 1)]),
            n("r2", "flow.rotate", &[("deg", 2)]),
            n("w", "flow.wait", &[("t", 2)]),
        ],
        vec![
            e("s", "next", "i", "in"),
            e("i", "true", "r1", "in"),
            e("i", "false", "r2", "in"),
            e("r1", "next", "w", "in"),
            e("r2", "next", "w", "in"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 8, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(current_node(&rt), "w");
    assert_eq!(rt.frame.as_ref().unwrap().ticks_left, 2);
}

#[test]
fn resource_reads_the_owner_purse_under_two_owners() {
    // 027 R25: `value.resource` scopes to the interpreting tower's owner's
    // purse. At the language boundary the reader supplies the purse — the
    // same node wired into a rotate reads each owner's purse as the turn's
    // degrees; the live owner scoping is TowerReader's (the sim test
    // `resource-reads-owner-purse` proves the two-owner wiring end to end).
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("r", "flow.rotate", &[]), n("v", "value.resource", &[])],
        vec![e("s", "next", "r", "in"), e("v", "out", "r", "deg")],
    );
    let mut rich = TestReader::default();
    rich.resource = 100.0;
    let mut poor = TestReader::default();
    poor.resource = 7.0;
    let mut rich_rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rich_rt, 7, &mut rich, &mut Recorder::default());
    assert_eq!(rich_rt.heading, 100.0, "the rich owner's purse read");
    let mut poor_rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut poor_rt, 7, &mut poor, &mut Recorder::default());
    assert_eq!(poor_rt.heading, 7.0, "the poor owner's purse read");
}

#[test]
fn evaluates_wired_value_graphs() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("c1", "value.constant", &[("value", 90)]),
            n("c2", "value.constant", &[("value", 30)]),
            n("sub", "value.sub", &[]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("sub", "out", "r", "deg"),
            e("c1", "out", "sub", "a"),
            e("c2", "out", "sub", "b"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 7, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(rt.heading, 60.0);
}

#[test]
fn reads_world_values_aiming_at_the_bearing() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("b", "value.bearing", &[]),
            n("h", "value.heading", &[]),
            n("sub", "value.sub", &[]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("sub", "out", "r", "deg"),
            e("b", "out", "sub", "a"),
            e("h", "out", "sub", "b"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut world = TestReader { bearing: 200.0, heading: 20.0, ..TestReader::default() };
    tick_n(&mut rt, 7, &mut world, &mut Recorder::default());
    assert_eq!(rt.heading, 180.0, "rotate(200 − 20)");
}

#[test]
fn fires_the_wired_weapon_along_the_current_heading() {
    // 016 D3: fire takes a weapon input — the descriptor node rides the
    // wire; the field that named the projectile retired.
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[("deg", 90)]),
            n("f", "flow.fire", &[]),
            n("w", "weapon.grenade", &[]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("r", "next", "f", "in"),
            e("w", "out", "f", "weapon"),
        ],
    );
    let mut host = Recorder::default();
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 11, &mut TestReader::default(), &mut host);
    assert_eq!(host.fired, vec![("shell", 90.0)], "the grenade descriptor is the shell record");
}

#[test]
fn runs_the_spinner_example_forever_without_error() {
    let mut rt = Runtime::new(compile_ok(programs::SPINNER), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    for _ in 0..500 {
        tick_runtime(&mut rt, &mut world, &mut host);
    }
    assert!(host.fired.len() > 10);
    assert!(rt.error.is_none());
}

#[test]
fn checked_math_never_poisons_a_frame() {
    // Overflow clamps to ±CAP instead of going infinite.
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("c", "value.constant", &[("value", 1_000_000_000_000_000_000)]),
            n("m", "value.mul", &[]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("m", "out", "r", "deg"),
            e("c", "out", "m", "a"),
            e("c", "out", "m", "b"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 7, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(rt.heading, NUM_CAP % 360.0, "1e18 × 1e18 clamps to NUM_CAP before wrap");
    assert!(rt.error.is_none());
}

#[test]
fn wired_zero_divisor_clamps_to_zero_at_runtime() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("c", "value.constant", &[("value", 100)]),
            n("z", "value.constant", &[("value", 0)]),
            n("d", "value.div", &[]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("d", "out", "r", "deg"),
            e("c", "out", "d", "a"),
            e("z", "out", "d", "b"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 7, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(rt.heading, 0.0, "runtime ÷0 → 0, not NaN");
}

#[test]
fn move_flies_to_its_target_and_completes() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("m", "flow.move", &[("x", -300), ("y", 0)]),
        ],
        vec![e("s", "next", "m", "in")],
    );
    let mut host = Recorder::default();
    let mut rt = Runtime::new(compile_ok(&json), 200.0, 0.0);
    let mut world = TestReader::default();
    // 500 units at 2/tick = 250 flight ticks (plus entry overhead).
    tick_n(&mut rt, 252, &mut world, &mut host);
    assert_eq!(rt.x, -300.0);
    assert_eq!(rt.y, 0.0);
    // Flight completes; the wave-scaled charge is dead text (027 R15).
    assert_eq!(rt.heading, 0.0);
}

#[test]
fn move_clamps_its_destination_into_the_arena() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("m", "flow.move", &[("x", 5000), ("y", 0)]),
        ],
        vec![e("s", "next", "m", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 200.0, 0.0);
    let mut world = TestReader::default();
    // Destination clamps to the rim pad: (760, 0); 560 units = 280 ticks.
    tick_n(&mut rt, 282, &mut world, &mut Recorder::default());
    assert!((rt.x - 760.0).abs() < 1e-9);
}

#[test]
fn target_node_sets_the_tower_target_mode() {
    let mut tg = n("t", "flow.target", &[]);
    s_field(&mut tg, "mode", "strongest");
    let json = prog_json(
        vec![n("s", "flow.start", &[]), tg],
        vec![e("s", "next", "t", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 3, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(rt.target_mode, "strongest");
}

// ---- hot swap ----

fn base_a() -> String {
    prog_json(
        vec![n("s", "flow.start", &[]), n("w", "flow.wait", &[("t", 5)])],
        vec![e("s", "next", "w", "in")],
    )
}

#[test]
fn carries_the_in_flight_frame_when_the_node_survives() {
    let b = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("w", "flow.wait", &[("t", 9)]),
            n("r", "flow.rotate", &[("deg", 45)]),
        ],
        vec![e("s", "next", "w", "in"), e("w", "next", "r", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&base_a()), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_runtime(&mut rt, &mut world, &mut host); // w begins, 5 ticks left
    hot_swap(&mut rt, compile_ok(&b));
    tick_runtime(&mut rt, &mut world, &mut host); // swap applies this tick
    let f = rt.frame.as_ref().unwrap();
    assert_eq!(f.node_id, "w");
    assert_eq!(f.ticks_left, 4, "kept counting down, did not restart");
    tick_n(&mut rt, 4, &mut world, &mut host);
    assert_eq!(current_node(&rt), "r", "completed wait, flowed into the new node");
}

#[test]
fn resets_to_start_when_the_current_node_is_gone() {
    let b = prog_json(
        vec![n("s2", "flow.start", &[]), n("w2", "flow.wait", &[("t", 5)])],
        vec![e("s2", "next", "w2", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&base_a()), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_runtime(&mut rt, &mut world, &mut host);
    hot_swap(&mut rt, compile_ok(&b));
    tick_runtime(&mut rt, &mut world, &mut host);
    assert_eq!(current_node(&rt), "w2");
    assert_eq!(rt.frame.as_ref().unwrap().ticks_left, 5, "fresh entry, not carried");
}

#[test]
fn resets_to_start_when_the_id_now_names_a_different_type() {
    let b = prog_json(
        vec![n("s", "flow.start", &[]), n("w", "flow.rotate", &[("deg", 10)])],
        vec![e("s", "next", "w", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&base_a()), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_runtime(&mut rt, &mut world, &mut host);
    hot_swap(&mut rt, compile_ok(&b));
    tick_runtime(&mut rt, &mut world, &mut host);
    assert_eq!(current_node(&rt), "w");
    assert_eq!(rt.frame.as_ref().unwrap().ticks_left, 6, "rotate cost, not the carried wait countdown");
}

// ---- init latch ----

fn latch_program(deg: i64) -> String {
    prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("i", "flow.init", &[]),
            n("r", "flow.rotate", &[("deg", deg)]),
        ],
        vec![e("s", "next", "i", "in"), e("i", "next", "r", "in")],
    )
}

#[test]
fn init_latch_fires_once_per_load() {
    let mut rt = Runtime::new(compile_ok(&latch_program(90)), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    // t1-2: start → init; t3-8: rotate; t9: start → init again; t10: init → after (dead end).
    tick_n(&mut rt, 30, &mut world, &mut host);
    assert_eq!(rt.heading, 90.0, "init fired exactly once across the dead-end loop");
    assert!(rt.latch.contains("i"));
}

#[test]
fn init_latch_survives_frame_carry() {
    // Same node ids in the replacement: the frame carries in the init node.
    let mut rt = Runtime::new(compile_ok(&latch_program(90)), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_n(&mut rt, 3, &mut world, &mut host); // start, init, rotate begin
    assert_eq!(current_node(&rt), "r");
    hot_swap(&mut rt, compile_ok(&latch_program(45)));
    tick_n(&mut rt, 20, &mut world, &mut host);
    assert_eq!(rt.heading, 90.0, "carried load: latch survives, rotate 45 never runs");
    assert!(rt.latch.contains("i"));
}

#[test]
fn init_latch_resets_on_structural_restart() {
    let replacement = prog_json(
        vec![
            n("s2", "flow.start", &[]),
            n("i2", "flow.init", &[]),
            n("r2", "flow.rotate", &[("deg", 45)]),
        ],
        vec![e("s2", "next", "i2", "in"), e("i2", "next", "r2", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&latch_program(90)), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_n(&mut rt, 3, &mut world, &mut host);
    hot_swap(&mut rt, compile_ok(&replacement));
    tick_n(&mut rt, 30, &mut world, &mut host);
    assert_eq!(rt.heading, 45.0, "fresh load: latch cleared, init fired again");
    assert!(rt.latch.contains("i2"));
}

// ---- validation ----

#[test]
fn accepts_the_shipped_examples() {
    for (name, json) in [
        ("guard", programs::GUARD),
        ("sentry", programs::SENTRY),
        ("hunter", programs::HUNTER),
        ("sweeper", programs::SWEEPER),
        ("spinner", programs::SPINNER),
        ("relocate", programs::RELOCATE),
    ] {
        let p = compile_ok(json);
        assert_eq!(p.start_id, "n1", "{name} starts at n1");
    }
}

#[test]
fn rejects_a_program_without_exactly_one_start() {
    let none = prog_json(vec![n("a", "flow.rotate", &[("deg", 1)])], vec![]);
    assert_eq!(codes(&none), vec!["E_START_COUNT"]);
    let two = prog_json(
        vec![n("s1", "flow.start", &[]), n("s2", "flow.start", &[])],
        vec![],
    );
    assert_eq!(codes(&two), vec!["E_START_COUNT"]);
}

#[test]
fn rejects_pin_kind_mismatches() {
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("r", "flow.rotate", &[])],
        vec![e("s", "next", "r", "deg")],
    );
    assert_eq!(codes(&json), vec!["E_KIND_MISMATCH"]);
}

#[test]
fn rejects_exec_pins_with_more_than_one_outgoing_wire() {
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("r1", "flow.rotate", &[]), n("r2", "flow.rotate", &[])],
        vec![e("s", "next", "r1", "in"), e("s", "next", "r2", "in")],
    );
    assert_eq!(codes(&json), vec!["E_MULTI_OUT"]);
}

#[test]
fn rejects_value_inputs_with_more_than_one_incoming_wire() {
    let json = prog_json(
        vec![
            n("c1", "value.constant", &[("value", 1)]),
            n("c2", "value.constant", &[("value", 2)]),
            n("add", "value.add", &[]),
        ],
        vec![e("c1", "out", "add", "a"), e("c2", "out", "add", "a")],
    );
    assert!(codes(&json).contains(&"E_MULTI_IN"), "{:?}", codes(&json));
}

#[test]
fn rejects_value_graph_cycles() {
    let json = prog_json(
        vec![n("not", "value.not", &[]), n("and", "value.and", &[])],
        vec![e("not", "out", "and", "a"), e("and", "out", "not", "a")],
    );
    assert!(codes(&json).contains(&"E_CYCLE"), "{:?}", codes(&json));
}

#[test]
fn rejects_exec_self_loops() {
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("r", "flow.rotate", &[])],
        vec![e("s", "next", "r", "in"), e("r", "next", "r", "in")],
    );
    assert_eq!(codes(&json), vec!["E_SELF_LOOP"]);
}

#[test]
fn rejects_unknown_node_types_and_bad_pins() {
    let unknown = prog_json(vec![n("x", "flow.laser", &[])], vec![]);
    assert_eq!(codes(&unknown), vec!["E_UNKNOWN_NODE", "E_START_COUNT"]);
    let bad_pin = prog_json(
        vec![n("s", "flow.start", &[]), n("r", "flow.rotate", &[])],
        vec![e("s", "next", "r", "nope")],
    );
    assert_eq!(codes(&bad_pin), vec!["E_BAD_PIN"]);
    let missing = prog_json(
        vec![n("s", "flow.start", &[])],
        vec![e("s", "next", "ghost", "in")],
    );
    assert_eq!(codes(&missing), vec!["E_BAD_PIN"]);
}

#[test]
fn rejects_malformed_payloads_and_wrong_versions() {
    assert_eq!(codes("{oops"), vec!["E_MALFORMED"]);
    assert_eq!(
        codes(r#"{"version":2,"nodes":[],"edges":[]}"#),
        vec!["E_VERSION"]
    );
}

#[test]
fn rejects_oversized_programs() {
    let nodes: Vec<NodeJson> = (0..257).map(|i| n(&format!("x{i}"), "flow.rotate", &[])).collect();
    let json = prog_json(nodes, vec![]);
    assert_eq!(codes(&json), vec!["E_TOO_LARGE"]);
    let at_cap: Vec<NodeJson> = (0..256).map(|i| n(&format!("x{i}"), "flow.rotate", &[])).collect();
    assert!(codes(&prog_json(at_cap, vec![])).contains(&"E_START_COUNT"), "256 nodes parse, start check still applies");
}

#[test]
fn rejects_duplicate_ids_and_bad_fields() {
    let dup = prog_json(
        vec![n("s", "flow.start", &[]), n("s", "flow.rotate", &[])],
        vec![],
    );
    assert!(codes(&dup).contains(&"E_DUP_ID"), "{:?}", codes(&dup));
    let mut bad_enum = n("t", "flow.target", &[]);
    s_field(&mut bad_enum, "mode", "sideways");
    let json = prog_json(
        vec![n("s", "flow.start", &[]), bad_enum],
        vec![e("s", "next", "t", "in")],
    );
    assert_eq!(codes(&json), vec!["E_FIELD"]);
}

#[test]
fn rejects_bad_literal_pin_types() {
    // cond given as a number literal instead of bool.
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("i", "flow.if", &[("cond", 1)])],
        vec![e("s", "next", "i", "in")],
    );
    assert_eq!(codes(&json), vec!["E_LITERAL"]);
}

#[test]
fn rejects_static_division_by_zero() {
    // Value nodes have no exec pins: their outputs wire into flow inputs.
    let literal_zero = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("d", "value.div", &[("a", 10), ("b", 0)]),
        ],
        vec![e("s", "next", "r", "in"), e("d", "out", "r", "deg")],
    );
    assert_eq!(codes(&literal_zero), vec!["E_DIV_ZERO"]);
    // Unwired divisor falls back to 0 — refused up front too.
    let unwired = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("d", "value.div", &[("a", 10)]),
        ],
        vec![e("s", "next", "r", "in"), e("d", "out", "r", "deg")],
    );
    assert_eq!(codes(&unwired), vec!["E_DIV_ZERO"]);
    // Same for mod.
    let mod_zero = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("m", "value.mod", &[("a", 10), ("b", 0)]),
        ],
        vec![e("s", "next", "r", "in"), e("m", "out", "r", "deg")],
    );
    assert_eq!(codes(&mod_zero), vec!["E_DIV_ZERO"]);
    // A wired divisor compiles; the runtime clamps (covered by the interpreter test).
    let wired = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("c", "value.constant", &[("value", 2)]),
            n("d", "value.div", &[("a", 10)]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("d", "out", "r", "deg"),
            e("c", "out", "d", "b"),
        ],
    );
    assert!(codes(&wired).is_empty(), "{:?}", codes(&wired));
}

#[test]
fn version_field_must_be_one_in_the_struct_path() {
    let p = ProgramJson { version: 2, nodes: vec![], edges: vec![] };
    let errors = compile_program(&p).unwrap_err();
    assert_eq!(errors[0].code, "E_VERSION");
}


// ---- sandbox: memoized eval + step budget ----

/// The boundary hunter's diamond: each add feeds BOTH inputs of the next add,
/// so a naive path-scoped eval re-walks the graph exponentially. Depth 33
/// (36 nodes) must compile, tick fast, and produce the exact sums.
#[test]
fn diamond_of_33_adds_compiles_ticks_fast_and_sums_correctly() {
    use std::time::Instant;
    let mut rt = Runtime::new(compile_ok(&diamond(33)), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    let start = Instant::now();
    tick_n(&mut rt, 9, &mut world, &mut host);
    let elapsed = start.elapsed();
    // 2^33 = 8589934592; wrap(2^33 mod 360) = 152. Exact in f64 (2^33 < 2^53).
    assert_eq!(rt.heading, 152.0, "each diamond level doubles the constant");
    assert!(rt.error.is_none());
    // Pre-fix this cost ~2^33 evals (depth 24 alone measured ~0.9 s/capture);
    // memoized, the 36 nodes evaluate once each. 5 s is a generous CI bound —
    // the memoized run lands in microseconds.
    assert!(elapsed < std::time::Duration::from_secs(5), "diamond ticked in {elapsed:?}");
}

#[test]
fn eval_budget_exhaustion_clamps_and_the_tower_keeps_ticking() {
    let mut rt = Runtime::new(compile_ok(&diamond(33)), 0.0, 0.0);
    rt.eval_budget = 4; // far below the graph's 33 nodes: force the clamp
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    for i in 0..10 {
        tick_runtime(&mut rt, &mut world, &mut host);
        // No panic, no hang: the interpreter keeps advancing its program.
        assert!(rt.frame.is_some() || rt.restarting, "tower still runs on tick {i}");
    }
    let err = rt.error.as_deref().unwrap_or("");
    assert!(err.contains("E_EVAL_BUDGET"), "budget refusal visible: {err}");
    // Deterministic clamp: the deg capture read 0, so the heading never moves.
    assert_eq!(rt.heading, 0.0);
}

fn diamond(depth: usize) -> String {
    let mut nodes: Vec<NodeJson> = vec![
        n("s", "flow.start", &[]),
        n("r", "flow.rotate", &[]),
        n("c", "value.constant", &[("value", 1)]),
    ];
    let mut edges: Vec<EdgeJson> = vec![
        e("s", "next", "r", "in"),
        e("c", "out", "a1", "a"),
        e("c", "out", "a1", "b"),
        e(&format!("a{depth}"), "out", "r", "deg"),
    ];
    for i in 1..=depth {
        nodes.push(n(&format!("a{i}"), "value.add", &[]));
    }
    for i in 2..=depth {
        edges.push(e(&format!("a{}", i - 1), "out", &format!("a{i}"), "a"));
        edges.push(e(&format!("a{}", i - 1), "out", &format!("a{i}"), "b"));
    }
    prog_json(nodes, edges)
}

// ---- hot swap: target mode resets ----

#[test]
fn swap_resets_target_mode_to_the_incoming_default() {
    let mut rt = Runtime::new(compile_ok(programs::SENTRY), 200.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_n(&mut rt, 10, &mut world, &mut host);
    assert_eq!(rt.target_mode, "advanced", "sentry selected its advanced context");
    hot_swap(&mut rt, compile_ok(programs::GUARD));
    tick_runtime(&mut rt, &mut world, &mut host);
    assert_eq!(rt.target_mode, "nearest", "the swap did not inherit advanced");
}

// ---- the 016 value pipeline (019 P4.1–P4.4) ----

#[test]
fn values_are_tick_free_and_capture_is_one_entry() {
    // 016 D1: a value node is a pure function evaluated at the consuming
    // flow node's entry — it never frames. The catalog's value defs carry
    // no ticks; a rotate with a wired value still spends exactly its 6.
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            n("c", "value.constant", &[("value", 45)]),
        ],
        vec![e("s", "next", "r", "in"), e("c", "out", "r", "deg")],
    );
    let prog = compile_ok(&json);
    assert_eq!(prog.nodes["c"].ticks, None, "the value node prices no ticks");
    let mut rt = Runtime::new(prog, 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    // Tick 1: start chains, rotate captures (6 left). Ticks 2–6: turning.
    // Tick 7: rotate completes. A 1-tick value read would land at 8.
    tick_n(&mut rt, 7, &mut world, &mut host);
    assert_eq!(rt.heading, 45.0, "capture + 6 ticks, no value read priced");
}

#[test]
fn rotate_spends_its_six_ticks_at_zero_delta() {
    // 016 D4: rotate is constant — a zero delta included.
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("r", "flow.rotate", &[("deg", 0)])],
        vec![e("s", "next", "r", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let f = rt.frame.as_ref().expect("rotate framed");
    assert_eq!(f.ticks_left, 6, "the zero delta pays the full constant cost");
    assert_eq!(rt.heading, 0.0);
    tick_n(&mut rt, 6, &mut world, &mut host);
    assert!(rt.frame.is_none() && rt.restarting, "six ticks, no shortcut");
    assert_eq!(rt.heading, 0.0, "zero delta rotated to the same heading");
}

#[test]
fn value_if_is_typed_and_both_branches_evaluate() {
    // 016 D7: the branches share one value type; BOTH evaluate at the
    // capture. The step budget observes the eagerness: cond + then + else
    // is 3 eval steps — a budget of 2 exhausts only because the unselected
    // branch was evaluated too.
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("r", "flow.rotate", &[]),
            nb("i", "value.if", &[("cond", true)]),
            n("t1", "value.constant", &[("value", 30)]),
            n("e1", "value.constant", &[("value", 70)]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("i", "out", "r", "deg"),
            e("t1", "out", "i", "then"),
            e("e1", "out", "i", "else"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    rt.eval_budget = 2; // lazy would need exactly 2; eager needs 3
    let mut world = TestReader::default();
    let mut host = Recorder::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let err = rt.error.as_deref().unwrap_or("");
    assert!(err.contains("E_EVAL_BUDGET"), "both branches evaluated at the capture: {err}");
    // And with the budget intact, the typed pick flows: cond true → then.
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut world = TestReader::default();
    tick_n(&mut rt, 7, &mut world, &mut Recorder::default());
    assert_eq!(rt.heading, 30.0, "the selected branch aimed the rotate");
}

#[test]
fn value_if_refuses_mixed_branch_types() {
    // number branch vs bool branch: the shared-type rule refuses at compile.
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            nb("i", "value.if", &[("cond", true)]),
            n("t1", "value.constant", &[("value", 30)]),
            n("e1", "value.gt", &[("a", 1)]),
            n("r", "flow.rotate", &[]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("i", "out", "r", "deg"),
            e("t1", "out", "i", "then"),
            e("e1", "out", "i", "else"),
        ],
    );
    assert_eq!(codes(&json), vec!["E_KIND_MISMATCH"]);
    // And a conditional with no derivable type is the same refusal.
    let bare = prog_json(
        vec![n("s", "flow.start", &[]), nb("i", "value.if", &[("cond", true)])],
        vec![],
    );
    assert_eq!(codes(&bare), vec!["E_KIND_MISMATCH"]);
    // A weapon branch is a legal shared type: fire eats the pick.
    let weapon_branches = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("i", "value.if", &[]),
            n("wb", "weapon.beam", &[]),
            n("wg", "weapon.grenade", &[]),
            n("f", "flow.fire", &[]),
            n("r", "flow.rotate", &[("deg", 90)]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("r", "next", "f", "in"),
            e("wb", "out", "i", "then"),
            e("wg", "out", "i", "else"),
            e("i", "out", "f", "weapon"),
        ],
    );
    assert!(codes(&weapon_branches).is_empty(), "{:?}", codes(&weapon_branches));
}

#[test]
fn value_if_selects_between_weapon_descriptors() {
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("i", "value.if", &[]),
            n("wb", "weapon.beam", &[]),
            n("wg", "weapon.grenade", &[]),
            n("f", "flow.fire", &[]),
            n("r", "flow.rotate", &[("deg", 90)]),
        ],
        vec![
            e("s", "next", "r", "in"),
            e("r", "next", "f", "in"),
            e("wb", "out", "i", "then"),
            e("wg", "out", "i", "else"),
            e("i", "out", "f", "weapon"),
        ],
    );
    let mut host = Recorder::default();
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut world = TestReader::default();
    // cond literal reads false → the else branch's grenade fires.
    tick_n(&mut rt, 11, &mut world, &mut host);
    assert_eq!(host.fired, vec![("shell", 90.0)]);
}

#[test]
fn target_tag_reads_the_selected_enemys_tag() {
    // 016 D6: the tag read is a bool over the language's Tag variants — it
    // gates a flow.if, the way a program branches on it.
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            nb("f", "flow.if", &[]),
            n("r", "flow.rotate", &[("deg", 90)]),
            {
                let mut t = n("t", "value.target_tag", &[]);
                s_field(&mut t, "tag", "thin");
                t
            },
        ],
        vec![
            e("s", "next", "f", "in"),
            e("f", "true", "r", "in"),
            e("t", "out", "f", "cond"),
        ],
    );
    // No target: the read is false → the rotate never runs.
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 3, &mut TestReader::default(), &mut Recorder::default());
    assert_eq!(rt.heading, 0.0, "the no-target tag read is false (016 D8)");
    // A thin target in range: the true branch turns.
    let mut world = TestReader { tag_present: true, ..TestReader::default() };
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    tick_n(&mut rt, 9, &mut world, &mut Recorder::default());
    assert_eq!(rt.heading, 90.0, "the thin target's tag read true");
}

// ---- deterministic refusal ordering ----

#[test]
fn refusals_are_sorted_deterministically() {
    // Per-node refusals from different collection passes plus a nodeless one:
    // the list must come out node-sorted and byte-identical across runs.
    let mut t = n("t", "flow.target", &[]);
    s_field(&mut t, "mode", "sideways"); // E_FIELD on "t"
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            n("s", "flow.rotate", &[("deg", 1)]), // E_DUP_ID on "s"
            n("i", "flow.if", &[("cond", 1)]),    // E_LITERAL on "i"
            t,                                    // E_FIELD on "t"
            n("z", "flow.laser", &[]),            // E_UNKNOWN_NODE on "z"
        ],
        vec![],
    );
    let first = match compile(&json) {
        Ok(_) => panic!("program should refuse"),
        Err(errors) => errors,
    };
    let second = compile(&json).unwrap_err();
    let a = first.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ");
    let b = second.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ");
    assert_eq!(a, b, "byte-identical refusals across compile calls");
    let order: Vec<&str> = first.iter().map(|e| e.code).collect();
    assert_eq!(order, vec!["E_LITERAL", "E_DUP_ID", "E_FIELD", "E_UNKNOWN_NODE"], "node id order");
    // The program-level error trails every per-node error.
    assert_eq!(first.last().map(|e| e.code), Some("E_UNKNOWN_NODE"));
}

// ---- keepout clamp on flow.move ----

#[test]
fn move_destination_clamps_out_of_the_core_keepout() {
    // (10, 0) sits inside the leak ring; the destination clamps to the ring
    // edge (40, 0): 160 units from (200, 0) at 2/tick = 80 flight ticks.
    let json = prog_json(
        vec![n("s", "flow.start", &[]), n("m", "flow.move", &[("x", 10), ("y", 0)])],
        vec![e("s", "next", "m", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 200.0, 0.0);
    let mut world = TestReader::default();
    tick_n(&mut rt, 84, &mut world, &mut Recorder::default());
    assert!(
        (rt.x - crate::geom::CORE_KEEPOUT).abs() < 1e-9,
        "parked at the ring edge: x = {}",
        rt.x
    );
    assert_eq!(rt.y, 0.0);
}

// ---- decide family (006 P4): pending lifecycle over the oracle queue ----

fn list_field(node: &mut NodeJson, key: &str, value: &[&str]) {
    node.fields
        .insert(key.to_string(), FieldValue::List(value.iter().map(|s| s.to_string()).collect()));
}

/// start → decide.noul(true → rotate 90, false → rotate 10). The a/b value
/// pins stay unwired (state "0,0").
fn noul_program() -> String {
    prog_json(
        vec![
            n("s", "flow.start", &[]),
            {
                let mut d = n("d", "decide.noul", &[]);
                s_field(&mut d, "instructions", "should I push?");
                d
            },
            n("t", "flow.rotate", &[("deg", 90)]),
            n("f", "flow.rotate", &[("deg", 10)]),
        ],
        vec![
            e("s", "next", "d", "in"),
            e("d", "true", "t", "in"),
            e("d", "false", "f", "in"),
        ],
    )
}

#[test]
fn decide_noul_pends_serializes_state_and_stays_occupied() {
    let mut d = n("d", "decide.noul", &[]);
    s_field(&mut d, "instructions", "should I push?");
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            d,
            n("c7", "value.constant", &[("value", 7)]),
            n("h", "value.heading", &[]),
            n("t", "flow.rotate", &[("deg", 90)]),
            n("f", "flow.rotate", &[("deg", 10)]),
        ],
        vec![
            e("s", "next", "d", "in"),
            e("c7", "out", "d", "a"),
            e("h", "out", "d", "b"),
            e("d", "true", "t", "in"),
            e("d", "false", "f", "in"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut world = TestReader { heading: 90.0, bearing: 90.0, ..TestReader::default() };
    let mut host = Recorder::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    // The capture queued exactly one request with the serialized pins.
    assert_eq!(host.pends.len(), 1, "one pend at capture");
    let req = &host.pends[0];
    assert_eq!(req.node_id, "d");
    assert_eq!(req.kind, DecisionKind::Noul);
    assert_eq!(req.instructions, "should I push?");
    assert_eq!(req.state, "7,90", "wired pins serialize in declared-pin order");
    assert_eq!(
        req.digest,
        decision_digest(&TEST_SALT, 0, "d", "noul", "7,90", &[], "should I push?", 0.0, 0.0)
    );
    assert_eq!(req.requested_at, 5, "the reader's tick stamps the request");
    // Occupied-while-pending: the frame holds, no wake path.
    tick_n(&mut rt, 10, &mut world, &mut host);
    assert_eq!(current_node(&rt), "d", "still pending");
    assert_eq!(host.pends.len(), 1, "re-checks queue nothing new");
    assert_eq!(rt.frame.as_ref().unwrap().occupied, 10);
    assert!(rt.heading == 0.0, "no branch taken yet");
}

#[test]
fn decide_noul_consumes_the_answer_and_routes() {
    let mut rt = Runtime::new(compile_ok(&noul_program()), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let digest = host.pends[0].digest.clone();
    // The answer arrives between ticks (hydrated ahead of the tick).
    world.answers.insert(digest.clone(), DecisionAnswer::Bool(true));
    tick_n(&mut rt, 1, &mut world, &mut host);
    assert!(world.answers.is_empty(), "the answer was consumed");
    assert_eq!(world.taken, vec![digest], "exactly the frame's digest");
    // The true branch is framed now; it completes after its 6-tick cost.
    tick_n(&mut rt, 6, &mut world, &mut host);
    assert_eq!(rt.heading, 90.0, "routed true");

    // And the false branch, symmetrically.
    let mut rt = Runtime::new(compile_ok(&noul_program()), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let digest = host.pends[0].digest.clone();
    world.answers.insert(digest, DecisionAnswer::Bool(false));
    tick_n(&mut rt, 7, &mut world, &mut host);
    assert_eq!(rt.heading, 10.0, "routed false");
}

#[test]
fn decide_choice_routes_by_option_index() {
    let mut d = n("d", "decide.choice", &[]);
    s_field(&mut d, "instructions", "posture?");
    list_field(&mut d, "options", &["hold", "retreat"]);
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            d,
            n("h", "flow.rotate", &[("deg", 1)]),
            n("r", "flow.rotate", &[("deg", 2)]),
        ],
        vec![
            e("s", "next", "d", "in"),
            e("d", "hold", "h", "in"),
            e("d", "retreat", "r", "in"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let req = &host.pends[0];
    assert_eq!(req.kind, DecisionKind::Choice);
    assert_eq!(req.options, vec!["hold".to_owned(), "retreat".to_owned()]);
    assert_eq!(req.state, "", "choice declares no value pins");
    assert_eq!(
        req.digest,
        decision_digest(
            &TEST_SALT,
            0,
            "d",
            "choice",
            "",
            &["hold".into(), "retreat".into()],
            "posture?",
            0.0,
            0.0
        )
    );
    world.answers.insert(req.digest.clone(), DecisionAnswer::Index(1));
    tick_n(&mut rt, 7, &mut world, &mut host);
    assert_eq!(rt.heading, 2.0, "option index 1 routes the retreat out");
}

#[test]
fn decide_score_feeds_value_decision_same_tick() {
    let mut d = n("d", "decide.score", &[]);
    s_field(&mut d, "instructions", "threat level?");
    d.fields.insert("min".into(), FieldValue::Num(0.0));
    d.fields.insert("max".into(), FieldValue::Num(360.0));
    let json = prog_json(
        vec![
            n("s", "flow.start", &[]),
            d,
            n("r", "flow.rotate", &[]),
            n("dec", "value.decision", &[]),
        ],
        vec![
            e("s", "next", "d", "in"),
            e("d", "next", "r", "in"),
            e("dec", "out", "r", "deg"),
        ],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let req = &host.pends[0];
    assert_eq!(req.kind, DecisionKind::Score);
    assert_eq!((req.min, req.max), (0.0, 360.0), "scale bounds ride the request");
    world.answers.insert(req.digest.clone(), DecisionAnswer::Num(270.0));
    // One tick consumes the answer AND captures the next node: the
    // decision must read fresh, not one tick stale.
    tick_n(&mut rt, 1, &mut world, &mut host);
    assert_eq!(rt.decision, 270.0);
    tick_n(&mut rt, 6, &mut world, &mut host);
    assert_eq!(rt.heading, 270.0, "value.decision read the fresh answer");
}

#[test]
fn decide_timeout_draws_the_fallback_and_degrades() {
    let mut rt = Runtime::new(compile_ok(&noul_program()), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    // Capture (tick 1), occupancy to exactly the timeout (200 occupied
    // ticks fall on the 5th attempt boundary), then the fallback's branch
    // completes its rotate cost.
    tick_n(&mut rt, 1 + DECIDE_TIMEOUT_TICKS as usize + 6, &mut world, &mut host);
    assert_eq!(host.fallbacks.len(), 1, "one fallback draw at the timeout");
    assert!(host.degraded, "the fallback raised the degraded flag");
    let (digest, answer) = &host.fallbacks[0];
    assert_eq!(*digest, host.pends[0].digest, "the fallback answers the pending digest");
    assert_eq!(*answer, DecisionAnswer::Bool(false), "the test reader's U(0,1) draw reads 0.5 → false");
    assert_eq!(rt.heading, 10.0, "the fallback answer routed the false branch");
    // D5: the fallback drew from the stream (the reader's random) and fed
    // nothing — the draw is the only oracle-shaped world interaction.
}

#[test]
fn decide_score_fallback_stays_in_scale() {
    let mut d = n("d", "decide.score", &[]);
    s_field(&mut d, "instructions", "threat level?");
    d.fields.insert("min".into(), FieldValue::Num(1.0));
    d.fields.insert("max".into(), FieldValue::Num(5.0));
    let json = prog_json(
        vec![n("s", "flow.start", &[]), d, n("w", "flow.wait", &[("t", 1)])],
        vec![e("s", "next", "d", "in"), e("d", "next", "w", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&json), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1 + DECIDE_TIMEOUT_TICKS as usize, &mut world, &mut host);
    let (_, answer) = &host.fallbacks[0];
    assert_eq!(*answer, DecisionAnswer::Num(3.0), "U(1,5) at the reader's mid draw");
}

#[test]
fn decide_digests_dedup_identical_questions() {
    // The same question from the same node digests identically (the dedup
    // key); a different tower, a changed state, a different salt, or an
    // edited question (instructions, scale bounds) digests differently.
    let d1 = decision_digest(&TEST_SALT, 1, "d", "noul", "7,90", &[], "", 0.0, 0.0);
    let d2 = decision_digest(&TEST_SALT, 1, "d", "noul", "7,90", &[], "", 0.0, 0.0);
    assert_eq!(d1, d2);
    assert_ne!(
        d1,
        decision_digest(&TEST_SALT, 2, "d", "noul", "7,90", &[], "", 0.0, 0.0),
        "tower id separates towers"
    );
    assert_ne!(
        d1,
        decision_digest(&TEST_SALT, 1, "e", "noul", "7,90", &[], "", 0.0, 0.0),
        "node id separates nodes"
    );
    assert_ne!(
        d1,
        decision_digest(&TEST_SALT, 1, "d", "noul", "8,90", &[], "", 0.0, 0.0),
        "state separates questions"
    );
    assert_ne!(
        d1,
        decision_digest(&[0u8; 32], 1, "d", "noul", "7,90", &[], "", 0.0, 0.0),
        "the salt separates worlds"
    );
    assert_ne!(
        d1,
        decision_digest(&TEST_SALT, 1, "d", "noul", "7,90", &[], "other words", 0.0, 0.0),
        "edited instructions make a different question (no stale-answer hot-swap)"
    );
    assert_ne!(
        d1,
        decision_digest(&TEST_SALT, 1, "d", "score", "7,90", &[], "", 0.0, 360.0),
        "kind and scale bounds separate questions"
    );
    assert_ne!(
        d1,
        decision_digest(
            &TEST_SALT,
            1,
            "d",
            "choice",
            "",
            &["hold".into(), "retreat".into()],
            "",
            0.0,
            0.0
        ),
        "kind and options separate questions"
    );
}

#[test]
fn hot_swap_carries_the_pending_decide_frame() {
    let mut rt = Runtime::new(compile_ok(&noul_program()), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let digest_before = host.pends[0].digest.clone();

    // A swap whose decide node survives by identity (same id, same type):
    // the frame carries, the pending request is NOT duplicated, and the
    // answer still routes — through the NEW program's outs.
    let mut d = n("d", "decide.noul", &[]);
    s_field(&mut d, "instructions", "should I push?");
    let swapped = prog_json(
        vec![
            n("s", "flow.start", &[]),
            d,
            n("t", "flow.rotate", &[("deg", 180)]),
            n("f", "flow.rotate", &[("deg", 10)]),
        ],
        vec![
            e("s", "next", "d", "in"),
            e("d", "true", "t", "in"),
            e("d", "false", "f", "in"),
        ],
    );
    hot_swap(&mut rt, compile_ok(&swapped));
    tick_n(&mut rt, 1, &mut world, &mut host);
    assert_eq!(current_node(&rt), "d", "the frame carried");
    assert_eq!(rt.frame.as_ref().unwrap().digest, digest_before, "same digest");
    assert_eq!(host.pends.len(), 1, "no new request for the carried frame");

    world.answers.insert(digest_before, DecisionAnswer::Bool(true));
    tick_n(&mut rt, 1, &mut world, &mut host);
    assert!(world.answers.is_empty(), "the carried frame consumed the answer");
    tick_n(&mut rt, 6, &mut world, &mut host);
    assert_eq!(rt.heading, 180.0, "routed through the NEW program's true out");
}

#[test]
fn structural_restart_resets_the_consumed_decision() {
    let mut d = n("d", "decide.score", &[]);
    s_field(&mut d, "instructions", "threat level?");
    d.fields.insert("min".into(), FieldValue::Num(1.0));
    d.fields.insert("max".into(), FieldValue::Num(5.0));
    let first = prog_json(
        vec![n("s", "flow.start", &[]), d, n("w", "flow.wait", &[("t", 1)])],
        vec![e("s", "next", "d", "in"), e("d", "next", "w", "in")],
    );
    let mut rt = Runtime::new(compile_ok(&first), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let digest = host.pends[0].digest.clone();
    world.answers.insert(digest, DecisionAnswer::Num(3.5));
    tick_n(&mut rt, 1, &mut world, &mut host);
    assert_eq!(rt.decision, 3.5);

    // A swap whose id no longer names a decide node is a structural
    // restart: a fresh load starts with a clean decision.
    hot_swap(&mut rt, compile_ok(&noul_program()));
    tick_n(&mut rt, 1, &mut world, &mut host);
    assert_eq!(rt.decision, 0.0, "structural restart resets the decision");
}

#[test]
fn re_entry_re_pends_on_the_same_live_digest() {
    // After the answer consumes and the program loops back to the decide
    // node, the re-capture digests identically — the tower side dedups
    // onto the live unanswered row from this digest alone.
    let mut rt = Runtime::new(compile_ok(&noul_program()), 0.0, 0.0);
    let mut host = Recorder::default();
    let mut world = TestReader::default();
    tick_n(&mut rt, 1, &mut world, &mut host);
    let first = host.pends[0].digest.clone();
    world.answers.insert(first.clone(), DecisionAnswer::Bool(true));
    tick_n(&mut rt, 40, &mut world, &mut host); // consume + rotate + restart
    tick_n(&mut rt, 1, &mut world, &mut host); // re-capture
    assert_eq!(host.pends.len(), 2, "a re-entry is a new ask");
    assert_eq!(host.pends[1].digest, first, "identical question, identical digest");
}

// ---- decide grammar (006 P4a): refusals in deterministic order ----

fn choice_node(id: &str, options: &[&str]) -> NodeJson {
    let mut d = n(id, "decide.choice", &[]);
    s_field(&mut d, "instructions", "posture?");
    list_field(&mut d, "options", options);
    d
}

fn choice_program(d: NodeJson) -> String {
    prog_json(
        vec![n("s", "flow.start", &[]), d],
        vec![e("s", "next", "d", "in")],
    )
}

#[test]
fn decide_choice_outs_wire_by_option_name() {
    let json = choice_program(choice_node("d", &["hold", "retreat", "rush"]));
    let prog = compile_ok(&json);
    let d = prog.nodes.get("d").unwrap();
    for opt in ["hold", "retreat", "rush"] {
        assert!(d.exec_out.contains_key(opt), "option {} is an exec out", opt);
    }
    // A pin that is not a configured option does not exist.
    let bad = prog_json(
        vec![
            n("s", "flow.start", &[]),
            choice_node("d", &["hold", "retreat"]),
            n("h", "flow.rotate", &[]),
        ],
        vec![e("s", "next", "d", "in"), e("d", "flee", "h", "in")],
    );
    assert_eq!(codes(&bad), vec!["E_BAD_PIN"], "unknown option pin refused");
}

#[test]
fn rejects_choice_option_counts_and_shapes() {
    let one = choice_program(choice_node("d", &["only"]));
    assert_eq!(codes(&one), vec!["E_DECIDE_OPTIONS"], "one option is not a choice");
    let mut d = choice_node("d", &["a", "b", "c", "d", "e"]);
    assert_eq!(codes(&choice_program(d.clone())), vec!["E_DECIDE_OPTIONS"], "five options refused");
    list_field(&mut d, "options", &["a", "a"]);
    assert_eq!(
        codes(&choice_program(d.clone())),
        vec!["E_DECIDE_OPTIONS"],
        "duplicate options refused"
    );
    list_field(&mut d, "options", &["a", ""]);
    assert_eq!(codes(&choice_program(d.clone())), vec!["E_DECIDE_OPTIONS"], "empty option refused");
    // A missing options field refuses on the count rule; a wrong-typed one
    // also trips the generic field rule.
    d.fields.remove("options");
    assert_eq!(codes(&choice_program(d.clone())), vec!["E_DECIDE_OPTIONS"]);
    d.fields.insert("options".into(), FieldValue::Str("a,b".into()));
    assert_eq!(
        codes(&choice_program(d)),
        vec!["E_DECIDE_OPTIONS", "E_FIELD"],
        "both the decide rule and the field rule fire"
    );
}

#[test]
fn rejects_empty_instructions_on_the_whole_family() {
    for key in ["decide.noul", "decide.choice", "decide.score"] {
        let json = prog_json(
            vec![n("s", "flow.start", &[]), n("d", key, &[])],
            vec![e("s", "next", "d", "in")],
        );
        let got = codes(&json);
        assert!(
            got.contains(&"E_DECIDE_INSTRUCTIONS"),
            "{key} requires instructions (got {got:?})"
        );
        let mut d = n("d", key, &[]);
        s_field(&mut d, "instructions", "");
        let json = prog_json(
            vec![n("s", "flow.start", &[]), d],
            vec![e("s", "next", "d", "in")],
        );
        let got = codes(&json);
        assert!(got.contains(&"E_DECIDE_INSTRUCTIONS"), "empty string refused (got {got:?})");
    }
}

#[test]
fn rejects_unordered_score_scales() {
    let mut d = n("d", "decide.score", &[]);
    s_field(&mut d, "instructions", "threat level?");
    let base = vec![n("s", "flow.start", &[]), d.clone()];
    let json = prog_json(base, vec![e("s", "next", "d", "in")]);
    assert_eq!(codes(&json), vec!["E_DECIDE_SCALE"], "missing bounds default to 0,0");
    let mut d = d.clone();
    d.fields.insert("min".into(), FieldValue::Num(5.0));
    d.fields.insert("max".into(), FieldValue::Num(5.0));
    let json = prog_json(
        vec![n("s", "flow.start", &[]), d],
        vec![e("s", "next", "d", "in")],
    );
    assert_eq!(codes(&json), vec!["E_DECIDE_SCALE"], "min == max refused");
    let mut d = n("d", "decide.score", &[]);
    s_field(&mut d, "instructions", "threat level?");
    d.fields.insert("min".into(), FieldValue::Num(5.0));
    d.fields.insert("max".into(), FieldValue::Num(1.0));
    let json = prog_json(
        vec![n("s", "flow.start", &[]), d],
        vec![e("s", "next", "d", "in")],
    );
    assert_eq!(codes(&json), vec!["E_DECIDE_SCALE"], "min > max refused");
    // An ordered scale compiles.
    let mut d = n("d", "decide.score", &[]);
    s_field(&mut d, "instructions", "threat level?");
    d.fields.insert("min".into(), FieldValue::Num(1.0));
    d.fields.insert("max".into(), FieldValue::Num(5.0));
    let json = prog_json(
        vec![n("s", "flow.start", &[]), d],
        vec![e("s", "next", "d", "in")],
    );
    assert!(codes(&json).is_empty(), "ordered scale accepted");
}

#[test]
fn decide_refusals_sort_by_node_then_code() {
    // Three broken decide nodes: the refusal list comes out node-sorted,
    // codes byte-identical across runs (the deterministic-order contract).
    let mut a = n("a", "decide.score", &[]); // scale (bounds missing) + ok instructions
    let mut c = choice_node("c", &["one"]); // options (instructions ok)
    let b = n("b", "decide.noul", &[]); // instructions missing
    s_field(&mut a, "instructions", "ok?");
    s_field(&mut c, "instructions", "ok?");
    let json = prog_json(
        vec![n("s", "flow.start", &[]), a, b, c],
        vec![e("s", "next", "a", "in")],
    );
    let errors = compile(&json).unwrap_err();
    let got: Vec<(&str, &str)> = errors.iter().map(|e| (e.node.as_deref().unwrap_or(""), e.code)).collect();
    assert_eq!(
        got,
        vec![("a", "E_DECIDE_SCALE"), ("b", "E_DECIDE_INSTRUCTIONS"), ("c", "E_DECIDE_OPTIONS")],
        "node id order, one rule broken per node"
    );
}

