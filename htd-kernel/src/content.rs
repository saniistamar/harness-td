//! The authored content model: enemies, squads, weapons, the tech tree,
//! waves, the economy, the node catalogue and the scorecard roster. One
//! struct per JSON file under `content/`; [`Content::load`] assembles them
//! into the artifact the generator emits.
//!
//! Field names are camelCase in the artifact (the decks and the web client
//! read it directly).

use crate::language::NodeDef;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::LazyLock;

// ---- shared vocabularies ----

/// The enemy glyph vocabulary (the pie symbols page is the same set).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum Glyph {
    Triangle,
    Fork,
    Hexagon,
    Ring,
}

/// The enemy tag axis: how the body approaches and what resists it. The
/// `value.target_tag` node's field options are exactly these variants.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum Tag {
    Fast,
    Single,
    Thin,
    Slow,
    Heavy,
    Shield,
    BeamResistant,
}

impl Tag {
    /// Every variant, in declaration order — the canonical option list.
    pub fn all() -> &'static [Tag] {
        &[
            Tag::Fast,
            Tag::Single,
            Tag::Thin,
            Tag::Slow,
            Tag::Heavy,
            Tag::Shield,
            Tag::BeamResistant,
        ]
    }

    /// The variant's artifact string.
    pub fn as_str(self) -> &'static str {
        match self {
            Tag::Fast => "fast",
            Tag::Single => "single",
            Tag::Thin => "thin",
            Tag::Slow => "slow",
            Tag::Heavy => "heavy",
            Tag::Shield => "shield",
            Tag::BeamResistant => "beamResistant",
        }
    }
}

/// The squad-profile axis — separate from the enemy tag axis. A squad's
/// profile is the AI's read of the formation.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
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

/// Weapon family (the four deck families).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum WeaponFamily {
    Beam,
    Bullet,
    Wave,
    Grenade,
}

/// Weapon delivery shape.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum WeaponShape {
    Hitscan,
    Projectile,
    Cone,
    Splash,
}

/// How a weapon leads a moving target. The `harness-td/016` D5 contract;
/// `Speed` carries the authored distance factor in `lead_factor`.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum LeadBehavior {
    Direct,
    Speed,
    None,
}

/// Tech-tree branch.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub enum Branch {
    Energy,
    Modules,
    Weapons,
    Utility,
}

/// What buying a tech node does. Every reference (weapon id, node key)
/// must resolve — `tests/content.rs` asserts it.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(tag = "kind", rename_all = "camelCase"))]
pub enum Effect {
    RaiseEnergyCap { amount: u32 },
    RaiseModuleCap { amount: u32 },
    UnlockWeapon { weapon: String },
    UnlockNode { node: String },
}

// ---- records ----

/// An enemy: data, not code. The sim derives hp/speed/leak/bounty from this
/// record; the renderer draws the authored hitbox.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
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
    /// Tower damage on leak.
    pub leak: f64,
    /// Credits granted on kill, before the wave multiplier.
    pub bounty: f64,
    pub tags: Vec<Tag>,
    pub note: String,
}

/// One body of a squad formation: which enemy, where it walks in, and how
/// long after the slot fires it spawns.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct SquadMember {
    /// An enemy id.
    pub enemy: String,
    pub x: f64,
    pub y: f64,
    /// Spawn delay in seconds after the slot opens.
    #[serde(default)]
    #[cfg_attr(feature = "schema", schemars(default))]
    pub delay: f64,
}

/// A squad: the premade formation the wave AI buys. `cost` is the member
/// point total plus a formation premium.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Squad {
    pub id: String,
    pub name: String,
    pub cost: u32,
    pub profile: Vec<ProfileTag>,
    /// What the formation punishes.
    pub read: String,
    pub members: Vec<SquadMember>,
}

/// A weapon: one of the four families. `id` is the projectile key the
/// program language wires into `flow.fire` / `value.lead`; `family` is the
/// deck's family axis.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Weapon {
    pub id: String,
    pub family: WeaponFamily,
    pub name: String,
    pub shape: WeaponShape,
    /// The weapon's draw on the module's energy budget (wired or not).
    pub energy: u32,
    /// The lead behavior and, for `Speed`, the authored distance factor.
    pub lead_behavior: LeadBehavior,
    pub lead_factor: f64,
    /// The tech node that unlocks the family.
    pub unlock: String,
    pub note: String,
}

/// A tech-tree node.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct TechNode {
    pub id: String,
    pub label: String,
    pub branch: Branch,
    pub effect: Effect,
    /// Credits; 0 marks the starting kit (authored owned, unpurchasable).
    pub cost: u32,
    pub prerequisites: Vec<String>,
    pub tier: u32,
}

/// One anchor of the wave ladder. The run formula interpolates between the
/// authored anchors; `points_per_slot` is the derived display value and
/// must satisfy `budget == slots × points_per_slot`.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct WavePoint {
    pub wave: u32,
    pub budget: u32,
    pub slots: u32,
    pub points_per_slot: f64,
}

/// One bracket of the bounty curve: from `from_wave` on (until the next
/// bracket), kills pay `multiplier ×` the enemy bounty.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct BountyBracket {
    pub from_wave: u32,
    pub multiplier: u32,
}

/// The one wallet and its sinks.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Economy {
    pub wallet_start: u32,
    /// Placement cost: `placement_base × placement_exponent^n` for the
    /// nth placement (10 · 2^n).
    pub placement_base: u32,
    pub placement_exponent: u32,
    /// The move-cost rule, as the GDD writes it.
    pub move_cost_rule: String,
    /// The kill payout rule, as the GDD writes it.
    pub payout_rule: String,
    /// The wave AI's spending rule, as the GDD writes it.
    pub wave_buy_rule: String,
    pub bounty_curve: Vec<BountyBracket>,
}

/// A scorecard reference program: a named program with its node list, the
/// draw test's subject.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct RefProgram {
    pub name: String,
    /// False for a design fixture the 002/006 runtime cannot load yet:
    /// the wave program wires a 014 weapon family the legacy `flow.fire`
    /// enum does not carry. The artifact states the gap instead of
    /// blessing an unrunnable program.
    pub implemented: bool,
    pub program: crate::language::Program,
}

/// The scorecard roster: the eight situations (each resolves to a squad id)
/// and the six reference programs. The matrix outcomes stay in the stdb's
/// scorecard harness.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Scorecard {
    pub situations: Vec<String>,
    pub programs: Vec<RefProgram>,
}

/// The whole artifact.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[cfg_attr(feature = "schema", schemars(rename_all = "camelCase"))]
pub struct Content {
    pub version: u32,
    pub enemies: Vec<Enemy>,
    pub squads: Vec<Squad>,
    pub weapons: Vec<Weapon>,
    pub tech_tree: Vec<TechNode>,
    pub waves: Vec<WavePoint>,
    pub economy: Economy,
    pub nodes: Vec<NodeDef>,
    pub scorecard: Scorecard,
    /// The pre-kit energy base; the starting kit's energy I raises it to
    /// the boot cap (the 20 / 24 / 30 ladder).
    pub energy_cap_base: u32,
    /// The module cap before the tree's module raises (4 → 5 → 6).
    pub module_cap_base: u32,
}

/// Version + cap constants (the small non-collection slice of the artifact).
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    version: u32,
    energy_cap_base: u32,
    module_cap_base: u32,
}

fn parse<T: serde::de::DeserializeOwned>(what: &'static str, raw: &'static str) -> T {
    serde_json::from_str(raw).unwrap_or_else(|e| panic!("content/{what}.json: {e}"))
}

impl Content {
    /// Parse the authored content embedded in the crate.
    pub fn load() -> Content {
        let manifest: Manifest = parse("manifest", include_str!("content/manifest.json"));
        Content {
            version: manifest.version,
            energy_cap_base: manifest.energy_cap_base,
            module_cap_base: manifest.module_cap_base,
            enemies: parse("enemies", include_str!("content/enemies.json")),
            squads: parse("squads", include_str!("content/squads.json")),
            weapons: parse("weapons", include_str!("content/weapons.json")),
            tech_tree: parse("tech-tree", include_str!("content/tech-tree.json")),
            waves: parse("waves", include_str!("content/waves.json")),
            economy: parse("economy", include_str!("content/economy.json")),
            nodes: parse("nodes", include_str!("content/nodes.json")),
            scorecard: parse("scorecard", include_str!("content/scorecard.json")),
        }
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

    /// The projectile keys `flow.fire` accepts — the sim's implemented
    /// weapons, in catalog order.
    pub fn projectiles(&self) -> &[String] {
        self.field_options("flow.fire", "projectile")
    }

    /// The target-selection policies `flow.target` accepts.
    pub fn target_modes(&self) -> &[String] {
        self.field_options("flow.target", "mode")
    }

    /// The bounty multiplier in force at `wave` (last bracket ≤ wave).
    pub fn bounty_multiplier(&self, wave: u32) -> u32 {
        self.economy
            .bounty_curve
            .iter()
            .rev()
            .find(|b| b.from_wave <= wave)
            .map(|b| b.multiplier)
            .unwrap_or(1)
    }

    /// Total energy draw of a reference program: the catalog energy of every
    /// node plus the record energy of each distinct weapon wired into a
    /// `flow.fire` / `value.lead` (both wired weapons draw whether selected
    /// or not — breadth competes with depth).
    pub fn program_energy_draw(&self, program: &crate::language::Program) -> f64 {
        let mut draw: f64 = program
            .nodes
            .iter()
            .map(|n| self.node_def(&n.type_key).map_or(0.0, |d| d.energy as f64))
            .sum();
        let mut wired: BTreeMap<&str, ()> = BTreeMap::new();
        for node in &program.nodes {
            if node.type_key == "flow.fire" || node.type_key == "value.lead" {
                if let Some(w) = node.fields.get("projectile").and_then(|v| v.as_str()) {
                    wired.insert(w, ());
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
}
