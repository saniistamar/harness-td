//! Validate and compile a program. Refuses anything that would run unsafely,
//! with structured refusal codes (`E_*`) plus human text — the editor renders
//! the text, the push API and tests match the codes.

use super::registry::{self, Dir, FieldKind, NodeDef, PinKind, START};
use super::types::{
    CompiledNode, CompiledProgram, FieldValue, InputBinding, NodeJson, ProgramJson,
    MAX_NODES,
};
use std::collections::HashMap;

#[derive(Debug)]
pub struct CompileError {
    pub code: &'static str,
    pub message: String,
    pub node: Option<String>,
}

impl std::fmt::Display for CompileError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.message)?;
        if let Some(node) = &self.node {
            write!(f, " (node {node})")?;
        }
        Ok(())
    }
}

fn err(code: &'static str, message: impl Into<String>, node: Option<&str>) -> CompileError {
    CompileError { code, message: message.into(), node: node.map(|n| n.to_owned()) }
}

/// Total order over refusals: node id, then code, then message. Nodeless
/// (program-level) errors sort after every per-node error.
fn error_sort_key(e: &CompileError) -> (u8, &str, &'static str, &str) {
    match &e.node {
        Some(n) => (0, n.as_str(), e.code, e.message.as_str()),
        None => (1, "", e.code, e.message.as_str()),
    }
}

const LITERAL_FALLBACK_NUM: f64 = 0.0;

/// A number field off the raw JSON; missing or non-number reads 0 (the
/// decide scale rule then refuses an unordered scale).
fn field_num_val(n: &NodeJson, key: &str) -> f64 {
    n.fields.get(key).map(|v| v.as_number()).unwrap_or(0.0)
}

/// Compile program JSON (the raw string a client pushes).
/// `Ok` yields the compiled program with its source attached; `Err` carries
/// every refusal.
pub fn compile(json: &str) -> Result<CompiledProgram, Vec<CompileError>> {
    let p: ProgramJson = match serde_json::from_str(json) {
        Ok(p) => p,
        Err(e) => return Err(vec![err("E_MALFORMED", format!("program must be valid JSON: {e}"), None)]),
    };
    let mut prog = compile_program(&p)?;
    prog.source = json.to_owned();
    Ok(prog)
}

pub fn compile_program(p: &ProgramJson) -> Result<CompiledProgram, Vec<CompileError>> {
    let mut errors: Vec<CompileError> = Vec::new();

    if p.version != 1 {
        return Err(vec![err(
            "E_VERSION",
            "program version must be 1 ({version:1, nodes[], edges[]})",
            None,
        )]);
    }
    if p.nodes.len() > MAX_NODES {
        return Err(vec![err(
            "E_TOO_LARGE",
            format!("program has {} nodes (max {MAX_NODES})", p.nodes.len()),
            None,
        )]);
    }

    let mut by_id: HashMap<&str, &NodeJson> = HashMap::new();
    let mut start_count = 0usize;
    for n in &p.nodes {
        if by_id.contains_key(n.id.as_str()) {
            errors.push(err("E_DUP_ID", format!("duplicate node id {}", n.id), Some(&n.id)));
            continue;
        }
        by_id.insert(&n.id, n);
        let Some(def) = registry::node_type(&n.type_) else {
            errors.push(err("E_UNKNOWN_NODE", format!("unknown node type {}", n.type_), Some(&n.id)));
            continue;
        };
        if def.key == START {
            start_count += 1;
        }
        // Node fields.
        for fdef in &def.fields {
            if let Some(v) = n.fields.get(&fdef.key) {
                let bad = match fdef.kind {
                    FieldKind::Enum => !matches!(v, FieldValue::Str(s) if fdef.options.iter().any(|o| o == s)),
                    FieldKind::Number => !matches!(v, FieldValue::Num(v) if v.is_finite()),
                    FieldKind::Bool => !matches!(v, FieldValue::Bool(_)),
                    FieldKind::Str => !matches!(v, FieldValue::Str(_)),
                    FieldKind::StrList => !matches!(v, FieldValue::List(_)),
                };
                if bad {
                    let want = match fdef.kind {
                        FieldKind::Enum => format!("one of {}", fdef.options.join(", ")),
                        FieldKind::Number => "a finite number".into(),
                        FieldKind::Bool => "a boolean".into(),
                        FieldKind::Str => "a string".into(),
                        FieldKind::StrList => "a list of strings".into(),
                    };
                    errors.push(err(
                        "E_FIELD",
                        format!("field {} must be {}", fdef.key, want),
                        Some(&n.id),
                    ));
                }
            }
        }
        // Decide rules (006 P4a): instructions non-empty on the whole
        // family; choice options 2–4 unique non-empty strings; score scale
        // ordered. Codes append to the refusal vocabulary in this order.
        if registry::is_decide(&def.key) && n.fields.get("instructions").map(|v| v.as_str()).unwrap_or("").is_empty() {
            errors.push(err(
                "E_DECIDE_INSTRUCTIONS",
                "instructions must be a non-empty string — the question the oracle is asked",
                Some(&n.id),
            ));
        }
        if def.key == registry::DECIDE_CHOICE {
            match n.fields.get("options") {
                Some(FieldValue::List(opts)) => {
                    let count_ok = (2..=4).contains(&opts.len());
                    let shape_ok = opts.iter().all(|o| !o.is_empty());
                    let unique_ok = opts.len() == opts.iter().map(|o| o.as_str()).collect::<std::collections::HashSet<_>>().len();
                    if !count_ok {
                        errors.push(err(
                            "E_DECIDE_OPTIONS",
                            format!("decide.choice needs 2–4 options (got {})", opts.len()),
                            Some(&n.id),
                        ));
                    } else if !shape_ok || !unique_ok {
                        errors.push(err(
                            "E_DECIDE_OPTIONS",
                            "decide.choice options must be non-empty and distinct strings",
                            Some(&n.id),
                        ));
                    }
                }
                _ => errors.push(err(
                    "E_DECIDE_OPTIONS",
                    "decide.choice needs 2–4 options (got none)",
                    Some(&n.id),
                )),
            }
        }
        if def.key == registry::DECIDE_SCORE {
            let min = field_num_val(n, "min");
            let max = field_num_val(n, "max");
            if !(min.is_finite() && max.is_finite() && min < max) {
                errors.push(err(
                    "E_DECIDE_SCALE",
                    format!("decide.score scale must be ordered bounds min < max (got {min} … {max})"),
                    Some(&n.id),
                ));
            }
        }
        // Literal pin values.
        for pdef in &def.pins {
            if pdef.dir != Dir::In || !pdef.literal {
                continue;
            }
            if let Some(v) = n.fields.get(&pdef.name) {
                let ok = match pdef.kind {
                    PinKind::Bool => matches!(v, FieldValue::Bool(_)),
                    PinKind::Number => matches!(v, FieldValue::Num(v) if v.is_finite()),
                    PinKind::Exec => false,
                };
                if !ok {
                    let want = if pdef.kind == PinKind::Bool { "a boolean" } else { "a finite number" };
                    errors.push(err(
                        "E_LITERAL",
                        format!("input {} must be {}", pdef.name, want),
                        Some(&n.id),
                    ));
                }
            }
        }
    }
    if start_count != 1 {
        errors.push(err(
            "E_START_COUNT",
            format!("program needs exactly one start node (found {start_count})"),
            None,
        ));
    }

    let defs: HashMap<&str, &NodeDef> = by_id
        .iter()
        .filter_map(|(id, n)| registry::node_type(&n.type_).map(|d| (*id, d)))
        .collect();

    /// A resolved pin endpoint. Owned (not the registry &'static def) so
    /// `decide.choice`'s option-named exec outs — which exist per node
    /// instance, not in the registry — resolve like any static pin.
    #[derive(Clone, Copy, PartialEq)]
    struct ResolvedPin {
        dir: Dir,
        kind: PinKind,
    }

    let pin = |node_id: &str, pin_name: &str| -> Option<ResolvedPin> {
        let static_pin = defs
            .get(node_id)
            .and_then(|d| d.pins.iter().find(|p| p.name == pin_name))
            .map(|p| ResolvedPin { dir: p.dir, kind: p.kind });
        static_pin.or_else(|| {
            // decide.choice exec outs are named by the node's configured
            // options (006 P4a): one exec out per option, synthesized here.
            let def = defs.get(node_id)?;
            if def.key != registry::DECIDE_CHOICE {
                return None;
            }
            let node = by_id.get(node_id)?;
            match node.fields.get("options") {
                Some(FieldValue::List(opts)) if opts.iter().any(|o| o == pin_name) => {
                    Some(ResolvedPin { dir: Dir::Out, kind: PinKind::Exec })
                }
                _ => None,
            }
        })
    };

    let mut exec_out_count: HashMap<String, usize> = HashMap::new();
    let mut value_in_count: HashMap<String, usize> = HashMap::new();
    let mut value_edges: Vec<(&str, &str)> = Vec::new(); // (from, to)

    for e in &p.edges {
        let f = by_id.contains_key(e.from.node.as_str());
        let t = by_id.contains_key(e.to.node.as_str());
        if !f || !t {
            errors.push(err(
                "E_BAD_PIN",
                format!("edge references missing node ({} -> {})", e.from.node, e.to.node),
                None,
            ));
            continue;
        }
        let fp = pin(&e.from.node, &e.from.pin);
        let tp = pin(&e.to.node, &e.to.pin);
        if fp.is_none() || fp.map(|p| p.dir) != Some(Dir::Out) {
            errors.push(err("E_BAD_PIN", format!("bad source pin {}.{}", e.from.node, e.from.pin), Some(&e.from.node)));
        }
        if tp.is_none() || tp.map(|p| p.dir) != Some(Dir::In) {
            errors.push(err("E_BAD_PIN", format!("bad target pin {}.{}", e.to.node, e.to.pin), Some(&e.to.node)));
        }
        let (Some(fp), Some(tp)) = (fp, tp) else { continue };
        if fp.dir != Dir::Out || tp.dir != Dir::In {
            continue;
        }
        if fp.kind != tp.kind {
            errors.push(err(
                "E_KIND_MISMATCH",
                format!(
                    "pin kind mismatch: {:?} -> {:?} ({}.{} -> {}.{})",
                    fp.kind, tp.kind, e.from.node, e.from.pin, e.to.node, e.to.pin
                ),
                Some(&e.from.node),
            ));
            continue;
        }
        if fp.kind == PinKind::Exec {
            if e.from.node == e.to.node {
                errors.push(err("E_SELF_LOOP", format!("exec self-loop on {}", e.from.node), Some(&e.from.node)));
            }
            *exec_out_count.entry(format!("{}.{}", e.from.node, e.from.pin)).or_default() += 1;
        } else {
            *value_in_count.entry(format!("{}.{}", e.to.node, e.to.pin)).or_default() += 1;
            value_edges.push((&e.from.node, &e.to.node));
        }
    }
    for (key, n) in &exec_out_count {
        if *n > 1 {
            let node = key.split('.').next().unwrap_or("");
            errors.push(err("E_MULTI_OUT", format!("exec pin {key} has {n} outgoing wires (max 1)"), Some(node)));
        }
    }
    for (key, n) in &value_in_count {
        if *n > 1 {
            let node = key.split('.').next().unwrap_or("");
            errors.push(err("E_MULTI_IN", format!("input pin {key} has {n} incoming wires (max 1)"), Some(node)));
        }
    }

    // Cycle rejection over the value subgraph (iterative DFS with colors).
    let mut value_adj: HashMap<&str, Vec<&str>> = HashMap::new();
    for (from, to) in &value_edges {
        value_adj.entry(from).or_default().push(to);
    }
    // 0 unvisited, 1 in-stack, 2 done
    let mut state: HashMap<&str, u8> = HashMap::new();
    for id in defs.keys() {
        if state.get(id).copied().unwrap_or(0) != 0 {
            continue;
        }
        // stack of (node, next-child-index)
        let mut stack: Vec<(&str, usize)> = vec![(id, 0)];
        state.insert(id, 1);
        'dfs: while let Some((cur, child)) = stack.last_mut() {
            let children = value_adj.get(cur).map(|v| v.as_slice()).unwrap_or(&[]);
            if *child >= children.len() {
                state.insert(cur, 2);
                stack.pop();
                continue;
            }
            let next = children[*child];
            *child += 1;
            match state.get(next).copied().unwrap_or(0) {
                1 => {
                    errors.push(err("E_CYCLE", format!("value graph has a cycle through {next}"), Some(next)));
                    break 'dfs;
                }
                0 => {
                    state.insert(next, 1);
                    stack.push((next, 0));
                }
                _ => {}
            }
        }
    }

    // Checked math where static: a div/mod whose divisor reads 0 without a
    // wire (literal 0 or unwired fallback) is refused up front.
    for (id, n) in &by_id {
        let Some(def) = defs.get(id) else { continue };
        if def.key != "value.div" && def.key != "value.mod" {
            continue;
        }
        let wired = p.edges.iter().any(|e| e.to.node == **id && e.to.pin == "b");
        if wired {
            continue;
        }
        let b = n.fields.get("b");
        let zero = match b {
            None => true, // unwired literal fallback is 0
            Some(FieldValue::Num(v)) => *v == 0.0,
            _ => false,
        };
        if zero {
            errors.push(err(
                "E_DIV_ZERO",
                format!("{} divides by a static zero: wire input b to a non-zero divisor", def.key),
                Some(id),
            ));
        }
    }

    if !errors.is_empty() {
        // Deterministic refusal order: per-node errors sort by node id then
        // code (then message as a total-order tiebreak); program-level errors
        // (no node) trail. HashMap iteration order must never leak into a
        // refusal string.
        errors.sort_by(|a, b| error_sort_key(a).cmp(&error_sort_key(b)));
        return Err(errors);
    }

    // Build compiled form.
    let mut nodes: HashMap<String, CompiledNode> = HashMap::new();
    let mut start_id = String::new();
    for n in &p.nodes {
        let def = defs.get(n.id.as_str()).expect("validated");
        let mut inputs: HashMap<String, InputBinding> = HashMap::new();
        for pdef in &def.pins {
            if pdef.dir != Dir::In {
                continue;
            }
            let literal = if pdef.literal {
                match n.fields.get(&pdef.name) {
                    Some(v) => Some(v.clone()),
                    None => Some(match pdef.kind {
                        PinKind::Bool => FieldValue::Bool(false),
                        _ => FieldValue::Num(LITERAL_FALLBACK_NUM),
                    }),
                }
            } else {
                None
            };
            inputs.insert(pdef.name.to_owned(), InputBinding { wire: None, literal });
        }
        let mut exec_out: HashMap<String, Option<String>> = HashMap::new();
        for pdef in &def.pins {
            if pdef.dir == Dir::Out && pdef.kind == PinKind::Exec {
                exec_out.insert(pdef.name.to_owned(), None);
            }
        }
        // decide.choice: one exec out per configured option (006 P4a) —
        // the outs exist per node instance, named by the option strings.
        if def.key == registry::DECIDE_CHOICE {
            if let Some(FieldValue::List(opts)) = n.fields.get("options") {
                for o in opts {
                    exec_out.insert(o.clone(), None);
                }
            }
        }
        let fields: HashMap<String, FieldValue> = def
            .fields
            .iter()
            .filter_map(|f| n.fields.get(&f.key).map(|v| (f.key.to_owned(), v.clone())))
            .collect();
        let compiled = CompiledNode {
            id: n.id.clone(),
            key: def.key.as_str(),
            ticks: def.ticks,
            inputs,
            exec_out,
            fields,
        };
        if def.key == START {
            start_id = n.id.clone();
        }
        nodes.insert(n.id.clone(), compiled);
    }
    for e in &p.edges {
        let (Some(fp), Some(tp)) = (pin(&e.from.node, &e.from.pin), pin(&e.to.node, &e.to.pin)) else {
            continue;
        };
        if fp.kind != tp.kind {
            continue;
        }
        let from = nodes.get_mut(&e.from.node).expect("validated");
        if fp.kind == PinKind::Exec {
            from.exec_out.insert(e.from.pin.clone(), Some(e.to.node.clone()));
        }
    }
    // Wire the value side: from-node's out pin -> to-node's input binding.
    for e in &p.edges {
        let (Some(fp), Some(tp)) = (pin(&e.from.node, &e.from.pin), pin(&e.to.node, &e.to.pin)) else {
            continue;
        };
        if fp.kind == PinKind::Exec || fp.kind != tp.kind {
            continue;
        }
        let to = nodes.get_mut(&e.to.node).expect("validated");
        if let Some(b) = to.inputs.get_mut(&e.to.pin) {
            b.wire = Some((e.from.node.clone(), e.from.pin.clone()));
        }
    }

    Ok(CompiledProgram { nodes, start_id, source: String::new() })
}
