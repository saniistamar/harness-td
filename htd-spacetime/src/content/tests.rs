//! The content's validation gate, moved from the retired content kernel's
//! test suite (019 P1.3). The names are the record: the constructor in
//! `htd-spacetime/src/content/mod.rs` enforces these same invariants at
//! parse time; these tests keep them visible and pinned. The six-copy and
//! schema-copy tests retired with the copies — the shape gate now lives
//! in `tests/schema.rs` against `data/schema`.

use crate::content::{Content, Effect, Glyph, Tag};
use crate::language::registry::PinKind;
use crate::language::types::{Group, Program};

fn content() -> &'static Content {
    Content::shared()
}

// ---- shape ----

#[test]
fn content_parses_with_the_authored_counts() {
    let c = content();
    assert_eq!(c.version, 1);
    assert_eq!(c.enemies.len(), 4);
    assert_eq!(c.squads.len(), 8);
    assert_eq!(c.weapons.len(), 4);
    assert_eq!(c.tech_tree.len(), 18, "16 authored nodes + the two cap ladders");
    assert_eq!(c.waves.anchors.len(), 5);
    assert_eq!(c.cooldown_ticks(), 40, "the one global slot cooldown X");
    assert_eq!(c.nodes.len(), 38, "34 language nodes + the four weapon descriptors");
    assert_eq!(c.scorecard.situations.len(), 8);
    assert_eq!(c.scorecard.programs.len(), 6);
    assert_eq!(c.energy_cap_base, 18);
    assert_eq!(c.economy.wallet_start, 30);
    assert_eq!(c.economy.post_budget_per_tick, 4, "R20's post budget lands with the key");
    assert_eq!(c.bosses.len(), 3, "the pool is one entry per modifier kind (D9)");
    assert_eq!(c.boss_wave_every, 10, "the boss cadence (D9's count rule, data)");
    assert_eq!(c.carrier_step, 20, "one more carrier every 20 waves (D9)");
    assert_eq!(c.carrier_cap, 6, "the carrier cap (D9)");
}

#[test]
fn ids_and_keys_are_unique() {
    let c = content();
    let unique = |names: &[String]| {
        let mut sorted = names.to_vec();
        sorted.sort();
        sorted.dedup();
        assert_eq!(sorted.len(), names.len(), "duplicates in {names:?}");
    };
    unique(&c.enemies.iter().map(|e| e.id.clone()).collect::<Vec<_>>());
    unique(&c.squads.iter().map(|s| s.id.clone()).collect::<Vec<_>>());
    unique(&c.weapons.iter().map(|w| w.id.clone()).collect::<Vec<_>>());
    unique(&c.tech_tree.iter().map(|t| t.id.clone()).collect::<Vec<_>>());
    unique(&c.waves.anchors.iter().map(|w| w.wave.to_string()).collect::<Vec<_>>());
    unique(&c.nodes.iter().map(|n| n.key.clone()).collect::<Vec<_>>());
    for node in &c.nodes {
        unique(&node.pins.iter().map(|p| p.name.clone()).collect::<Vec<_>>());
        unique(&node.fields.iter().map(|f| f.key.clone()).collect::<Vec<_>>());
    }
    unique(
        &c.scorecard
            .programs
            .iter()
            .map(|p| p.name.clone())
            .collect::<Vec<_>>(),
    );
}

#[test]
fn glyphs_and_tags_round_trip_through_the_enum() {
    let c = content();
    assert_eq!(c.enemy("chaser").unwrap().glyph, Glyph::Triangle);
    assert_eq!(c.enemy("swarm").unwrap().glyph, Glyph::Fork);
    assert_eq!(c.enemy("tank").unwrap().glyph, Glyph::Hexagon);
    assert_eq!(c.enemy("shield").unwrap().glyph, Glyph::Ring);
    // The authored tag strings are exactly the Tag variant spellings.
    for enemy in &c.enemies {
        for tag in &enemy.tags {
            let round: Vec<Tag> =
                serde_json::from_str(&format!("[\"{}\", \"{}\"]", tag.as_str(), tag.as_str()))
                    .unwrap();
            assert_eq!(&round[0], tag);
            assert_eq!(round[1].as_str(), tag.as_str());
        }
    }
}

/// The glyph coverage (019 P7.4): the closed enum is fully covered by the
/// four archetypes, one body each — every glyph reads exactly one enemy at
/// board scale, and no two archetypes share a silhouette.
#[test]
fn the_four_archetypes_cover_the_glyph_enum() {
    let c = content();
    let order = |g: Glyph| match g {
        Glyph::Triangle => 0,
        Glyph::Fork => 1,
        Glyph::Hexagon => 2,
        Glyph::Ring => 3,
    };
    let mut seen: Vec<(usize, &str)> =
        c.enemies.iter().map(|e| (order(e.glyph), e.id.as_str())).collect();
    seen.sort();
    assert_eq!(
        seen.iter().map(|(o, _)| *o).collect::<Vec<_>>(),
        vec![0, 1, 2, 3],
        "the archetypes cover the closed glyph vocabulary one-to-one: {seen:?}"
    );
    for enemy in &c.enemies {
        for other in &c.enemies {
            if enemy.id != other.id {
                assert_ne!(
                    enemy.hitbox, other.hitbox,
                    "{} and {} share a silhouette",
                    enemy.id, other.id
                );
            }
        }
    }
}

/// The formation read (019 P7.4): every squad profile carries a distinct
/// formation shape. The shapes compare centroid-relative on a 5-unit grid,
/// enemy kinds aside — glyph and composition separate what geometry rhymes.
#[test]
fn every_squad_profile_carries_a_distinct_formation() {
    let c = content();
    let shape = |s: &crate::content::Squad| -> Vec<(i64, i64)> {
        let n = s.members.len() as f64;
        let cx = s.members.iter().map(|m| m.x).sum::<f64>() / n;
        let cy = s.members.iter().map(|m| m.y).sum::<f64>() / n;
        let mut grid: Vec<(i64, i64)> = s
            .members
            .iter()
            .map(|m| (((m.x - cx) / 5.0).round() as i64, ((m.y - cy) / 5.0).round() as i64))
            .collect();
        grid.sort();
        grid
    };
    let shapes: Vec<(&str, Vec<(i64, i64)>)> =
        c.squads.iter().map(|s| (s.id.as_str(), shape(s))).collect();
    for (id, shape) in &shapes {
        for (other_id, other) in &shapes {
            if id != other_id {
                assert_ne!(
                    shape, other,
                    "{id} and {other_id} author the same formation shape"
                );
            }
        }
    }
}

/// The read at the w10 density (019 P7.4/D6): at wave 10 the whole war
/// coexists on one field — the spawns fire within a cooldown band, walk in
/// over their delays, and walk out slowly — so no stagger thins the read.
/// The identification is carried entirely by glyph and shape: the squads
/// the plan fields at the neutral beat carry pairwise-distinct formations,
/// each spanning a bounded rim arc (the authored grid keeps a squad's
/// lateral half-angle under 7°) and completing within 3 s of its slot
/// firing.
#[test]
fn the_formations_read_at_the_w10_density() {
    let c = content();
    let candidates: Vec<usize> = (0..c.squads.len()).collect();
    let plan =
        crate::world::plan_for(10, &candidates, &[crate::world::DefenseProfile::default()], 2026);
    assert!(plan.spawns.len() >= 2, "w10 fields a real war");
    // The formation bounds are roster-wide: every authored squad fits a
    // readable rim arc and completes fast.
    for squad in &c.squads {
        let extent = squad.members.iter().map(|m| (m.x - 150.0).abs()).fold(0.0f64, f64::max);
        let half_angle = extent.atan2(crate::geom::ARENA_RADIUS).to_degrees();
        assert!(
            half_angle <= 7.0,
            "{} spans {half_angle}° of rim arc — past the readable window",
            squad.id
        );
        let window = squad.members.iter().map(|m| m.delay).fold(0.0f64, f64::max);
        assert!(
            window <= 3.0,
            "{} completes in {window}s — past the formation window",
            squad.id
        );
    }
    // At the beat, the co-present squads separate by shape, and their
    // formation windows all overlap: the war forms as one density, so the
    // shapes must do the identifying.
    let shape = |s: &crate::content::Squad| -> Vec<(i64, i64)> {
        let n = s.members.len() as f64;
        let cx = s.members.iter().map(|m| m.x).sum::<f64>() / n;
        let cy = s.members.iter().map(|m| m.y).sum::<f64>() / n;
        let mut grid: Vec<(i64, i64)> = s
            .members
            .iter()
            .map(|m| (((m.x - cx) / 5.0).round() as i64, ((m.y - cy) / 5.0).round() as i64))
            .collect();
        grid.sort();
        grid
    };
    let present: Vec<&crate::content::Squad> =
        plan.spawns.iter().map(|s| &c.squads[s.squad]).collect();
    // At the beat the war coexists: every squad walks in fast (the delays,
    // ≤ 3 s) and walks out slowly (the rim-to-Core walk at the record
    // speeds), so the whole roster shares the field for hundreds of ticks —
    // the read never thins, and the shapes must do the identifying.
    let mut walk_in_max = 0u32;
    let mut walk_out_min = f64::INFINITY;
    for spawn in &plan.spawns {
        let squad = &c.squads[spawn.squad];
        let delay = squad.members.iter().map(|m| m.delay).fold(0.0f64, f64::max);
        walk_in_max = walk_in_max.max(spawn.tick + (delay * crate::world::TICKS_PER_SEC as f64).round() as u32);
        let slowest = squad
            .members
            .iter()
            .map(|m| c.enemy(&m.enemy).expect("a member enemy").speed)
            .fold(f64::INFINITY, f64::min);
        walk_out_min = walk_out_min.min(spawn.tick as f64 + crate::geom::ARENA_RADIUS / slowest);
    }
    assert!(
        (walk_in_max as f64) <= walk_out_min,
        "w10 thins before it forms: walk-in {walk_in_max} vs walk-out {walk_out_min}"
    );
    for (i, squad) in present.iter().enumerate() {
        for (j, other) in present.iter().enumerate() {
            if i != j && squad.id != other.id {
                assert_ne!(
                    shape(squad),
                    shape(other),
                    "{} and {} co-present at w10 with the same formation shape",
                    squad.id,
                    other.id
                );
            }
        }
    }
}

// ---- references ----

#[test]
fn squad_members_reference_enemies() {
    let c = content();
    assert_eq!(c.squads.len(), 8, "the scorecard roster's eight situations");
    for squad in &c.squads {
        // The formation premium is non-negative (the constructor pins it):
        // cost ≥ the members' point sum.
        let points: u32 =
            squad.members.iter().map(|m| c.enemy(&m.enemy).unwrap().points).sum();
        assert!(
            squad.cost >= points,
            "{} cost {} under its members' {points} points",
            squad.id,
            squad.cost
        );
        for member in &squad.members {
            assert!(
                c.enemy(&member.enemy).is_some(),
                "{} member {} is not an enemy id",
                squad.id,
                member.enemy
            );
        }
    }
}

#[test]
fn scorecard_situations_resolve_to_squad_ids() {
    let c = content();
    assert_eq!(c.scorecard.situations.len(), 8);
    for situation in &c.scorecard.situations {
        assert!(
            c.squads.iter().any(|s| &s.id == situation),
            "situation {situation} is not a squad id"
        );
    }
}

#[test]
fn tech_prerequisites_resolve_and_the_graph_is_acyclic() {
    let c = content();
    for node in &c.tech_tree {
        for prereq in &node.prerequisites {
            assert!(
                c.tech_tree.iter().any(|t| &t.id == prereq),
                "{} requires unknown tech node {prereq}",
                node.id
            );
        }
    }
    // Acyclic: every node's tier must exceed every prerequisite's tier.
    for node in &c.tech_tree {
        for prereq in &node.prerequisites {
            let p = c.tech_tree.iter().find(|t| &t.id == prereq).unwrap();
            assert!(
                node.tier > p.tier,
                "{} tier {} does not exceed prerequisite {} tier {}",
                node.id,
                node.tier,
                prereq,
                p.tier
            );
        }
    }
}

#[test]
fn tech_effects_and_node_unlocks_resolve() {
    let c = content();
    for node in &c.tech_tree {
        match &node.effect {
            Effect::RaiseEnergyCap { .. } | Effect::RaiseTowerCap { .. } => {}
            Effect::UnlockWeapon { weapon } => assert!(
                c.weapons.iter().any(|w| &w.id == weapon),
                "{} unlocks unknown weapon {weapon}",
                node.id
            ),
            Effect::UnlockNode { node: key } => assert!(
                c.node_def(key).is_some(),
                "{} unlocks unknown node {key}",
                node.id
            ),
        }
    }
    for def in &c.nodes {
        if let Some(unlock) = &def.unlock {
            assert!(
                c.tech_tree.iter().any(|t| &t.id == unlock),
                "{} unlocked by unknown tech node {unlock}",
                def.key
            );
        }
    }
}

#[test]
fn program_type_keys_and_field_values_resolve() {
    let c = content();
    for reference in &c.scorecard.programs {
        check_program(&c, &reference.program, reference.implemented);
    }
    let wave = c
        .scorecard
        .programs
        .iter()
        .find(|p| p.name == "wave")
        .expect("the wave fixture exists");
    assert!(
        wave.implemented,
        "the wave cone is delivered: the fixture loads like any program"
    );
}

fn check_program(c: &Content, program: &Program, implemented: bool) {
    for node in &program.nodes {
        let def = c.node_def(&node.type_key).unwrap_or_else(|| {
            panic!(
                "program node {} has unknown type key {}",
                node.id, node.type_key
            )
        });
        for (key, value) in &node.fields {
            if let Some(field) = def.fields.iter().find(|f| f.key == *key) {
                if field.kind == crate::language::types::FieldKind::Enum {
                    if let Some(text) = value.as_str() {
                        if implemented {
                            assert!(
                                field.options.iter().any(|o| o.as_str() == text),
                                "program node {} field {} value {} is not a catalog option",
                                node.id,
                                key,
                                text
                            );
                        }
                    }
                }
            }
        }
    }
    let ids: Vec<_> = program.nodes.iter().map(|n| n.id.as_str()).collect();
    for edge in &program.edges {
        assert!(ids.contains(&edge.from.as_str()), "edge from {} missing", edge.from);
        assert!(ids.contains(&edge.to.as_str()), "edge to {} missing", edge.to);
    }
}

// ---- waves ----

#[test]
fn wave_anchors_are_monotonic_and_satisfy_the_identity() {
    let c = content();
    let mut waves = c.waves.anchors.clone();
    waves.sort_by_key(|w| w.wave);
    assert_eq!(waves[0].wave, 1, "the ladder anchors at wave 1");
    for pair in waves.windows(2) {
        assert!(pair[0].budget < pair[1].budget, "budget strictly increases");
        assert!(
            pair[0].points_per_slot < pair[1].points_per_slot,
            "points per slot strictly increases"
        );
    }
    for wave in &waves {
        let identity = wave.slots as f64 * wave.points_per_slot;
        assert!(
            (identity - wave.budget as f64).abs() < 1e-6,
            "w{} budget {} != slots {} × points_per_slot {}",
            wave.wave,
            wave.budget,
            wave.slots,
            wave.points_per_slot
        );
    }
    let w8 = waves.iter().find(|w| w.wave == 8).unwrap();
    assert!(
        (w8.points_per_slot - 84.0 / 5.0).abs() < 1e-12,
        "w8 is 84 points over 5 slots"
    );
}

#[test]
fn every_wave_affords_its_slots_of_the_cheapest_squad() {
    let c = content();
    let cheapest = c.squads.iter().map(|s| s.cost).min().unwrap();
    for wave in &c.waves.anchors {
        assert!(
            wave.budget >= wave.slots * cheapest,
            "w{} budget {} cannot fill {} slots at {cheapest} points",
            wave.wave,
            wave.budget,
            wave.slots
        );
    }
}

#[test]
fn every_squad_is_affordable_at_some_anchor() {
    let c = content();
    for squad in &c.squads {
        assert!(
            c.waves.anchors.iter().any(|w| w.budget >= squad.cost),
            "{} costs {} and is never affordable in the authored act",
            squad.id,
            squad.cost
        );
    }
}

// ---- the wave formula (019 P2.5) ----

#[test]
fn wave_params_interpolate_between_the_anchors() {
    let c = content();
    // Anchors exact.
    assert_eq!(c.wave_params(1), (12, 2));
    assert_eq!(c.wave_params(3), (24, 3));
    assert_eq!(c.wave_params(5), (60, 5));
    assert_eq!(c.wave_params(8), (84, 5));
    assert_eq!(c.wave_params(10), (120, 6));
    // Linear interpolation, both values rounding down.
    assert_eq!(c.wave_params(2), (18, 2), "w2 is halfway between w1 and w3: 2.5 slots floor");
    assert_eq!(c.wave_params(4), (42, 4));
    assert_eq!(c.wave_params(6), (68, 5));
    assert_eq!(c.wave_params(7), (76, 5));
    assert_eq!(c.wave_params(9), (102, 5), "w9 is halfway between w8 and w10: 5.5 slots floor");
}

#[test]
fn the_extrapolation_grows_budget_and_tracks_slots_past_the_last_anchor() {
    let c = content();
    // 019 D4: past w10 P += 12 per wave; S = ⌊P / pps10⌋.
    assert_eq!(c.wave_params(11), (132, 6), "132/20 floors to 6");
    assert_eq!(c.wave_params(15), (180, 9));
    assert_eq!(c.wave_params(20), (240, 12));
    assert_eq!(c.wave_params(30), (360, 18));
}

/// The trickle test (019 P7.1): the slot machinery holds across the whole
/// endless run. Every wave keeps S ≥ 2 and the base cadence
/// g = max(1, ⌊X/S⌋) ≥ 1 with the feasibility rule intact, and the
/// extrapolated plans — through the S = X crossing (S reaches 40 at w68)
/// and past it — still book per-slot gaps ≥ X with at most one pair.
#[test]
fn the_trickle_holds_across_the_extrapolation() {
    let c = content();
    let x = c.cooldown_ticks() as u32;
    let cheapest = c.squads.iter().map(|s| s.cost).min().unwrap();
    for wave in 1..=100 {
        let (budget, slots) = c.wave_params(wave);
        assert!(slots >= 2, "w{wave} carries at least two slots: {slots}");
        // The base cadence g = max(1, ⌊X/S⌋) never collapses below one
        // tick — past S = X the wave lengthens instead of double-firing
        // (019 D4).
        let g = std::cmp::max(1, x / slots);
        assert!(g >= 1, "w{wave} cadence {g} collapsed");
        // The plan's feasibility rule survives the extrapolation.
        assert!(
            budget >= slots * cheapest,
            "w{wave} budget {budget} cannot fill {slots} slots at {cheapest} points"
        );
    }
    // The plan-level trickle on the extrapolation: per-slot gaps ≥ X, the
    // ⌊s·X/S⌋ first-readies, at most one spawn per tick except the single
    // pair. w68 is the crossing (P 804 over S 40); w69+ run past it.
    for wave in [31u32, 45, 65, 67, 68, 69, 80, 100] {
        let (_, slots) = c.wave_params(wave);
        let candidates: Vec<usize> = (0..c.squads.len()).collect();
        let plan =
            crate::world::plan_for(wave, &candidates, &[crate::world::DefenseProfile::default()], 0xABCD);
        assert!(!plan.spawns.is_empty(), "w{wave}: the plan buys within the budget");
        let mut per_slot: Vec<Vec<u32>> = vec![Vec::new(); slots as usize];
        let mut per_tick: std::collections::HashMap<u32, u32> = std::collections::HashMap::new();
        for spawn in &plan.spawns {
            per_slot[spawn.slot as usize].push(spawn.tick);
            *per_tick.entry(spawn.tick).or_insert(0) += 1;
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
        assert!(
            per_tick.values().all(|n| *n <= 2),
            "w{wave}: no tick fires more than two spawns"
        );
        assert!(
            per_tick.values().filter(|n| **n >= 2).count() <= 1,
            "w{wave}: at most one pair per plan, got {:?}",
            per_tick
        );
    }
}

#[test]
fn the_shield_record_authors_its_front_arc() {
    let c = content();
    assert_eq!(c.enemy("shield").unwrap().shield_arc(), 120.0);
    // Absent on the unarmored bodies — the default carries them.
    assert_eq!(c.enemy("chaser").unwrap().shield_arc_deg, None);
    assert_eq!(c.enemy("chaser").unwrap().shield_arc(), 120.0);
}

#[test]
fn squad_scores_are_authored_positive_weights() {
    let c = content();
    for squad in &c.squads {
        assert!(squad.score >= 1, "{} carries an authored score", squad.id);
    }
}

#[test]
fn every_squad_opens_with_a_delay_zero_member() {
    // The wave ends when its spawns have fired and the field clears; an
    // all-delayed squad would end the wave before it arrived.
    let c = content();
    for squad in &c.squads {
        assert!(
            squad.members.iter().any(|m| m.delay == 0.0),
            "{} opens with no member",
            squad.id
        );
    }
}

#[test]
fn hitbox_radii_derive_from_the_authored_paths() {
    use crate::world::hitbox_radius;
    let c = content();
    // The enclosing-circle radii of the authored outlines (farthest vertex
    // from the path origin) — the sim's collision circles are the records',
    // not a hand table.
    let chaser = hitbox_radius(&c.enemy("chaser").unwrap().hitbox);
    assert!((chaser - 28.0f64.hypot(24.0)).abs() < 1e-9, "chaser radius {chaser}");
    let tank = hitbox_radius(&c.enemy("tank").unwrap().hitbox);
    assert!((tank - 32.0f64.hypot(18.0)).abs() < 1e-9, "tank radius {tank}");
    let swarm = hitbox_radius(&c.enemy("swarm").unwrap().hitbox);
    assert!((swarm - 22.0f64.hypot(28.0)).abs() < 1e-9, "swarm radius {swarm}");
    let shield = hitbox_radius(&c.enemy("shield").unwrap().hitbox);
    assert!((shield - 34.0f64.hypot(24.0)).abs() < 1e-9, "shield radius {shield}");
}

// ---- energy ----

#[test]
fn energy_is_positive() {
    let c = content();
    for weapon in &c.weapons {
        assert!(weapon.energy > 0, "weapon {} has no energy cost", weapon.id);
    }
    for node in &c.nodes {
        assert!(node.energy > 0, "node {} has no energy cost", node.key);
    }
}

#[test]
fn flow_nodes_have_ticks_and_value_nodes_do_not() {
    let c = content();
    for node in &c.nodes {
        match node.group {
            Group::Flow => assert!(
                node.ticks.is_some() || node.key == "flow.wait" || node.key == "flow.move",
                "flow node {} needs an intrinsic (or declared dynamic) cost marker",
                node.key
            ),
            Group::Value => assert!(
                node.ticks.is_none(),
                "value node {} must stay free of tick costs",
                node.key
            ),
        }
    }
    // The dynamic-cost flow nodes are exactly wait and move; the rest are
    // intrinsic numbers, with start free.
    let dynamic: Vec<String> = c
        .nodes
        .iter()
        .filter(|n| n.group == Group::Flow && (n.ticks == Some(0) || n.ticks.is_none()))
        .map(|n| n.key.clone())
        .collect();
    assert_eq!(
        dynamic,
        vec!["flow.start", "flow.wait", "flow.move"],
        "only start (0), wait and move carry no fixed tick cost"
    );
    assert_eq!(
        c.node_def("flow.rotate").unwrap().ticks,
        Some(6),
        "rotate keeps the 6-tick cost the sim pins"
    );
    assert_eq!(c.node_def("decide.noul").unwrap().ticks, Some(40));
}

#[test]
fn reference_program_draws_fit_the_energy_cap() {
    let c = content();
    // The 016-language fixtures' draws (019 P4.5): every node's catalog
    // energy — descriptor nodes included — plus each wired weapon's record
    // energy.
    let expected = [
        ("beam", 4.0 + 6.0),
        ("bullet", 4.0 + 3.0),
        ("wave", 4.0 + 4.0),
        ("grenade", 4.0 + 5.0),
        ("mixed", 9.0 + 6.0 + 5.0),
        ("boot", 2.0),
    ];
    // A fresh purse's first energyTier tier: the data base plus the energy
    // ladder's raise (027 D6/R29; the R22 data pass folds it into the
    // base). mixed draws 20 — it needs the one tier.
    let first_tier_cap = c.energy_cap_base
        + c.tech_tree
            .iter()
            .filter(|t| t.ladder.is_some())
            .find_map(|t| match t.effect {
                crate::content::Effect::RaiseEnergyCap { amount } => Some(amount),
                _ => None,
            })
            .expect("data/game: the energy ladder authors a cap raise");
    for reference in &c.scorecard.programs {
        let draw = c.program_energy_draw(&reference.program);
        let want = expected.iter().find(|(n, _)| *n == reference.name).unwrap().1;
        assert_eq!(
            draw, want,
            "{} draws {draw}, expected {want} (nodes + wired weapon records)",
            reference.name
        );
        assert!(
            draw <= first_tier_cap as f64,
            "{} draws {draw} over a fresh purse's first ladder tier {first_tier_cap}",
            reference.name,
        );
    }
}

// ---- language options ----

#[test]
fn fire_and_lead_take_weapons_and_target_stays_the_policy_node() {
    use crate::language::registry::{IF_VALUE, PROJECTILES};
    let c = content();
    // fire and lead take a weapon PIN; the projectile enum field retired
    // (016 D3/D5).
    for key in ["flow.fire", "value.lead"] {
        let def = c.node_def(key).unwrap();
        assert!(
            def.pins.iter().any(|p| p.name == "weapon" && p.kind == PinKind::Weapon),
            "{key} inputs a weapon descriptor"
        );
        assert!(
            def.fields.iter().all(|f| f.key != "projectile"),
            "{key} carries no projectile field"
        );
    }
    // The descriptor nodes are the catalog families; each resolves to its
    // weapon record, whose lead rides the 016 D5 vocabulary.
    for key in ["weapon.beam", "weapon.bullet", "weapon.wave", "weapon.grenade"] {
        let weapon = c
            .weapon_for_descriptor(key)
            .unwrap_or_else(|| panic!("{key} resolves to a weapon record"));
        assert!(
            ["direct", "speed", "none"].contains(&weapon.lead_key()),
            "{} carries lead {}",
            weapon.id,
            weapon.lead_key()
        );
    }
    // The implemented vocabulary is records with delivered shapes.
    for id in PROJECTILES {
        let weapon = c.weapons.iter().find(|w| w.id == *id).unwrap_or_else(|| {
            panic!("implemented weapon {id} is a weapons.json record")
        });
        assert!(
            ["hitscan", "projectile", "cone", "splash"].contains(&weapon.shape_key()),
            "{} delivers through shape {}",
            weapon.id,
            weapon.shape_key()
        );
    }
    let modes: Vec<&str> = c.target_modes().iter().map(String::as_str).collect();
    assert_eq!(
        modes,
        ["nearest", "strongest", "advanced"],
        "flow.target is the policy node"
    );
    use crate::language::registry::TARGET_MODES;
    assert_eq!(modes, TARGET_MODES);
    // value.if is the typed conditional; its `any` pins are the seam.
    let rf = c.node_def(IF_VALUE).unwrap();
    for name in ["then", "else", "out"] {
        assert_eq!(
            rf.pins.iter().find(|p| p.name == name).unwrap().kind,
            PinKind::Any,
            "value.{name} pin"
        );
    }
}

/// The canary (019 P4.6): the catalog is exactly the keys the runtime
/// implements — a data-side addition the runtime lacks fails the publish
/// (compile's E_UNKNOWN_NODE) instead of no-oping mid-wave.
#[test]
fn the_catalog_is_fully_implemented() {
    use crate::language::registry::{INTERPRETED, catalog};
    let mut catalog_keys: Vec<&str> = catalog().iter().map(|n| n.key.as_str()).collect();
    let mut implemented: Vec<&str> = INTERPRETED.to_vec();
    catalog_keys.sort();
    implemented.sort();
    assert_eq!(catalog_keys, implemented, "nodes.json and the canary record agree");
}

#[test]
fn target_tag_options_are_exactly_the_tag_variants() {
    let c = content();
    let want: Vec<&str> = Tag::all().iter().map(|t| t.as_str()).collect();
    let got: Vec<&str> = c
        .field_options("value.target_tag", "tag")
        .iter()
        .map(String::as_str)
        .collect();
    assert_eq!(
        got, want,
        "value.target_tag's options must equal the Tag variants"
    );
    let node = c.node_def("value.target_tag").unwrap();
    assert_eq!(
        node.pins[0].kind,
        PinKind::Bool,
        "value.target_tag returns a bool"
    );
}

// ---- economy ----

/// The yield invariant (019 D3): every enemy's bounty is exactly its points
/// over two — swarm 0.5, chaser 1, tank 3, shield 4. The wave multiplier
/// retired with the bounty curve.
#[test]
fn bounty_is_points_over_two() {
    let c = content();
    for enemy in &c.enemies {
        assert!(
            (enemy.bounty - enemy.points as f64 / 2.0).abs() < 1e-9,
            "{} pays bounty {} for {} points — the yield is bounty == points / 2",
            enemy.id,
            enemy.bounty,
            enemy.points
        );
    }
}

/// The wave pool (019 D3): half the wave's budget, interpolation included.
#[test]
fn the_wave_pool_is_half_the_budget() {
    let c = content();
    let at = |wave: u32| -> f64 { c.wave_params(wave).0 as f64 / 2.0 };
    assert_eq!(c.wave_payout_cap(1), 6.0, "w1 budget 12 pools at 6");
    assert_eq!(c.wave_payout_cap(3), 12.0, "anchor w3 budget 24 pools at 12");
    assert_eq!(c.wave_payout_cap(4), at(4), "mid-anchor waves pool half their budget");
}

/// The income model the ladder must clear: every slot buys the
/// point-cheapest squad (swarm line), all bodies die, kills pay the flat
/// bounty (points / 2) capped by the wave pool — a wave pays out at most
/// half its budget (019 D3).
fn modeled_credits_through(c: &Content, last_wave: u32) -> f64 {
    let cheapest = c.squads.iter().min_by_key(|s| s.cost).unwrap();
    let per_kill: f64 = cheapest
        .members
        .iter()
        .map(|m| c.enemy(&m.enemy).unwrap().bounty)
        .sum();
    let anchors = &c.waves.anchors;
    let at = |wave: u32| -> (f64, f64) {
        // (budget, slots) at `wave` — anchors exactly, midpoints linearly.
        let lower = anchors.iter().rev().find(|a| a.wave <= wave).unwrap();
        let upper = anchors.iter().find(|a| a.wave >= wave).unwrap();
        if lower.wave == upper.wave {
            return (lower.budget as f64, lower.slots as f64);
        }
        let t = (wave - lower.wave) as f64 / (upper.wave - lower.wave) as f64;
        let budget = lower.budget as f64 + t * (upper.budget - lower.budget) as f64;
        let slots = lower.slots as f64 + t * (upper.slots - lower.slots) as f64;
        (budget, slots)
    };
    let mut credits = c.economy.wallet_start as f64;
    for wave in 1..=last_wave {
        let (budget, slots) = at(wave);
        let bought = (slots.floor() as u32).min((budget as u32) / cheapest.cost.max(1));
        let earned = bought as f64 * per_kill;
        credits += earned.min(budget / 2.0);
    }
    credits
}

#[test]
fn income_by_the_first_tier_wave_covers_the_first_tier_cost() {
    let c = content();
    // The GDD promises the first tier around wave 3-5; the cheapest
    // purchasable tech node is that tier's entry point.
    let first_tier = c
        .tech_tree
        .iter()
        .filter(|t| t.cost > 0)
        .map(|t| t.cost)
        .min()
        .expect("the tree has purchasable nodes");
    let credits = modeled_credits_through(c, 5);
    assert!(
        credits >= first_tier as f64,
        "credits earnable by wave 5 ({credits}) must cover the first tier ({first_tier})"
    );
}

/// The act-1 pacing (019 P7.2): the wave pool is the economy's payout — a
/// defense that clears the wave earns exactly half its budget (019 D3). By
/// wave 3 the wallet plus the paid pools covers the tree's cheapest
/// purchasable node, and by wave 5 it covers the second and third
/// placements (the boot tower stands first) plus the cheapest purchasable
/// tier-2 node — the opening build the GDD promises.
#[test]
fn the_act_one_pool_funds_the_opening_build() {
    let c = content();
    let wallet = c.economy.wallet_start as f64;
    let pool_through = |last: u32| -> f64 { (1..=last).map(|w| c.wave_payout_cap(w)).sum() };
    let cheapest = c
        .tech_tree
        .iter()
        .filter(|t| t.cost > 0)
        .map(|t| t.cost)
        .min()
        .expect("the tree has purchasable nodes") as f64;
    assert!(
        wallet + pool_through(3) >= cheapest,
        "w3 pays out {} over the wallet: short of the cheapest node {cheapest}",
        wallet + pool_through(3)
    );
    // Two placements past the boot tower: the costs ride the economy
    // record (10 · 2^count), so the pin moves with the data.
    let placements =
        crate::world::place_cost_from(&c.economy, 1) + crate::world::place_cost_from(&c.economy, 2);
    let tier2 = c
        .tech_tree
        .iter()
        .filter(|t| t.cost > 0 && t.tier == 2)
        .map(|t| t.cost)
        .min()
        .expect("the tree has purchasable tier-2 nodes") as f64;
    let bank = wallet + pool_through(5);
    assert!(
        bank >= placements + tier2,
        "w5 pays out {bank} over the wallet: short of two placements ({placements}) plus a tier-2 node ({tier2})"
    );
}

/// The dominance pin (019 P7.2): a one-off cap raise never costs more than
/// the repeatable ladder tiers that buy the same cap — the ladder is the
/// rational repeatable buy (019 D3), and a pricier one-off would strand it.
#[test]
fn no_one_off_cap_node_costs_more_than_the_ladder_tiers() {
    let c = content();
    let ladder_cost = |id: &str, tiers: u32| -> f64 {
        let node = c
            .tech_tree
            .iter()
            .find(|t| t.id == id)
            .unwrap_or_else(|| panic!("data/game: the {id} ladder exists"));
        let growth = node.ladder.as_ref().expect("a ladder record").growth as f64;
        (0..tiers).map(|t| node.cost as f64 * growth.powi(t as i32)).sum()
    };
    for node in &c.tech_tree {
        if node.ladder.is_some() {
            continue;
        }
        let (ladder_id, tiers, amount) = match &node.effect {
            // The energy tier buys +2 cap per purchase.
            Effect::RaiseEnergyCap { amount } => ("energyTier", (amount + 1) / 2, *amount),
            // The tower tier buys +1 cap per purchase.
            Effect::RaiseTowerCap { amount } => ("towerTier", *amount, *amount),
            _ => continue,
        };
        let ladder = ladder_cost(ladder_id, tiers);
        assert!(
            node.cost as f64 <= ladder,
            "{} prices its +{amount} cap at {} over the {tiers} {ladder_id} tier(s) that buy the same cap ({ladder})",
            node.id,
            node.cost
        );
    }
}

// ---- energy ladder ----

/// The cap-raise sums (019 P3.3): the static raises build the authored
/// 18 → 20 → 24 → 30 ladder, and the repeatable energy tier continues it
/// at +2 per purchase, geometrically priced, unbounded (D3).
#[test]
fn energy_cap_raises_build_the_20_24_30_ladder() {
    let c = content();
    let mut raises: Vec<(u32, u32)> = c
        .tech_tree
        .iter()
        .filter_map(|t| match &t.effect {
            Effect::RaiseEnergyCap { amount } if t.ladder.is_none() => Some((t.tier, *amount)),
            _ => None,
        })
        .collect();
    raises.sort_by_key(|(tier, _)| *tier);
    assert_eq!(raises.len(), 3, "three static energy-cap raises");
    let mut cap = c.energy_cap_base;
    let mut ladder = vec![cap];
    for (_, amount) in &raises {
        cap += amount;
        ladder.push(cap);
    }
    assert_eq!(ladder, vec![18, 20, 24, 30], "the energy ladder");
    // The repeatable tier (019 P3.3): +2 per purchase, doubling in cost,
    // no bound — the geometric wall against linear income is intended.
    let tier = c
        .tech_tree
        .iter()
        .find(|t| t.ladder.is_some() && matches!(t.effect, Effect::RaiseEnergyCap { .. }))
        .expect("the repeatable energy-cap ladder exists");
    let repeat = tier.ladder.as_ref().unwrap();
    assert_eq!(repeat.growth, 2, "the energy tier's cost doubles per tier");
    assert_eq!(repeat.bound, None, "the energy ladder is unbounded");
    assert!(matches!(tier.effect, Effect::RaiseEnergyCap { amount: 2 }));
    for step in 1..=3 {
        cap += 2;
        ladder.push(cap);
        let tier_cost = tier.cost as f64 * 2f64.powi(step - 1);
        assert!(
            tier_cost >= 40.0,
            "tier {step} costs {tier_cost}: geometric costs wall the ladder"
        );
    }
    assert_eq!(&ladder[4..], &[32, 34, 36], "the ladder continues at +2 per tier");
}

/// The tower-cap sums (019 P3.3): the static raises build 4 → 5 → 6 and
/// the repeatable tower tier adds +1 per purchase up to its authored
/// bound — the bounded half of D3's ladder pair.
#[test]
fn tower_cap_raises_build_the_4_5_6_ladder_and_bound_the_tiers() {
    let c = content();
    let mut raises: Vec<(u32, u32)> = c
        .tech_tree
        .iter()
        .filter_map(|t| match &t.effect {
            Effect::RaiseTowerCap { amount } if t.ladder.is_none() => Some((t.tier, *amount)),
            _ => None,
        })
        .collect();
    raises.sort_by_key(|(tier, _)| *tier);
    assert_eq!(raises.len(), 2, "two static tower-cap raises (the kit and II)");
    let mut cap = c.tower_cap_base;
    let mut ladder = vec![cap];
    for (_, amount) in &raises {
        cap += amount;
        ladder.push(cap);
    }
    assert_eq!(ladder, vec![4, 5, 6], "the tower ladder");
    // The repeatable tier: +1 per purchase, doubling in cost, bounded.
    let tier = c
        .tech_tree
        .iter()
        .find(|t| t.ladder.is_some() && matches!(t.effect, Effect::RaiseTowerCap { .. }))
        .expect("the repeatable tower-cap ladder exists");
    let repeat = tier.ladder.as_ref().unwrap();
    assert_eq!(repeat.growth, 2, "the tower tier's cost doubles per tier");
    let bound = repeat.bound.expect("the tower ladder is bounded (019 D3)");
    assert!(matches!(tier.effect, Effect::RaiseTowerCap { amount: 1 }));
    for _ in 0..bound {
        cap += 1;
        ladder.push(cap);
    }
    assert_eq!(ladder.last(), Some(&(6 + bound)), "the bounded ladder tops out");
}
