//! The authored content home (019 D7): the nine `data/game` collections,
//! parsed once into the process-wide [`Content`] singleton. The
//! hand-written schemas under `data/schema/` own the shape — these structs
//! mirror them with `deny_unknown_fields` — and the content constructor
//! owns the cross-file arithmetic the schema cannot express: the wave
//! feasibility rule, the ranges, and every resolved reference. A
//! data↔schema disagreement fixes the data; a struct↔schema disagreement
//! fixes the struct.

use crate::language::types::{NodeDef, Program, Tag};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::sync::LazyLock;

#[cfg(test)]
mod tests;

fn parse<T: serde::de::DeserializeOwned>(what: &'static str, raw: &'static str) -> T {
    serde_json::from_str(raw).unwrap_or_else(|e| panic!("data/game/{what}.json: {e}"))
}

// ---- shared vocabularies ----

/// The enemy glyph vocabulary (the pie symbols page is the same set).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum Glyph {
    Triangle,
    Fork,
    Hexagon,
    Ring,
}

/// The squad-profile axis — separate from the enemy tag axis. A squad's
/// profile is the AI's read of the formation.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum ProfileTag {
    AllSwarm,
    ShieldFront,
    TankBack,
    Pincer,
    SplitArc,
    EliteEscort,
    TankColumn,
    Fast,
    Saturation,
    Mixed,
}

/// Weapon family (the four deck families). The family string is also the
/// descriptor node key's suffix (`weapon.<family>`, 019 P4.3).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum WeaponFamily {
    Beam,
    Bullet,
    Wave,
    Grenade,
}

impl WeaponFamily {
    /// The family's artifact string — the descriptor node key suffix.
    pub fn key(self) -> &'static str {
        match self {
            WeaponFamily::Beam => "beam",
            WeaponFamily::Bullet => "bullet",
            WeaponFamily::Wave => "wave",
            WeaponFamily::Grenade => "grenade",
        }
    }
}

/// Weapon delivery shape.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum WeaponShape {
    Hitscan,
    Projectile,
    Cone,
    Splash,
}

/// How a weapon leads a moving target. The `harness-td/016` D5 contract;
/// `Speed` carries the authored distance factor in `lead_factor`.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum LeadBehavior {
    Direct,
    Speed,
    None,
}

/// Tech-tree branch.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum Branch {
    Energy,
    Towers,
    Weapons,
    Utility,
}

/// What buying a tech node does. Every reference (weapon id, node key)
/// must resolve — the constructor asserts it. (`deny_unknown_fields` does
/// not bind on serde's internally-tagged enums; the schema's
/// `additionalProperties: false` per arm is the authority.)
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Effect {
    RaiseEnergyCap { amount: u32 },
    RaiseTowerCap { amount: u32 },
    UnlockWeapon { weapon: String },
    UnlockNode { node: String },
}

// ---- records ----

/// An enemy: data, not code. The sim derives hp/speed/leak/bounty from this
/// record; the renderer draws the authored hitbox.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Enemy {
    pub id: String,
    pub name: String,
    pub glyph: Glyph,
    /// The authored SVG hitbox path — the sim tests it, the renderer draws it.
    pub hitbox: String,
    /// The squad-currency point cost of one body.
    pub points: u32,
    /// Wave-1 stats. Speeds carry the full f64 precision of the world's
    /// `base × ratio` product (display: 0.8 / 1.33 / 0.53 / 0.4) so the
    /// stdb derives bit-identical spawn values.
    pub hp: f64,
    pub speed: f64,
    /// Core damage on leak.
    pub leak: f64,
    /// Credits granted on kill, before the wave multiplier.
    pub bounty: f64,
    pub tags: Vec<Tag>,
    /// The shield's blocking front arc in degrees, centered on the facing
    /// toward the Core. Authored on the shield; absent means 120.
    pub shield_arc_deg: Option<f64>,
    pub note: String,
}

impl Enemy {
    /// The record's front-arc width in degrees (`shieldArcDeg`, default 120).
    pub fn shield_arc(&self) -> f64 {
        self.shield_arc_deg.unwrap_or(120.0)
    }
}

/// One body of a squad formation: which enemy, where it walks in, and how
/// long after the slot fires it spawns.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SquadMember {
    /// An enemy id.
    pub enemy: String,
    pub x: f64,
    pub y: f64,
    /// Spawn delay in seconds after the slot opens.
    pub delay: f64,
}

/// A squad: the premade formation the wave AI buys. `cost` is the member
/// point total plus a formation premium; `score` is the authored base
/// selection weight the planner's hidden tag weights multiply.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Squad {
    pub id: String,
    pub name: String,
    pub cost: u32,
    /// Authored base selection weight (019 D1: the hidden weights map the
    /// squad's profile tags onto the defense profile and multiply this).
    pub score: u32,
    pub profile: Vec<ProfileTag>,
    /// What the formation punishes.
    pub read: String,
    pub members: Vec<SquadMember>,
}

/// A weapon: one of the four families. `id` is the projectile key the
/// program language wires into `flow.fire` / `value.lead`; `family` is the
/// deck's family axis — and the descriptor node key's suffix
/// (`weapon.<family>`, 019 P4.3).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Weapon {
    pub id: String,
    pub family: WeaponFamily,
    pub name: String,
    pub shape: WeaponShape,
    /// The weapon's draw on the tower's energy budget (wired or not).
    pub energy: u32,
    /// The lead behavior and, for `Speed`, the authored distance factor.
    pub lead_behavior: LeadBehavior,
    pub lead_factor: f64,
    /// The tech node that unlocks the family.
    pub unlock: String,
    pub note: String,
}

impl Weapon {
    /// The shape's artifact string (the schema's `weaponShape` enum).
    pub fn shape_key(&self) -> &'static str {
        match self.shape {
            WeaponShape::Hitscan => "hitscan",
            WeaponShape::Projectile => "projectile",
            WeaponShape::Cone => "cone",
            WeaponShape::Splash => "splash",
        }
    }

    /// The lead behavior's artifact string (the schema's `leadBehavior`
    /// enum): `direct | speed | none` — the 016 D5 descriptor contract.
    pub fn lead_key(&self) -> &'static str {
        match self.lead_behavior {
            LeadBehavior::Direct => "direct",
            LeadBehavior::Speed => "speed",
            LeadBehavior::None => "none",
        }
    }
}

/// A tech-tree node.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TechNode {
    pub id: String,
    pub label: String,
    pub branch: Branch,
    pub effect: Effect,
    /// Credits; 0 marks the starting kit (authored owned, unpurchasable).
    /// A ladder node's cost prices its first tier.
    pub cost: u32,
    pub prerequisites: Vec<String>,
    pub tier: u32,
    /// Present on the repeatable cap ladders (019 P3.3); absent means a
    /// plain one-shot node.
    pub ladder: Option<Ladder>,
}

/// One anchor of the wave ladder. The run formula interpolates between the
/// authored anchors; `points_per_slot` is the derived display value and
/// must satisfy `budget == slots × points_per_slot`.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WavePoint {
    pub wave: u32,
    pub budget: u32,
    pub slots: u32,
    pub points_per_slot: f64,
}

/// The wave ladder (019 P2.5): one global slot cooldown `X` plus the anchor
/// rows. Between anchors budget and slots interpolate linearly; past the
/// last anchor the budget grows `+12` per wave and slots track it through
/// the last anchor's `points_per_slot`.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Waves {
    /// The one global slot cooldown `X` (ticks): a spent slot refills this
    /// many ticks later.
    pub cooldown_ticks: u32,
    pub anchors: Vec<WavePoint>,
}

/// A repeatable cap ladder (019 P3.3): the node buys again and again; tier
/// `t` costs `cost × growth^(t−1)` and applies the effect again. `bound`
/// caps the tiers purchasable; `None` is unbounded — geometric costs wall
/// the ladder against linear income by design (019 D3).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Ladder {
    /// Cost growth per tier: 2 doubles (D3's ladders).
    pub growth: u32,
    /// Maximum tiers purchasable; absent means unbounded.
    pub bound: Option<u32>,
}

/// The one wallet and its sinks.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Economy {
    pub wallet_start: u32,
    /// Placement cost: `placement_base × placement_exponent^n` for the
    /// nth placement (10 · 2^n).
    pub placement_base: u32,
    pub placement_exponent: u32,
    /// Move cost: `move_base + (wave − 1) / move_divisor` (integer
    /// division), 019 R28 — the numeric fields, not the prose rule.
    pub move_base: u32,
    pub move_divisor: u32,
    /// The move-cost rule, as the GDD writes it (a note; the numeric
    /// fields above are the rule).
    pub move_cost_note: String,
    /// The kill payout rule, as the GDD writes it (019 D3: flat, pool-capped).
    pub payout_rule: String,
    /// The wave AI's spending rule, as the GDD writes it.
    pub wave_buy_rule: String,
    /// The per-tick post budget (027 R20): the (budget+1)th `post_feed`
    /// from one actor within one tick refuses `E_POST_BUDGET`.
    pub post_budget_per_tick: u32,
    /// The kill-reward rate by roster size (027 D6/R11): index 0 is one
    /// player; the table's length is the roster cap (R11). `start()` reads
    /// it once and stores the run's rate on the world (R28).
    pub rate_by_roster_size: Vec<f64>,
}

/// One boss modifier kind (027 D9/R35). The pool carries exactly one entry
/// per kind: extra health, armour, or a percentage resistance to one weapon
/// family.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum BossKind {
    Hp,
    Armour,
    Resist,
}

/// A magnitude curve of the wave (027 R21): the resolved magnitude at a
/// boss wave is `base + growth × (tier − 1)`, tier 1 at the first boss
/// wave. Never a flat number — the morning retunes the curve, not code.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BossCurve {
    pub base: f64,
    pub growth: f64,
}

/// One boss pool entry (027 D9/R35): the kind, the resisted family (the
/// resist entry only), the magnitude curve of the wave, and the tint. The
/// tint is a data-authored hue disjoint from the player palette and the
/// chrome hues (R17/R34); the enemy row carries this entry's pool index.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Boss {
    pub kind: BossKind,
    /// Authored on the resist entry only — the family whose damage the
    /// carrier reduces by the magnitude's percentage. Absent on the other
    /// kinds, on the wire too (the schema's hp/armour arms forbid it).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub family: Option<WeaponFamily>,
    pub magnitude: BossCurve,
    /// The carrier's tint, `#rrggbb` (R34).
    pub tint: String,
}

impl Boss {
    /// The catalog row key: the kind's lowercase name (`hp`, `armour`,
    /// `resist`).
    pub fn catalog_id(&self) -> String {
        format!("{:?}", self.kind).to_lowercase()
    }

    /// hp kind: the max-health multiplier at `tier` (a percentage of the
    /// carrier's own max). Any other kind passes 1.
    pub fn hp_multiplier(&self, tier: u32) -> f64 {
        match self.kind {
            BossKind::Hp => 1.0 + self.magnitude.at(tier) / 100.0,
            _ => 1.0,
        }
    }

    /// armour kind: the flat damage subtraction at `tier`. Any other kind
    /// passes 0.
    pub fn armour(&self, tier: u32) -> f64 {
        match self.kind {
            BossKind::Armour => self.magnitude.at(tier),
            _ => 0.0,
        }
    }

    /// resist kind: the percentage reduction at `tier`. Any other kind
    /// passes 0.
    pub fn resist_pct(&self, tier: u32) -> f64 {
        match self.kind {
            BossKind::Resist => self.magnitude.at(tier),
            _ => 0.0,
        }
    }
}

impl BossCurve {
    /// The curve's magnitude at boss `tier` (1 at the first boss wave).
    fn at(&self, tier: u32) -> f64 {
        self.base + self.growth * tier.saturating_sub(1) as f64
    }
}

/// One planned carrier (027 D9): the flat member slot it lands on — the
/// wave's squads in fire order, each member counted in authored order —
/// and the pool index it carries. A pure function of the wave and the
/// plan's nonce (R30: a re-plan re-rolls).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CarrierPick {
    pub member: u32,
    pub boss: u8,
}

/// A scorecard reference program: a named program with its node list, the
/// draw test's subject.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RefProgram {
    pub name: String,
    /// False for a design fixture the runtime cannot load yet — the catalog
    /// states the gap instead of blessing an unrunnable program. The
    /// constructor only checks a program's enum fields against the catalog
    /// when its record is implemented.
    pub implemented: bool,
    pub program: Program,
}

/// The scorecard roster: the eight situations (each resolves to a squad id)
/// and the six reference programs. The matrix outcomes stay in the stdb's
/// scorecard harness.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Scorecard {
    pub situations: Vec<String>,
    pub programs: Vec<RefProgram>,
}

/// Version + cap constants (the small non-collection slice of the home).
/// Published (019 P5.4): the manifest is one of the nine public catalog
/// rows, so it serializes to the file's exact shape.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Manifest {
    pub version: u32,
    pub energy_cap_base: u32,
    pub tower_cap_base: u32,
    /// The boss cadence (027 D9): every wave this modulus hits zero is a
    /// boss round — the plan row carries the boss flag and picks carriers.
    pub boss_wave_every: u32,
    /// One more carrier every this-many waves past the first boss wave.
    pub carrier_step: u32,
    /// The carrier cap: never past this, never past the plan's slots.
    pub carrier_cap: u32,
    /// The player colour pool (027 R34): exactly the rate table's length of
    /// `#rrggbb` hues — `join` mints from it without replacement, and the
    /// reserved chrome hues (amber, sage, ivory) and the boss tints stay
    /// disjoint data sets (R17).
    pub player_palette: Vec<String>,
}

/// The whole content home.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Content {
    pub version: u32,
    pub enemies: Vec<Enemy>,
    pub squads: Vec<Squad>,
    pub weapons: Vec<Weapon>,
    pub tech_tree: Vec<TechNode>,
    pub waves: Waves,
    pub economy: Economy,
    pub nodes: Vec<NodeDef>,
    pub scorecard: Scorecard,
    /// The boss pool (027 D9): exactly three entries, one per modifier kind.
    pub bosses: Vec<Boss>,
    /// The pre-kit energy base; the starting kit's energy I raises it to
    /// the boot cap (the 20 / 24 / 30 ladder).
    pub energy_cap_base: u32,
    /// The tower cap before the tree raises it (4 → 5 → 6).
    pub tower_cap_base: u32,
    /// The boss cadence, the carrier step and the carrier cap (027 D9's
    /// count rule), mirrored from the manifest.
    pub boss_wave_every: u32,
    pub carrier_step: u32,
    pub carrier_cap: u32,
    /// The player colour pool (027 R34), mirrored from the manifest.
    pub player_palette: Vec<String>,
}

impl Content {
    /// Parse the authored content embedded from `data/game/`, then run the
    /// semantic invariants. A violation is a panic: the parse gate refuses
    /// to hand out inconsistent content.
    pub fn load() -> Content {
        let manifest: Manifest = parse("manifest", include_str!("../../../data/game/manifest.json"));
        let content = Content {
            version: manifest.version,
            energy_cap_base: manifest.energy_cap_base,
            tower_cap_base: manifest.tower_cap_base,
            boss_wave_every: manifest.boss_wave_every,
            carrier_step: manifest.carrier_step,
            carrier_cap: manifest.carrier_cap,
            player_palette: manifest.player_palette.clone(),
            enemies: parse("enemies", include_str!("../../../data/game/enemies.json")),
            squads: parse("squads", include_str!("../../../data/game/squads.json")),
            weapons: parse("weapons", include_str!("../../../data/game/weapons.json")),
            tech_tree: parse("tech-tree", include_str!("../../../data/game/tech-tree.json")),
            waves: parse("waves", include_str!("../../../data/game/waves.json")),
            economy: parse("economy", include_str!("../../../data/game/economy.json")),
            nodes: parse("nodes", include_str!("../../../data/game/nodes.json")),
            scorecard: parse("scorecard", include_str!("../../../data/game/scorecard.json")),
            bosses: parse("bosses", include_str!("../../../data/game/bosses.json")),
        };
        content.assert_invariants();
        content
    }

    /// The process-wide shared copy: parsed once, borrowed `&'static`. The
    /// stdb derives its constants from this (no repeated JSON parsing on
    /// hot paths).
    pub fn shared() -> &'static Content {
        static SHARED: LazyLock<Content> = LazyLock::new(Content::load);
        &SHARED
    }

    /// Look up an enemy record by id.
    pub fn enemy(&self, id: &str) -> Option<&Enemy> {
        self.enemies.iter().find(|e| e.id == id)
    }

    /// Look up a node definition by key.
    pub fn node_def(&self, key: &str) -> Option<&NodeDef> {
        self.nodes.iter().find(|n| n.key == key)
    }

    /// The enum options of one node field, or an empty slice.
    pub fn field_options(&self, node_key: &str, field_key: &str) -> &[String] {
        self.node_def(node_key)
            .and_then(|n| n.fields.iter().find(|f| f.key == field_key))
            .map(|f| f.options.as_slice())
            .unwrap_or(&[])
    }

    /// The target-selection policies `flow.target` accepts.
    pub fn target_modes(&self) -> &[String] {
        self.field_options("flow.target", "mode")
    }

    /// The weapon record behind a descriptor node key (`weapon.<family>`):
    /// the family's unique weapon, or None when the key is not a descriptor
    /// node at all.
    pub fn weapon_for_descriptor(&self, node_key: &str) -> Option<&Weapon> {
        let family = node_key.strip_prefix("weapon.")?;
        self.weapons.iter().find(|w| w.family.key() == family)
    }

    /// The one global slot cooldown `X` in ticks (019 D1).
    pub fn cooldown_ticks(&self) -> u32 {
        self.waves.cooldown_ticks
    }

    /// The manifest record (019 P5.4): the version and cap constants the
    /// catalog row carries.
    pub fn manifest(&self) -> crate::content::Manifest {
        crate::content::Manifest {
            version: self.version,
            energy_cap_base: self.energy_cap_base,
            tower_cap_base: self.tower_cap_base,
            boss_wave_every: self.boss_wave_every,
            carrier_step: self.carrier_step,
            carrier_cap: self.carrier_cap,
            player_palette: self.player_palette.clone(),
        }
    }

    /// Whether `wave` sits on the boss cadence (027 D9).
    pub fn is_boss_wave(&self, wave: u32) -> bool {
        wave > 0 && wave % self.boss_wave_every == 0
    }

    /// The boss round's ordinal at a boss wave: wave 10 is round 1 (the
    /// boss-round Feed event names round and wave only, R19).
    pub fn boss_round(&self, wave: u32) -> u32 {
        wave / self.boss_wave_every
    }

    /// The boss-round carrier count at `wave` against a plan of `slots`
    /// (027 D9): zero off the cadence; on it, one carrier at the first
    /// boss wave and one more every `carrier_step` waves, capped at
    /// `carrier_cap` and at the plan's slot count.
    pub fn carrier_count(&self, wave: u32, slots: u32) -> u32 {
        if !self.is_boss_wave(wave) {
            return 0;
        }
        let extra = (wave - self.boss_wave_every) / self.carrier_step;
        (1 + extra).min(self.carrier_cap).min(slots.max(1))
    }

    /// The boss `tier` a wave resolves its magnitudes at (027 R21): 1 at
    /// the first boss wave, 0 off the cadence.
    pub fn boss_tier(&self, wave: u32) -> u32 {
        if self.is_boss_wave(wave) { wave / self.boss_wave_every } else { 0 }
    }

    /// The roster cap (027 R11): the rate table's length. `join` refuses
    /// past it; the palette is authored to the same length (R34).
    pub fn roster_cap(&self) -> usize {
        self.economy.rate_by_roster_size.len()
    }

    /// The kill-reward rate at a roster size (027 D6/R28): the table's
    /// roster−1 slot. `start()` calls it with the roster `join` capped, so
    /// an out-of-range roster is a broken invariant and panics loud.
    pub fn rate_for_roster(&self, roster: usize) -> f64 {
        assert!(roster >= 1, "data/game: a rate needs at least one player");
        self.economy
            .rate_by_roster_size
            .get(roster - 1)
            .copied()
            .unwrap_or_else(|| {
                panic!(
                    "data/game: roster {roster} past the rate table's length — join must cap it"
                )
            })
    }

    /// The wave plan's budget and slot count at `wave` (019 D1/P2.5):
    /// anchors exactly, linear interpolation between anchors (both values
    /// round down), and past the last anchor the budget grows +12 per
    /// wave with slots tracking it through that anchor's points per slot.
    pub fn wave_params(&self, wave: u32) -> (u32, u32) {
        let anchors = &self.waves.anchors;
        let last = anchors.last().expect("data/game: the ladder has anchors");
        if wave >= last.wave {
            // Extrapolation (019 D4): P += 12 per wave past the last
            // anchor; S = ⌊P / pps_last⌋. Keeps growing forever — the
            // run is endless.
            let budget = last.budget + 12 * (wave - last.wave);
            let slots = (budget as f64 / last.points_per_slot).floor() as u32;
            return (budget, slots.max(1));
        }
        let lower = anchors.iter().rev().find(|a| a.wave <= wave).expect("anchored at wave 1");
        let upper = anchors.iter().find(|a| a.wave >= wave).expect("wave below the ladder");
        if lower.wave == upper.wave {
            return (lower.budget, lower.slots);
        }
        let t = (wave - lower.wave) as f64 / (upper.wave - lower.wave) as f64;
        let budget = (lower.budget as f64 + t * (upper.budget - lower.budget) as f64).floor() as u32;
        let slots = (lower.slots as f64 + t * (upper.slots - lower.slots) as f64).floor() as u32;
        (budget, slots.max(1))
    }

    /// The wave's bounty pool (027 D6/R28): half the wave budget. A kill
    /// pays every player `min(bounty, pool − paid) × rate`; the paid
    /// counters are the players' own `wave_paid` fields, and they turn on
    /// a death restart as well as the clear (R16).
    pub fn wave_payout_cap(&self, wave: u32) -> f64 {
        let (budget, _) = self.wave_params(wave);
        budget as f64 / 2.0
    }

    /// Total energy draw of a program (019 P4.5): the catalog energy of
    /// every node plus the record energy of each weapon wired into a
    /// `flow.fire` / `value.lead` weapon pin (both wired weapons draw
    /// whether selected or not — breadth competes with depth; 016 D7's
    /// eager `value.if` adds no runtime energy: its branches are nodes, so
    /// both count through the node energies alone).
    pub fn program_energy_draw(&self, program: &Program) -> f64 {
        let mut draw: f64 = program
            .nodes
            .iter()
            .map(|n| self.node_def(&n.type_key).map_or(0.0, |d| d.energy as f64))
            .sum();
        let mut wired: BTreeMap<&str, ()> = BTreeMap::new();
        for node in &program.nodes {
            if node.type_key != "flow.fire" && node.type_key != "value.lead" {
                continue;
            }
            // The descriptor wired into this node's weapon pin.
            let source = program
                .edges
                .iter()
                .find(|e| e.to == node.id && e.to_port == "weapon")
                .map(|e| &e.from);
            if let Some(from) = source {
                if let Some(weapon) = program
                    .nodes
                    .iter()
                    .find(|n| n.id == *from)
                    .map(|n| n.type_key.as_str())
                    .and_then(|key| self.weapon_for_descriptor(key))
                {
                    wired.insert(weapon.id.as_str(), ());
                }
            }
        }
        for weapon in wired.keys() {
            draw += self
                .weapons
                .iter()
                .find(|w| w.id == *weapon)
                .map_or(0.0, |w| w.energy as f64);
        }
        draw
    }

    // ---- the semantic invariants (019 D7: the constructor owns them) ----

/// The authored outline's grammar: its polygon vertex count and its arc
/// hulls (radius, from, to per `A` command). Enough absolute SVG for the
/// hitboxes: `M`/`L` coordinate pairs, one `A` group is
/// `rx ry rot large-arc sweep x y`, `Z` closes.
fn outline_grammar(path: &str) -> (usize, Vec<(f64, (f64, f64), (f64, f64))>) {
    let mut vertices = 0usize;
    let mut arcs: Vec<(f64, (f64, f64), (f64, f64))> = Vec::new();
    let mut nums: Vec<f64> = Vec::new();
    let mut cmd = 'M';
    let mut pen = (0.0f64, 0.0f64);
    let mut flush = |cmd: char, nums: &mut Vec<f64>, pen: &mut (f64, f64)| {
        match cmd {
            'M' | 'L' => {
                for pair in nums.chunks(2) {
                    if pair.len() == 2 {
                        *pen = (pair[0], pair[1]);
                        vertices += 1;
                    }
                }
            }
            'A' => {
                for group in nums.chunks(7) {
                    if group.len() == 7 {
                        let to = (group[5], group[6]);
                        arcs.push((group[0], *pen, to));
                        *pen = to;
                    }
                }
            }
            _ => {}
        }
        nums.clear();
    };
    for token in path.split(|c: char| c.is_ascii_whitespace() || c == ',').filter(|t| !t.is_empty()) {
        let mut chars = token.chars();
        let first = chars.next().unwrap_or(' ');
        if first.is_ascii_alphabetic() {
            // A command letter — possibly glued to its first coordinate
            // (`M0`, `L-28` in the authored paths).
            flush(cmd, &mut nums, &mut pen);
            cmd = first;
            let rest: String = chars.collect();
            if !rest.is_empty() {
                nums.push(
                    rest.parse::<f64>().unwrap_or_else(|_| {
                        panic!("data/game: hitbox path carries a non-numeric token: {path}")
                    }),
                );
            }
        } else {
            nums.push(
                token
                    .parse::<f64>()
                    .unwrap_or_else(|_| panic!("data/game: hitbox path carries a non-numeric token: {path}")),
            );
        }
    }
    flush(cmd, &mut nums, &mut pen);
    (vertices, arcs)
}


    fn assert_invariants(&self) {
        self.assert_unique_ids();
        self.assert_positive_energy();
        self.assert_language_shape();
        self.assert_references();
        self.assert_wave_ladder();
        self.assert_bounty_yield();
        self.assert_squad_costs();
        self.assert_cap_ladders();
        self.assert_glyph_shapes();
        self.assert_program_draws();
        self.assert_session_data();
        self.assert_bosses();
    }

    /// The session data (027 R11/R34): the rate table is non-empty, the
    /// palette is authored to the same length (the roster cap), every entry
    /// is an exact `#rrggbb` hue, and the hues are distinct — `join` mints
    /// without replacement, so a duplicate would mint twins.
    fn assert_session_data(&self) {
        let rates = &self.economy.rate_by_roster_size;
        assert!(
            !rates.is_empty(),
            "data/game: the rate table is empty — the roster has no cap"
        );
        assert!(
            rates.iter().all(|r| *r > 0.0),
            "data/game: a kill-reward rate is non-positive: {rates:?}"
        );
        let palette = &self.player_palette;
        assert_eq!(
            palette.len(),
            rates.len(),
            "data/game: the palette ({}) and the rate table ({}) must be the same length — the palette is the roster's colours (R34)",
            palette.len(),
            rates.len()
        );
        for hue in palette {
            let bytes = hue.as_bytes();
            assert!(
                bytes.len() == 7
                    && bytes[0] == b'#'
                    && bytes[1..].iter().all(|b| b.is_ascii_hexdigit()),
                "data/game: palette hue {hue} is not #rrggbb (R34)"
            );
        }
        let mut seen = HashSet::new();
        for hue in palette {
            assert!(seen.insert(hue.as_str()), "data/game: duplicate palette hue {hue}");
        }
    }

    /// The boss data contract (027 D9/R21/R35, R17/R34): exactly three
    /// entries, one per modifier kind; only the resist entry authors a
    /// family; the curves grow with the tier; the tints are distinct
    /// `#rrggbb` hues disjoint from the player palette and the reserved
    /// chrome hues — a red player and a red carrier never read the same.
    fn assert_bosses(&self) {
        assert_eq!(
            self.bosses.len(),
            3,
            "data/game: the boss pool holds exactly three entries, one per modifier kind (D9)"
        );
        let mut kinds: Vec<BossKind> = self.bosses.iter().map(|b| b.kind).collect();
        let order = |k: BossKind| match k {
            BossKind::Hp => 0,
            BossKind::Armour => 1,
            BossKind::Resist => 2,
        };
        kinds.sort_by_key(|k| order(*k));
        kinds.dedup();
        assert_eq!(
            kinds.len(),
            3,
            "data/game: the boss pool carries one entry per kind (D9): {:?}",
            self.bosses.iter().map(|b| b.kind).collect::<Vec<_>>()
        );
        for boss in &self.bosses {
            assert!(
                (boss.family.is_some()) == (boss.kind == BossKind::Resist),
                "data/game: only the resist entry authors a family, and it must (D9): kind {:?}",
                boss.kind
            );
            assert!(
                boss.magnitude.base >= 0.0 && boss.magnitude.growth >= 0.0,
                "data/game: a boss curve grows with the tier, never shrinks (R21): kind {:?}",
                boss.kind
            );
        }
        let hue = |t: &str, what: &str| {
            let bytes = t.as_bytes();
            assert!(
                bytes.len() == 7
                    && bytes[0] == b'#'
                    && bytes[1..].iter().all(|b| b.is_ascii_hexdigit()),
                "data/game: boss {what} {t} is not #rrggbb (R34)"
            );
        };
        // The reserved chrome hues (R34) — the watch's shell colours, read
        // off htd-web/src/tokens.ts: amber (accent, deep, dim), sage, ivory.
        // A chrome retune that lands on a data hue panics the parse gate
        // instead of confusing the field.
        const CHROME_HUES: &[&str] =
            &["#e0a24a", "#c37f32", "#7d5228", "#a8c288", "#f2e4cf"];
        let mut seen: HashSet<&str> = HashSet::new();
        for boss in &self.bosses {
            hue(&boss.tint, "tint");
            assert!(seen.insert(boss.tint.as_str()), "data/game: duplicate boss tint {}", boss.tint);
            assert!(
                !CHROME_HUES.contains(&boss.tint.as_str()),
                "data/game: boss tint {} collides with a reserved chrome hue (R34)",
                boss.tint
            );
            assert!(
                !self.player_palette.contains(&boss.tint),
                "data/game: boss tint {} collides with the player palette — the palettes are disjoint data sets (R17)",
                boss.tint
            );
        }
    }

    /// The squad premium (019 D1): a squad's cost covers its members' point
    /// total — the formation premium is non-negative. A cost under the
    /// member sum would let the planner buy bodies below their points.
    fn assert_squad_costs(&self) {
        for squad in &self.squads {
            let points: u32 = squad
                .members
                .iter()
                .map(|m| self.enemy(&m.enemy).map_or(0, |e| e.points))
                .sum();
            assert!(
                squad.cost >= points,
                "data/game: {} costs {} under its members' {} points — the premium is non-negative",
                squad.id,
                squad.cost,
                points
            );
        }
    }

    /// Every id and key is unique: enemies, squads, weapons, tech nodes,
    /// wave anchors, node keys; per node, pin names and field keys;
    /// scorecard program names.
    fn assert_unique_ids(&self) {
        let unique = |names: &[String], what: &str| {
            let set: HashSet<&String> = names.iter().collect();
            assert_eq!(set.len(), names.len(), "data/game: duplicate {what}: {names:?}");
        };
        unique(&self.enemies.iter().map(|e| e.id.clone()).collect::<Vec<_>>(), "enemy id");
        unique(&self.squads.iter().map(|s| s.id.clone()).collect::<Vec<_>>(), "squad id");
        unique(&self.weapons.iter().map(|w| w.id.clone()).collect::<Vec<_>>(), "weapon id");
        unique(&self.tech_tree.iter().map(|t| t.id.clone()).collect::<Vec<_>>(), "tech id");
        unique(
            &self.waves.anchors.iter().map(|w| w.wave.to_string()).collect::<Vec<_>>(),
            "wave anchor",
        );
        unique(&self.nodes.iter().map(|n| n.key.clone()).collect::<Vec<_>>(), "node key");
        for node in &self.nodes {
            unique(
                &node.pins.iter().map(|p| p.name.clone()).collect::<Vec<_>>(),
                &format!("pin on {}", node.key),
            );
            unique(
                &node.fields.iter().map(|f| f.key.clone()).collect::<Vec<_>>(),
                &format!("field on {}", node.key),
            );
        }
        unique(
            &self
                .scorecard
                .programs
                .iter()
                .map(|p| p.name.clone())
                .collect::<Vec<_>>(),
            "scorecard program name",
        );
    }

    /// Every energy record is positive: a zero-draw weapon or node would
    /// make the energy pool a no-op.
    fn assert_positive_energy(&self) {
        for weapon in &self.weapons {
            assert!(weapon.energy > 0, "data/game: weapon {} has no energy cost", weapon.id);
        }
        for node in &self.nodes {
            assert!(node.energy > 0, "data/game: node {} has no energy cost", node.key);
        }
    }

    /// The language shape the runtime compiles against: flow nodes pay
    /// ticks (exactly start/wait/move carry no fixed cost), value nodes
    /// stay free, rotate keeps the 6-tick cost the sim pins, decide nodes
    /// carry `DECIDE_TICKS`, weapons ride descriptor values (016 D5:
    /// `flow.fire`/`value.lead` take a weapon pin; the descriptor defs are
    /// one per family), `value.if` is typed through `any` pins, and the
    /// enum vocabularies bind to the runtime's constants and to the
    /// language's Tag variants.
    fn assert_language_shape(&self) {
        use crate::language::registry::{Group, PinKind, DECIDE_TICKS, PROJECTILES, TARGET_MODES};

        for node in &self.nodes {
            match node.group {
                Group::Flow => assert!(
                    node.ticks.is_some() || node.key == "flow.wait" || node.key == "flow.move",
                    "data/game: flow node {} needs an intrinsic (or declared dynamic) cost marker",
                    node.key
                ),
                Group::Value => assert!(
                    node.ticks.is_none(),
                    "data/game: value node {} must stay free of tick costs",
                    node.key
                ),
            }
        }
        let dynamic: Vec<&str> = self
            .nodes
            .iter()
            .filter(|n| n.group == Group::Flow && (n.ticks == Some(0) || n.ticks.is_none()))
            .map(|n| n.key.as_str())
            .collect();
        assert_eq!(
            dynamic,
            vec!["flow.start", "flow.wait", "flow.move"],
            "data/game: only start (0), wait and move carry no fixed tick cost"
        );
        assert_eq!(
            self.node_def("flow.rotate").unwrap().ticks,
            Some(6),
            "data/game: rotate keeps the 6-tick cost the sim pins — constant, zero delta included"
        );
        assert_eq!(
            self.node_def("decide.noul").unwrap().ticks,
            Some(DECIDE_TICKS),
            "data/game: decide carries DECIDE_TICKS"
        );

        // The weapon seam (016 D3/D5): fire and lead take a weapon input
        // and carry no projectile field; the descriptor defs are exactly
        // one per family; every implemented weapon id is a record with an
        // implemented shape.
        let fire = self.node_def("flow.fire").expect("flow.fire def");
        let fire_weapon = fire
            .pins
            .iter()
            .find(|p| p.name == "weapon")
            .expect("data/game: flow.fire takes a weapon input");
        assert_eq!(fire_weapon.kind, PinKind::Weapon);
        assert!(
            !fire_weapon.literal,
            "data/game: a weapon input is only ever wired"
        );
        assert!(
            fire.fields.iter().all(|f| f.key != "projectile"),
            "data/game: the projectile field retired from flow.fire"
        );
        let lead = self.node_def("value.lead").expect("value.lead def");
        assert!(
            lead.fields.iter().all(|f| f.key != "projectile"),
            "data/game: the projectile field retired from value.lead"
        );
        assert_eq!(
            lead.pins
                .iter()
                .find(|p| p.name == "weapon")
                .map(|p| p.kind),
            Some(PinKind::Weapon),
            "data/game: value.lead inputs a weapon"
        );
        let descriptors: Vec<&str> = self
            .nodes
            .iter()
            .filter(|n| n.key.starts_with("weapon."))
            .map(|n| n.key.as_str())
            .collect();
        let want_descriptors: Vec<String> =
            ["beam", "bullet", "wave", "grenade"].iter().map(|f| format!("weapon.{f}")).collect();
        let want_descriptors: Vec<&str> = want_descriptors.iter().map(String::as_str).collect();
        assert_eq!(
            descriptors, want_descriptors,
            "data/game: the descriptor defs are exactly one per family"
        );
        for key in &want_descriptors {
            let weapon = self
                .weapon_for_descriptor(key)
                .unwrap_or_else(|| panic!("data/game: {key} resolves to a weapon record"));
            let def = self.node_def(key).unwrap();
            assert_eq!(
                def.pins[0].kind,
                PinKind::Weapon,
                "data/game: {key} outputs a weapon descriptor"
            );
            let unlock = def.unlock.as_deref().unwrap_or("");
            assert_eq!(
                unlock, weapon.unlock,
                "data/game: {key} unlocks through its weapon's tech node"
            );
        }
        // The implemented vocabulary (R8's ruling, post-P4.3): the runtime
        // delivers these ids, each through a shape the sim implements
        // (hitscan, projectile, cone, splash).
        let implemented_shapes = ["hitscan", "projectile", "cone", "splash"];
        for id in PROJECTILES {
            let weapon = self
                .weapons
                .iter()
                .find(|w| &w.id == *id)
                .unwrap_or_else(|| panic!("data/game: implemented weapon {id} is a weapon id"));
            assert!(
                implemented_shapes.contains(&weapon.shape_key()),
                "data/game: implemented weapon {id} carries shape {}, which the sim does not deliver",
                weapon.shape_key()
            );
        }
        assert_eq!(
            self.target_modes().iter().map(String::as_str).collect::<Vec<_>>(),
            TARGET_MODES,
            "data/game: flow.target is the policy node"
        );
        // value.if is typed through `any` pins (016 D7): the branches share
        // one value type, resolved at compile.
        let rf = self.node_def("value.if").expect("value.if def");
        let pin = |name: &str| rf.pins.iter().find(|p| p.name == name).unwrap_or_else(|| panic!("data/game: value.if pin {name}"));
        assert_eq!(pin("cond").kind, PinKind::Bool);
        assert_eq!(pin("then").kind, PinKind::Any);
        assert_eq!(pin("else").kind, PinKind::Any);
        assert_eq!(pin("out").kind, PinKind::Any);
        assert!(pin("then").literal && pin("else").literal, "value.if branches accept literals");
        let want_tags: Vec<&str> = Tag::all().iter().map(|t| t.as_str()).collect();
        assert_eq!(
            self.field_options("value.target_tag", "tag"),
            want_tags,
            "data/game: value.target_tag's options must equal the Tag variants"
        );
        let tag_pin = self
            .node_def("value.target_tag")
            .unwrap()
            .pins
            .first()
            .expect("value.target_tag carries a pin");
        assert_eq!(tag_pin.kind, PinKind::Bool, "data/game: value.target_tag returns a bool");
    }

    /// Every cross-file reference resolves: squad members to enemy ids,
    /// situations to squad ids, tech prerequisites (with the acyclicity
    /// tier rule), tech effects to weapon ids and node keys, node unlocks
    /// to tech ids, and the scorecard programs' type keys, enum values and
    /// edge endpoints.
    fn assert_references(&self) {
        for squad in &self.squads {
            for member in &squad.members {
                assert!(
                    self.enemy(&member.enemy).is_some(),
                    "data/game: {} member {} is not an enemy id",
                    squad.id,
                    member.enemy
                );
            }
        }
        for situation in &self.scorecard.situations {
            assert!(
                self.squads.iter().any(|s| &s.id == situation),
                "data/game: situation {situation} is not a squad id"
            );
        }
        // Every squad opens with a delay-0 member: the wave ends when its
        // spawns have fired and the field clears, so an all-delayed squad
        // would end the wave before it arrived.
        for squad in &self.squads {
            assert!(
                squad.members.iter().any(|m| m.delay == 0.0),
                "data/game: {} opens with no member",
                squad.id
            );
        }
        for node in &self.tech_tree {
            for prereq in &node.prerequisites {
                assert!(
                    self.tech_tree.iter().any(|t| &t.id == prereq),
                    "data/game: {} requires unknown tech node {prereq}",
                    node.id
                );
                // Acyclic: every node's tier must exceed every prerequisite's tier.
                let p = self.tech_tree.iter().find(|t| &t.id == prereq).unwrap();
                assert!(
                    node.tier > p.tier,
                    "data/game: {} tier {} does not exceed prerequisite {} tier {}",
                    node.id,
                    node.tier,
                    prereq,
                    p.tier
                );
            }
            match &node.effect {
                Effect::RaiseEnergyCap { .. } | Effect::RaiseTowerCap { .. } => {}
                Effect::UnlockWeapon { weapon } => assert!(
                    self.weapons.iter().any(|w| &w.id == weapon),
                    "data/game: {} unlocks unknown weapon {weapon}",
                    node.id
                ),
                Effect::UnlockNode { node: key } => assert!(
                    self.node_def(key).is_some(),
                    "data/game: {} unlocks unknown node {key}",
                    node.id
                ),
            }
        }
        for def in &self.nodes {
            if let Some(unlock) = &def.unlock {
                assert!(
                    self.tech_tree.iter().any(|t| &t.id == unlock),
                    "data/game: {} unlocked by unknown tech node {unlock}",
                    def.key
                );
            }
        }
        for reference in &self.scorecard.programs {
            self.assert_program_shapes(&reference.program, reference.implemented);
        }
    }

    /// Program node type keys resolve; enum fields carry catalog options
    /// when the program is loadable; edge endpoints resolve to nodes.
    fn assert_program_shapes(&self, program: &Program, implemented: bool) {
        use crate::language::types::FieldKind;
        for node in &program.nodes {
            let def = self.node_def(&node.type_key).unwrap_or_else(|| {
                panic!(
                    "data/game: program node {} has unknown type key {}",
                    node.id, node.type_key
                )
            });
            for (key, value) in &node.fields {
                if let Some(field) = def.fields.iter().find(|f| f.key == *key) {
                    if field.kind == FieldKind::Enum {
                        if let Some(text) = value.as_str() {
                            if implemented {
                                assert!(
                                    field.options.iter().any(|o| o.as_str() == text),
                                    "data/game: program node {} field {} value {} is not a catalog option",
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
        let ids: Vec<&str> = program.nodes.iter().map(|n| n.id.as_str()).collect();
        for edge in &program.edges {
            assert!(ids.contains(&edge.from.as_str()), "data/game: edge from {} missing", edge.from);
            assert!(ids.contains(&edge.to.as_str()), "data/game: edge to {} missing", edge.to);
        }
    }

    /// The wave ladder: anchored at wave 1, monotonic in budget and points
    /// per slot, `budget == slots × pointsPerSlot` on every anchor, the
    /// feasibility rule `budget ≥ slots × cheapest squad`, and a positive
    /// global cooldown.
    fn assert_wave_ladder(&self) {
        let x = self.waves.cooldown_ticks;
        assert!(x >= 1, "data/game: the slot cooldown must be at least one tick");
        let mut waves = self.waves.anchors.clone();
        waves.sort_by_key(|w| w.wave);
        assert_eq!(waves[0].wave, 1, "data/game: the ladder anchors at wave 1");
        for pair in waves.windows(2) {
            assert!(pair[0].budget < pair[1].budget, "data/game: budget strictly increases");
            assert!(
                pair[0].points_per_slot < pair[1].points_per_slot,
                "data/game: points per slot strictly increases"
            );
        }
        for wave in &self.waves.anchors {
            let identity = wave.slots as f64 * wave.points_per_slot;
            assert!(
                (identity - wave.budget as f64).abs() < 1e-6,
                "data/game: w{} budget {} != slots {} × points_per_slot {}",
                wave.wave,
                wave.budget,
                wave.slots,
                wave.points_per_slot
            );
            assert!(wave.slots >= 2, "data/game: w{} carries at least two slots", wave.wave);
        }
        let cheapest = self
            .squads
            .iter()
            .map(|s| s.cost)
            .min()
            .expect("data/game: at least one squad");
        for wave in &self.waves.anchors {
            assert!(
                wave.budget >= wave.slots * cheapest,
                "data/game: w{} budget {} cannot fill {} slots at {cheapest} points",
                wave.wave,
                wave.budget,
                wave.slots
            );
        }
        // A squad that is never affordable at any anchor is dead content.
        for squad in &self.squads {
            assert!(
                self.waves.anchors.iter().any(|w| w.budget >= squad.cost),
                "data/game: {} costs {} and is never affordable in the authored act",
                squad.id,
                squad.cost
            );
        }
        // The extrapolation (019 D4) keeps the feasibility rule forever:
        // S tracks P through the last anchor's points per slot, so it holds
        // while the cheapest squad stays within that points-per-slot value.
        assert!(
            (cheapest as f64) <= self.waves.anchors.last().unwrap().points_per_slot,
            "data/game: the cheapest squad ({cheapest}) must stay within the last anchor's points per slot for the endless extrapolation to stay feasible"
        );
    }

    /// The yield invariant (019 D3): every enemy's bounty is exactly its
    /// points over two — swarm 0.5, chaser 1, tank 3, shield 4. The wave
    /// multiplier retired with the bounty curve.
    fn assert_bounty_yield(&self) {
        for enemy in &self.enemies {
            assert!(
                (enemy.bounty - enemy.points as f64 / 2.0).abs() < 1e-9,
                "data/game: {} pays bounty {} for {} points — the yield is bounty == points / 2",
                enemy.id,
                enemy.bounty,
                enemy.points
            );
        }
    }

    /// The cap ladders (019 P3.3): a ladder node repeats a cap raise,
    /// prices its first tier, grows geometrically (≥ 2, D3's doubling), and
    /// bounds at least one tier when authored so. One ladder per cap kind —
    /// two repeatable raises of the same cap would race the sum.
    fn assert_cap_ladders(&self) {
        let mut energy_ladders = 0usize;
        let mut tower_ladders = 0usize;
        for node in &self.tech_tree {
            let Some(ladder) = &node.ladder else { continue };
            assert!(
                node.cost >= 1,
                "data/game: ladder {} must price its first tier",
                node.id
            );
            assert!(
                ladder.growth >= 2,
                "data/game: ladder {} grows geometrically (growth ≥ 2)",
                node.id
            );
            if let Some(bound) = ladder.bound {
                assert!(
                    bound >= 1,
                    "data/game: ladder {} bounds at least one tier",
                    node.id
                );
            }
            match &node.effect {
                Effect::RaiseEnergyCap { .. } => energy_ladders += 1,
                Effect::RaiseTowerCap { .. } => tower_ladders += 1,
                other => panic!(
                    "data/game: ladder {} repeats a cap raise, not {other:?}",
                    node.id
                ),
            }
        }
        assert!(
            energy_ladders <= 1,
            "data/game: one repeatable energy-cap ladder at most"
        );
        assert!(
            tower_ladders <= 1,
            "data/game: one repeatable tower-cap ladder at most"
        );
    }

    /// The 008 D8 shape grammar (019 P7.4): the glyph vocabulary is closed
    /// and the four archetypes cover it one-to-one; every hitbox silhouette
    /// is authored and distinct; the polygon archetypes keep their 3/4/6
    /// vertex hulls and carry no arc; the shield's arc hull encodes its
    /// front arc — level endpoints symmetric about the facing, sweeping at
    /// least the authored `shieldArcDeg`.
    fn assert_glyph_shapes(&self) {
        let order = |g: Glyph| match g {
            Glyph::Triangle => 0,
            Glyph::Fork => 1,
            Glyph::Hexagon => 2,
            Glyph::Ring => 3,
        };
        let mut covered: Vec<(usize, &str)> =
            self.enemies.iter().map(|e| (order(e.glyph), e.id.as_str())).collect();
        covered.sort();
        assert_eq!(
            covered.iter().map(|(o, _)| *o).collect::<Vec<_>>(),
            vec![0, 1, 2, 3],
            "data/game: the four archetypes must cover the closed glyph vocabulary one-to-one: {covered:?}"
        );
        for enemy in &self.enemies {
            for other in &self.enemies {
                if enemy.id != other.id {
                    assert_ne!(
                        enemy.hitbox, other.hitbox,
                        "data/game: {} and {} share a silhouette",
                        enemy.id, other.id
                    );
                }
            }
            let (vertices, arcs) = Self::outline_grammar(&enemy.hitbox);
            match enemy.glyph {
                Glyph::Triangle => {
                    assert_eq!(vertices, 3, "data/game: the chaser hull keeps 3 vertices");
                    assert!(arcs.is_empty(), "data/game: the chaser hull is a pure polygon");
                }
                Glyph::Fork => {
                    assert_eq!(vertices, 4, "data/game: the swarm hull keeps 4 vertices");
                    assert!(arcs.is_empty(), "data/game: the swarm hull is a pure polygon");
                }
                Glyph::Hexagon => {
                    assert_eq!(vertices, 6, "data/game: the tank hull keeps 6 vertices");
                    assert!(arcs.is_empty(), "data/game: the tank hull is a pure polygon");
                }
                Glyph::Ring => {
                    assert_eq!(arcs.len(), 1, "data/game: the shield hull carries exactly one arc");
                    let (r, from, to) = arcs[0];
                    assert!(r > 0.0, "data/game: the shield arc carries a radius");
                    // The hull faces along its authored axis: level endpoints,
                    // symmetric about x = 0, bulging forward.
                    assert!(
                        (from.0 + to.0).abs() < 1e-6 && (from.1 - to.1).abs() < 1e-6,
                        "data/game: the shield arc endpoints ({from:?}, {to:?}) must sit level and symmetric"
                    );
                    // The arc's sweep encodes the front arc: the hull covers
                    // at least the blocking width the sim reads.
                    let half_chord = ((to.0 - from.0) * (to.0 - from.0)
                        + (to.1 - from.1) * (to.1 - from.1))
                        .sqrt()
                        / 2.0;
                    let sweep = 2.0 * (half_chord / r).clamp(0.0, 1.0).asin().to_degrees();
                    assert!(
                        sweep >= enemy.shield_arc(),
                        "data/game: the shield arc sweeps {sweep}°, under the authored front arc {}",
                        enemy.shield_arc()
                    );
                }
            }
        }
    }

    /// Every reference program's draw fits a fresh purse's first ladder
    /// tier (the data base plus the energy ladder's raise) — a new player
    /// can load every fixture after one `energyTier` buy (027 D6/R29).
    /// Mid-sequence the raises still sit in the tree; the R22 data pass
    /// folds them into the base and this bound tightens to the base. The
    /// cap sums over `self` — the constructor runs inside the
    /// `Content::shared()` LazyLock, so the world-level helpers (which
    /// re-enter the singleton) are off-limits here.
    fn assert_program_draws(&self) {
        let mut boot_cap = self.energy_cap_base;
        for node in &self.tech_tree {
            if node.ladder.is_some() {
                if let Effect::RaiseEnergyCap { amount } = node.effect {
                    boot_cap += amount;
                    break;
                }
            }
        }
        let boot_cap = boot_cap as f64;
        for reference in &self.scorecard.programs {
            let draw = self.program_energy_draw(&reference.program);
            assert!(
                draw <= boot_cap,
                "data/game: {} draws {draw} over the boot cap {boot_cap}",
                reference.name,
            );
        }
    }
}
