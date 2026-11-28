//! The tick-costed interpreter, ported from `prototype/src/engine/interpreter.ts`.
//! One flow node runs at a time. A node with cost `c` occupies the tower for
//! `c` ticks; on completion its effect lands and flow moves on in the same
//! tick. Value inputs are read once, at node entry; the node completes with
//! what it captured. An unwired exec pin dead-ends: the tower idles one tick,
//! then the program restarts at start — that is the loop construct.
//!
//! 002 additions: `flow.move` (distance-costed flight, position advances every
//! tick in flight), `flow.init` (per-load latch: `next` fires once per load,
//! `after` on later passes), `flow.target` (captures a target mode for the
//! tower's world reads).

use super::registry::{self, FIRE, INIT, MOVE, ROTATE, TARGET, WAIT};
use super::types::{
    CompiledProgram, DecisionAnswer, DecisionKind, DecisionRequest, Host, WorldReader, wrap,
};
use super::values::{self};
use crate::geom::{clamp_keepout, dist};
use sha2::{Digest as _, Sha256};
use std::collections::HashSet;

pub const MOVE_SPEED: f64 = 2.0; // units per tick — the slow baseline speed
pub const MOVE_MAX_TICKS: u32 = 1200;
const MOVE_ARRIVE_EPS: f64 = 0.25;

/// Worst-case decide occupancy (006 D3): a pending node falls back to a
/// hidden-stream draw after this many occupied ticks — 200 ticks = 10 s.
/// Five 40-tick consultation attempts, then the stream answers.
pub const DECIDE_TIMEOUT_TICKS: u32 = 200;

#[derive(Debug, Clone, PartialEq)]
pub struct Frame {
    pub node_id: String,
    /// Registry key of the framed node — identity for hot-swap carry.
    pub key: &'static str,
    pub ticks_left: u32,
    pub deg: f64,
    pub t: f64,
    pub cond: bool,
    /// The weapon descriptor wired into a fire frame, captured at entry
    /// (016 D3 — the id rides the frame).
    pub weapon: &'static str,
    pub mode: &'static str,
    pub tx: f64,
    pub ty: f64,
    /// Decide frames only (006 D3): the request digest this frame polls on
    /// (persisted — the poll survives ticks and hot-swap carry), the ticks
    /// spent pending (persisted — the timeout clock), the captured state
    /// string and the arrived answer (both same-tick only: the answer is
    /// consumed the tick it polls true, and the state string rides the
    /// request row).
    pub digest: String,
    pub occupied: u32,
    pub state: String,
    pub answer: Option<DecisionAnswer>,
}

/// Stored on the tower row when no frame is in flight.
pub const FRAME_EMPTY: &str = "";

#[derive(Debug, Clone)]
pub struct Runtime {
    pub program: CompiledProgram,
    /// Staged hot swap, applied at the start of the next tick.
    pub pending: Option<CompiledProgram>,
    pub frame: Option<Frame>,
    /// Dead-end idle: one tick of rest, then restart at start.
    pub restarting: bool,
    pub heading: f64,
    /// Tower position — moved by `flow.move` flight, clamped to the arena.
    pub x: f64,
    pub y: f64,
    /// Target context for bearing/lead/distance reads ("nearest" default).
    pub target_mode: &'static str,
    /// The owning tower's id (006 P4): rides every decide digest. Set by
    /// whoever issues the runtime (rows and the sim's tower loop); 0 in
    /// bare language tests.
    pub tower_id: u32,
    /// The last consumed `decide.score` answer, exposed through
    /// `value.decision`. Reset on structural restart, carried across
    /// hot-swap frame carry — the target_mode precedent.
    pub decision: f64,
    /// Node ids whose `flow.init` already fired this load. Cleared on
    /// structural restart (fresh load), carried across hot-swap frame carry.
    pub latch: HashSet<String>,
    pub error: Option<String>,
    /// Per-capture value-eval step budget (defense in depth over the memoized
    /// evaluator; see `values::EVAL_STEP_CAP`). Tests lower it to reach the
    /// deterministic clamp.
    pub eval_budget: u32,
}

impl Runtime {
    pub fn new(program: CompiledProgram, x: f64, y: f64) -> Self {
        Runtime {
            program,
            pending: None,
            frame: None,
            restarting: false,
            heading: 0.0,
            x,
            y,
            target_mode: registry::default_target_mode(),
            tower_id: 0,
            decision: 0.0,
            latch: HashSet::new(),
            error: None,
            eval_budget: values::EVAL_STEP_CAP,
        }
    }
}

/// Stage a swap. It applies at the start of the next tick: the running frame
/// carries over by node identity (same id AND same node type); otherwise the
/// program restarts at start. In-flight nodes always complete with the values
/// they captured before the swap.
pub fn hot_swap(rt: &mut Runtime, program: CompiledProgram) {
    rt.pending = Some(program);
}

pub fn current_node(rt: &Runtime) -> &str {
    rt.frame.as_ref().map(|f| f.node_id.as_str()).unwrap_or(FRAME_EMPTY)
}

fn capture(rt: &mut Runtime, node_id: &str, world: &mut dyn WorldReader) -> Frame {
    let node = rt.program.nodes.get(node_id).expect("frame node exists").clone();
    let prog = &rt.program;
    let mut frame = Frame {
        node_id: node.id.clone(),
        key: node.key,
        // Tick-free (019 P4.1): a framed node runs its authored cost; a
        // value node never frames, and a cost-less flow node (start) chains
        // immediately. Values pay no ticks.
        ticks_left: node.ticks.unwrap_or(0),
        deg: 0.0,
        t: 1.0,
        cond: false,
        weapon: registry::PROJECTILES[0],
        mode: "nearest",
        tx: rt.x,
        ty: rt.y,
        digest: String::new(),
        occupied: 0,
        state: String::new(),
        answer: None,
    };
    // One eval context per capture: diamonds memoize across the frame's pins
    // and the step budget bounds the whole capture. Decide frames seed the
    // context with the runtime's decision so a `value.decision` consumer
    // wired straight off a `decide.score` reads the fresh answer same-tick.
    let mut ctx = values::EvalCtx::with_budget(rt.eval_budget);
    ctx.decision = rt.decision;
    if node.inputs.contains_key("deg") {
        match values::eval_input_num(prog, node_id, "deg", world, &mut ctx) {
            Ok(v) => frame.deg = v,
            Err(e) => rt.error = Some(e),
        }
    }
    if node.inputs.contains_key("t") {
        match values::eval_input_num(prog, node_id, "t", world, &mut ctx) {
            Ok(v) => frame.t = v,
            Err(e) => rt.error = Some(e),
        }
    }
    if node.inputs.contains_key("cond") {
        match values::eval_input_bool(prog, node_id, "cond", world, &mut ctx) {
            Ok(v) => frame.cond = v,
            Err(e) => rt.error = Some(e),
        }
    }
    if node.key == MOVE {
        match values::eval_input_num(prog, node_id, "x", world, &mut ctx) {
            Ok(v) => frame.tx = v,
            Err(e) => rt.error = Some(e),
        }
        match values::eval_input_num(prog, node_id, "y", world, &mut ctx) {
            Ok(v) => frame.ty = v,
            Err(e) => rt.error = Some(e),
        }
    }
    // The fire frame captures its weapon descriptor at entry (016 D3:
    // fire takes a weapon input, no target; aiming is the policy node's).
    if node.key == FIRE {
        match values::eval_input_weapon(prog, node_id, "weapon", world, &mut ctx) {
            Ok(w) => frame.weapon = w.id.as_str(),
            Err(e) => rt.error = Some(e),
        }
    }
    if let Some(m) = registry::enum_field(&node, "mode") {
        frame.mode = m;
    }
    // Decide captures (006 D3): serialize every declared value pin, in
    // registry order, into the state string, then digest the question. The
    // serializer iterates the registry's declared pins — no generic
    // read-all-inputs helper exists.
    if registry::is_decide(node.key) {
        let def = registry::node_type(node.key).expect("decide node key exists");
        let mut parts: Vec<String> = Vec::new();
        for pdef in &def.pins {
            if pdef.dir != registry::Dir::In || pdef.kind == registry::PinKind::Exec {
                continue;
            }
            let rendered = match pdef.kind {
                registry::PinKind::Number => {
                    match values::eval_input_num(prog, node_id, &pdef.name, world, &mut ctx) {
                        Ok(v) => format!("{v}"),
                        Err(e) => {
                            rt.error = Some(e);
                            "0".into()
                        }
                    }
                }
                registry::PinKind::Bool => {
                    match values::eval_input_bool(prog, node_id, &pdef.name, world, &mut ctx) {
                        Ok(v) => v.to_string(),
                        Err(e) => {
                            rt.error = Some(e);
                            "false".into()
                        }
                    }
                }
                // Decide nodes declare number/bool pins only (the catalog
                // pins it); these arms are defense in depth.
                registry::PinKind::Weapon | registry::PinKind::Any => "0".into(),
                registry::PinKind::Exec => unreachable!("filtered above"),
            };
            parts.push(rendered);
        }
        frame.state = parts.join(",");
        let kind = registry::decide_kind(node.key).unwrap_or(DecisionKind::Noul);
        let options = registry::field_list(&node, "options");
        // The digest is salted and question-complete (006 R3): the salt
        // comes through the reader (the interpreter never sees the row), and
        // the instructions plus score bounds ride it too — an edited
        // question digests differently, so no stale answer can hot-swap
        // onto it.
        frame.digest = decision_digest(
            &world.digest_salt(),
            rt.tower_id,
            node_id,
            kind.as_str(),
            &frame.state,
            &options,
            registry::field_str(&node, "instructions"),
            registry::field_num(&node, "min"),
            registry::field_num(&node, "max"),
        );
    }
    if ctx.overrun {
        rt.error = Some(format!(
            "E_EVAL_BUDGET: value eval exceeded {} steps; remaining values clamped to 0 this capture",
            rt.eval_budget
        ));
    }
    match node.key {
        WAIT => frame.ticks_left = (frame.t.round() as i64).clamp(1, MOVE_MAX_TICKS as i64) as u32,
        MOVE => {
            // Clamp the destination into the arena and out of the Core
            // keepout (the leak ring stays tower-free) before computing
            // flight time.
            let (tx, ty) = clamp_keepout(frame.tx, frame.ty);
            frame.tx = tx;
            frame.ty = ty;
            let d = dist(rt.x, rt.y, frame.tx, frame.ty);
            frame.ticks_left = if d <= MOVE_ARRIVE_EPS {
                1
            } else {
                ((d / MOVE_SPEED).ceil() as u32).clamp(1, MOVE_MAX_TICKS)
            };
        }
        _ => {}
    }
    frame
}

/// sha256 over the per-world salt and the full question: (tower id, node
/// id, question kind, state string, options, instructions, score scale
/// bounds), length-prefixed so no field boundary is ambiguous. Salted and
/// question-complete (006 R3): without the salt the digest is a public
/// commitment to a low-cardinality preimage a subscriber could verify
/// guesses against; with it, answer timing and values stay public but the
/// question link becomes unverifiable. The instructions and scale bounds
/// ride the digest, so an edited question digests differently and a stale
/// answer can never hot-swap onto it. Deterministic per world — the same
/// question from the same node always digests the same, which is what the
/// request row's dedup keys on.
pub fn decision_digest(
    salt: &[u8; 32],
    tower_id: u32,
    node_id: &str,
    kind: &str,
    state: &str,
    options: &[String],
    instructions: &str,
    min: f64,
    max: f64,
) -> String {
    let mut payload: Vec<u8> = Vec::new();
    // The salt leads (R3), length-prefixed like every variable-length field.
    payload.extend_from_slice(format!("{}:", salt.len()).as_bytes());
    payload.extend_from_slice(salt);
    payload.push(b'\n');
    payload.extend_from_slice(tower_id.to_string().as_bytes());
    payload.push(b'\n');
    payload.extend_from_slice(format!("{}:", node_id.len()).as_bytes());
    payload.extend_from_slice(node_id.as_bytes());
    payload.push(b'\n');
    payload.extend_from_slice(kind.as_bytes());
    payload.push(b'\n');
    payload.extend_from_slice(format!("{}:", state.len()).as_bytes());
    payload.extend_from_slice(state.as_bytes());
    payload.push(b'\n');
    for o in options {
        payload.extend_from_slice(format!("{}:", o.len()).as_bytes());
        payload.extend_from_slice(o.as_bytes());
        payload.push(b'\n');
    }
    payload.extend_from_slice(format!("{}:", instructions.len()).as_bytes());
    payload.extend_from_slice(instructions.as_bytes());
    payload.push(b'\n');
    // The score bounds ride as their IEEE-754 bit patterns — −0.0 and 0.0
    // (and NaN payloads) pin distinct questions.
    for bits in [min.to_bits(), max.to_bits()] {
        payload.extend_from_slice(b"8:");
        payload.extend_from_slice(&bits.to_be_bytes());
        payload.push(b'\n');
    }
    let digest = Sha256::digest(payload);
    let mut hex = String::with_capacity(64);
    for byte in digest {
        hex.push_str(&format!("{byte:02x}"));
    }
    hex
}

/// Build the queued request for a captured decide frame (the payload the
/// sim side turns into the `decide_requests` row).
fn decision_request(rt: &Runtime, frame: &Frame, world: &dyn WorldReader) -> DecisionRequest {
    let node = rt.program.nodes.get(&frame.node_id).expect("frame node exists");
    DecisionRequest {
        tower_id: rt.tower_id,
        node_id: frame.node_id.clone(),
        kind: registry::decide_kind(frame.key).unwrap_or(DecisionKind::Noul),
        state: frame.state.clone(),
        instructions: registry::field_str(node, "instructions").to_owned(),
        options: registry::field_list(node, "options"),
        min: registry::field_num(node, "min"),
        max: registry::field_num(node, "max"),
        digest: frame.digest.clone(),
        requested_at: world.tick() as u64,
    }
}

fn begin(rt: &mut Runtime, node_id: &str, world: &mut dyn WorldReader, host: &mut dyn Host) {
    rt.frame = Some(capture(rt, node_id, world));
    // A captured decide frame queues its question (006 D3). The sim side
    // dedups by digest — a re-pend on a live unanswered request writes no
    // new row, which is what makes re-entry, hot-swap carry and re-pends
    // ride the same request through its TTL.
    let pend = rt
        .frame
        .as_ref()
        .filter(|f| registry::is_decide(f.key))
        .map(|f| decision_request(rt, f, world));
    if let Some(request) = pend {
        host.pend_decision(request);
    }
    if rt.frame.as_ref().map(|f| f.ticks_left).unwrap_or(1) == 0 {
        complete(rt, world, host); // zero-cost nodes chain immediately
    }
}

fn complete(rt: &mut Runtime, world: &mut dyn WorldReader, host: &mut dyn Host) {
    let frame = rt.frame.clone().expect("complete requires a frame");
    let Some(node) = rt.program.nodes.get(&frame.node_id) else {
        rt.frame = None;
        return;
    };
    match frame.key {
        ROTATE => rt.heading = wrap(rt.heading + frame.deg),
        registry::FIRE => host.spawn(frame.weapon, rt.heading),
        TARGET => rt.target_mode = frame.mode,
        // MOVE: flight only — the wave-scaled move charge is dead text
        // (027 R15: no move verb exists anywhere in the door or the sim).
        _ => {}
    }
    // The exec-out pin the frame completes on, as owned data — decide
    // choice-outs are named by configured option strings, which only exist
    // per node instance.
    let pin: String = match frame.key {
        "flow.if" => {
            if frame.cond {
                "true".to_owned()
            } else {
                "false".to_owned()
            }
        }
        // Decide answers route the exec outs (006 D3): noul picks
        // true/false off its bool; choice picks the option-named out off
        // the answer's index (defensively clamped — a mangled index routes
        // the nearest legal option rather than a dead end); score has a
        // single next — its answer landed in `rt.decision` at consume time.
        registry::DECIDE_NOUL => match frame.answer {
            Some(DecisionAnswer::Bool(true)) => "true".to_owned(),
            _ => "false".to_owned(),
        },
        registry::DECIDE_CHOICE => {
            let opts = registry::field_list(node, "options");
            let raw = match frame.answer {
                Some(DecisionAnswer::Index(i)) => i as usize,
                _ => 0,
            };
            if opts.is_empty() {
                // Unreachable — compile refuses empty option lists. Dead
                // end rather than guess.
                "next".to_owned()
            } else {
                opts[raw.min(opts.len() - 1)].clone()
            }
        }
        INIT => {
            if rt.latch.insert(frame.node_id.clone()) {
                "next".to_owned()
            } else {
                "after".to_owned()
            }
        }
        _ => "next".to_owned(),
    };
    let target = node.exec_out.get(&pin).cloned().flatten();
    match target {
        Some(next) => begin(rt, &next, world, host),
        None => {
            rt.frame = None;
            rt.restarting = true;
        }
    }
}

fn apply_swap(rt: &mut Runtime) {
    let next = rt.pending.take().expect("apply_swap requires a pending program");
    let carried = rt
        .frame
        .as_ref()
        .map(|f| next.nodes.get(&f.node_id).map(|n| n.key == f.key).unwrap_or(false))
        .unwrap_or(false);
    rt.program = next;
    // Target selection always resets to the incoming program's default —
    // a SENTRY→GUARD swap must not inherit "advanced" (the new program
    // re-selects when its own flow.target runs). The default is the
    // catalog's first authored mode (019 P4.2).
    rt.target_mode = registry::default_target_mode();
    if !carried {
        // Structural restart: a fresh load. The consumed decision is
        // program state — a fresh load starts clean.
        rt.frame = None;
        rt.restarting = false;
        rt.decision = 0.0;
        rt.latch.clear();
    }
}

/// Advance the tower by one tick.
pub fn tick_runtime(rt: &mut Runtime, world: &mut dyn WorldReader, host: &mut dyn Host) {
    if rt.pending.is_some() {
        apply_swap(rt);
    }
    // A decide frame re-arms its registry cost at each attempt boundary;
    // the cost comes off the framed node (40 for the whole family).
    let decide_cost = rt
        .frame
        .as_ref()
        .filter(|f| registry::is_decide(f.key))
        .and_then(|f| rt.program.nodes.get(&f.node_id))
        .and_then(|n| n.ticks)
        .unwrap_or(registry::DECIDE_TICKS);
    /// What this tick's decide poll decided.
    enum DecidePoll {
        None,
        /// The answer arrived from the queue — consume and complete.
        Arrived,
        /// Occupancy hit the timeout — draw the fallback, complete.
        Timeout,
    }
    let mut completes = false;
    let mut poll = DecidePoll::None;
    if let Some(f) = rt.frame.as_mut() {
        if registry::is_decide(f.key) {
            // Occupied-while-pending (006 D3): there is no wake path, the
            // frame is the poller. Every tick checks the queue; an attempt
            // boundary without an answer re-arms the cost; 200 occupied
            // ticks (10 s) draw the fallback from the hidden stream.
            f.occupied += 1;
            if let Some(answer) = world.decision_answer(&f.digest) {
                f.answer = Some(answer);
                f.ticks_left = 0;
                completes = true;
                poll = DecidePoll::Arrived;
            } else if f.ticks_left > 1 {
                f.ticks_left -= 1;
            } else if f.occupied >= DECIDE_TIMEOUT_TICKS {
                f.ticks_left = 0;
                completes = true;
                poll = DecidePoll::Timeout;
            } else {
                f.ticks_left = decide_cost;
            }
        } else {
            if f.key == MOVE {
                // Flight: advance position every tick; snap when within one step.
                let dx = f.tx - rt.x;
                let dy = f.ty - rt.y;
                let d = (dx * dx + dy * dy).sqrt();
                if d <= MOVE_SPEED {
                    rt.x = f.tx;
                    rt.y = f.ty;
                    f.ticks_left = 1; // completes on this tick's decrement
                } else {
                    rt.x += dx / d * MOVE_SPEED;
                    rt.y += dy / d * MOVE_SPEED;
                }
            }
            f.ticks_left -= 1;
            if f.ticks_left == 0 {
                completes = true;
            }
        }
    }
    if completes {
        if let DecidePoll::Timeout = poll {
            let frame = rt.frame.clone().expect("completing frame");
            let answer = decide_fallback(rt, &frame, world);
            host.fallback_decision(frame.digest.clone(), answer);
            rt.frame.as_mut().expect("completing frame").answer = Some(answer);
        }
        // A score answer lands in rt.decision at consume time — both the
        // queue arrival and the timeout fallback — so a value.decision
        // consumer wired straight off the decide node reads it same-tick.
        if rt.frame.as_ref().map(|f| f.key == registry::DECIDE_SCORE).unwrap_or(false) {
            rt.decision = rt
                .frame
                .as_ref()
                .and_then(|f| f.answer)
                .map(DecisionAnswer::as_f64)
                .unwrap_or(0.0);
        }
        complete(rt, world, host);
    } else if rt.frame.is_none() {
        if rt.restarting {
            rt.restarting = false;
        }
        let start = rt.program.start_id.clone();
        begin(rt, &start, world, host);
    }
}

/// The decide timeout draw (006 D3/D5): noul answers a bit, choice a
/// uniform option index, score a uniform point in [min, max]. Every draw
/// consumes the hidden stream through the WorldReader — the fallback never
/// feeds the chain (D5).
fn decide_fallback(rt: &Runtime, frame: &Frame, world: &mut dyn WorldReader) -> DecisionAnswer {
    let node = rt.program.nodes.get(&frame.node_id).expect("frame node exists");
    match registry::decide_kind(frame.key).unwrap_or(DecisionKind::Noul) {
        DecisionKind::Noul => DecisionAnswer::Bool(world.random(0.0, 1.0) < 0.5),
        DecisionKind::Choice => {
            let count = registry::field_list(node, "options").len().max(1) as u32;
            let idx = (world.random(0.0, count as f64).floor() as u32).min(count - 1);
            DecisionAnswer::Index(idx)
        }
        DecisionKind::Score => {
            let min = registry::field_num(node, "min");
            let max = registry::field_num(node, "max");
            DecisionAnswer::Num(world.random(min, max))
        }
    }
}
