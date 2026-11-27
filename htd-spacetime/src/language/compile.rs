//! Validate and compile a program. Refuses anything that would run unsafely,
//! with structured refusal codes (`E_*`) plus human text — the editor renders
//! the text, the push API and tests match the codes.

use super::registry::{self, Dir, FieldKind, NodeDef, PinKind, START};
use super::types::{
    CompiledNode, CompiledProgram, EdgeJson, FieldValue, InputBinding, NodeJson, ProgramJson,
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
        // The canary (019 P4.6): a catalog key the runtime does not
        // implement refuses the publish — a program whose node the runtime
        // lacks must fail here, never no-op mid-wave.
        if !registry::is_implemented(&n.type_) {
            errors.push(err(
                "E_UNKNOWN_NODE",
                format!(
                    "node type {} is in the catalog but has no runtime implementation",
                    n.type_
                ),
                Some(&n.id),
            ));
            continue;
        }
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
                    // `any` (value.if branches): a number or a bool literal;
                    // a weapon literal does not exist.
                    PinKind::Any => {
                        matches!(v, FieldValue::Bool(_))
                            || matches!(v, FieldValue::Num(v) if v.is_finite())
                    }
                    PinKind::Weapon | PinKind::Exec => false,
                };
                if !ok {
                    let want = match pdef.kind {
                        PinKind::Bool => "a boolean",
                        PinKind::Any => "a boolean or a finite number",
                        _ => "a finite number",
                    };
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

    // ---- value.if typing (016 P4.4/D7): the `any` pins resolve to one
    // shared value kind — number, bool or weapon — through the wiring. A
    // branch mismatch, or a node with no derivable type, refuses.
    let mut kind_memo: HashMap<(String, String), Option<PinKind>> = HashMap::new();
    let mut kind_active: std::collections::HashSet<(String, String)> = std::collections::HashSet::new();
    /// The resolved value kind behind one pin endpoint. `Any` pins resolve
    /// through their wiring: an input reads its wire's source kind, else
    /// its literal's kind; `value.if`'s out unifies its two branch kinds.
    /// None = untypeable. `kind_active` breaks resolution cycles (real
    /// value cycles are refused by the DFS below regardless).
    fn resolve_kind(
        defs: &HashMap<&str, &NodeDef>,
        by_id: &HashMap<&str, &NodeJson>,
        edges: &[EdgeJson],
        node: &str,
        pin_name: &str,
        memo: &mut HashMap<(String, String), Option<PinKind>>,
        active: &mut std::collections::HashSet<(String, String)>,
    ) -> Option<PinKind> {
        let key = (node.to_owned(), pin_name.to_owned());
        if let Some(v) = memo.get(&key) {
            return *v;
        }
        if !active.insert(key.clone()) {
            return None;
        }
        let result = (|| {
            let def = defs.get(node)?;
            let pin = def.pins.iter().find(|p| p.name == pin_name)?;
            if pin.kind != PinKind::Any {
                return Some(pin.kind);
            }
            // An `any` input: the wire's source kind wins over the literal.
            if let Some(e) = edges.iter().find(|e| e.to.node == node && e.to.pin == pin_name) {
                return resolve_kind(defs, by_id, edges, &e.from.node, &e.from.pin, memo, active);
            }
            // `value.if`'s polymorphic out: unify the two branch kinds.
            if def.key == registry::IF_VALUE && pin.dir == Dir::Out {
                let then_k =
                    resolve_kind(defs, by_id, edges, node, "then", memo, active);
                let else_k =
                    resolve_kind(defs, by_id, edges, node, "else", memo, active);
                return match (then_k, else_k) {
                    (Some(a), Some(b)) if a == b => Some(a),
                    _ => None,
                };
            }
            // An `any` input with no wire: the literal's kind, if any.
            let n = by_id.get(node)?;
            match n.fields.get(pin_name) {
                Some(FieldValue::Bool(_)) => Some(PinKind::Bool),
                Some(FieldValue::Num(v)) if v.is_finite() => Some(PinKind::Number),
                _ => None,
            }
        })();
        active.remove(&key);
        memo.insert(key, result);
        result
    }
    /// The resolved kind an edge may carry: static kinds must match, `any`
    /// endpoints resolve through the wiring. Static mismatch stays a
    /// refusal (the kinds simply differ).
    fn edge_kind_ok(
        defs: &HashMap<&str, &NodeDef>,
        by_id: &HashMap<&str, &NodeJson>,
        edges: &[EdgeJson],
        from: &str,
        from_pin: &str,
        from_static: PinKind,
        to: &str,
        to_pin: &str,
        to_static: PinKind,
        memo: &mut HashMap<(String, String), Option<PinKind>>,
        active: &mut std::collections::HashSet<(String, String)>,
    ) -> bool {
        if from_static != PinKind::Any && to_static != PinKind::Any {
            return from_static == to_static;
        }
        let fk = resolve_kind(defs, by_id, edges, from, from_pin, memo, active);
        let tk = resolve_kind(defs, by_id, edges, to, to_pin, memo, active);
        match (fk, tk) {
            (Some(a), Some(b)) => a == b,
            _ => false,
        }
    }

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
        if !edge_kind_ok(
            &defs,
            &by_id,
            &p.edges,
            &e.from.node,
            &e.from.pin,
            fp.kind,
            &e.to.node,
            &e.to.pin,
            tp.kind,
            &mut kind_memo,
            &mut kind_active,
        ) {
            // An untypeable value.if out reports once, at the node (the
            // typed-if pass below) — not again on every edge it feeds.
            let untypeable_if = fp.kind == PinKind::Any
                && defs
                    .get(e.from.node.as_str())
                    .map(|d| d.key == registry::IF_VALUE)
                    .unwrap_or(false)
                && resolve_kind(
                    &defs,
                    &by_id,
                    &p.edges,
                    &e.from.node,
                    &e.from.pin,
                    &mut kind_memo,
                    &mut kind_active,
                )
                .is_none();
            if !untypeable_if {
                errors.push(err(
                    "E_KIND_MISMATCH",
                    format!(
                        "pin kind mismatch: {:?} -> {:?} ({}.{} -> {}.{})",
                        fp.kind, tp.kind, e.from.node, e.from.pin, e.to.node, e.to.pin
                    ),
                    Some(&e.from.node),
                ));
            }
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

    // Typed value.if (016 D7): every conditional resolves to one shared
    // branch kind. Nothing derivable (nothing wired, no literals) refuses —
    // an untyped conditional is exactly the mismatch the node exists to
    // prevent. Runs after the cycle DFS so a genuine cycle reports E_CYCLE.
    for (id, def) in &defs {
        if def.key != registry::IF_VALUE {
            continue;
        }
        if resolve_kind(&defs, &by_id, &p.edges, id, "out", &mut kind_memo, &mut kind_active)
            .is_none()
        {
            errors.push(err(
                "E_KIND_MISMATCH",
                "value.if branches must share one value type — wire then/else to values of the same kind (number, bool or weapon)",
                Some(id),
            ));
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
    // `any` edges resolve through the same typing the refusal pass used —
    // static equality would silently drop every value.if wire.
    for e in &p.edges {
        let (Some(fp), Some(tp)) = (pin(&e.from.node, &e.from.pin), pin(&e.to.node, &e.to.pin)) else {
            continue;
        };
        if fp.kind == PinKind::Exec {
            continue;
        }
        if !edge_kind_ok(
            &defs,
            &by_id,
            &p.edges,
            &e.from.node,
            &e.from.pin,
            fp.kind,
            &e.to.node,
            &e.to.pin,
            tp.kind,
            &mut kind_memo,
            &mut kind_active,
        ) {
            continue;
        }
        let to = nodes.get_mut(&e.to.node).expect("validated");
        if let Some(b) = to.inputs.get_mut(&e.to.pin) {
            b.wire = Some((e.from.node.clone(), e.from.pin.clone()));
        }
    }

    Ok(CompiledProgram { nodes, start_id, source: String::new() })
}
