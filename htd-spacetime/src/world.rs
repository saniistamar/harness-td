//! The world simulation core: circular arena, tower at center, waves,
//! chaser/swarm/tank/shield archetypes, projectiles, modules, economy.
//!
//! Pure over plain structs — no spacetime types. The tick reducer hydrates a
//! `SimState` from the table rows, steps one tick, and writes back; the
//! scorecard harness drives the same `step` headlessly for thousands of ticks.

use crate::geom::{ARENA_RADIUS, TOWER_RADIUS, dist};
use crate::language::compile::compile;
use crate::language::interpret::{Runtime, tick_runtime};
use crate::language::types::{CompiledProgram, Host, WorldReader, sanitize, wrap};
use rand_chacha::ChaCha12Rng;
use rand_core::{RngCore, SeedableRng};

// ---- tuning table (002 D8/D9: baselines, tuned by the pinned scorecard) ----

/// Fixed-rate tick: 50 ms (20 Hz).
pub const TICK_MS: u64 = 50;
/// Wave 1 baseline pace: one enemy every 40 ticks (2 s).
pub const BASE_SPAWN_INTERVAL: f64 = 40.0;
/// Wave 1 baseline chaser HP.
pub const BASE_ENEMY_HP: f64 = 3.0;
/// Wave 1 baseline chaser speed (units per tick; 0.8 = 16 u/s — a wave-1
/// chaser reaches the tower in ~50 s, inside the 60 s wave, so the naive
/// boot defense visibly bleeds: M6).
pub const BASE_ENEMY_SPEED: f64 = 0.8;
/// Spawn rate and HP scale by 1.30 per wave number (M4: the 1.15 curve never
/// re-breaks a competent defense in-window).
pub const WAVE_SCALE: f64 = 1.30;
/// Spawn interval never drops below this many ticks.
pub const MIN_SPAWN_INTERVAL: f64 = 2.0;
/// A wave runs this long before advancing (60 s at 20 Hz).
pub const WAVE_DURATION_TICKS: u32 = 1200;
/// Tower integrity; a depleted tower restarts the wave.
pub const INTEGRITY_MAX: f64 = 100.0;
/// Modules per world.
pub const MODULE_CAP: usize = 4;
/// A wall gap between ticks longer than this many seconds is a pause (a
/// sprite pause resumed): the resumed tick resets the wave clock to a full
/// window instead of playing catch-up, and `world.pause_skips` counts it.
pub const PAUSE_GAP_SECS: u64 = 5;
/// Placement cost: rises with the module count already placed.
pub fn place_cost(existing: usize) -> f64 {
    10.0 * 2f64.powi(existing as i32)
}
/// Move cost: rises with the wave number.
pub fn move_cost(wave: u32) -> f64 {
    1.0 + ((wave as f64 - 1.0) / 3.0).floor()
}
/// Kill reward (M5): kind base × (1 + ⌊(wave−1)/2⌋) — wave 1–2 pays base,
/// wave 3–4 pays double, and so on. Camping early waves visibly underpays.
pub fn kill_value(kind: EnemyKind, wave: u32) -> f64 {
    kind.value() * (1.0 + ((wave.max(1) - 1) / 2) as f64)
}
/// Boot resource: covers two placements at wave 1 costs.
pub const BOOT_RESOURCE: f64 = 30.0;
/// Where the boot module stands: east of the tower. Every enemy approach
/// path passes within 200 units of this point — the sweep disc covers the
/// whole rim (closest approach to (200,0) on any path is 200·|sin φ| ≤ 200).
pub const BOOT_MODULE_POS: (f64, f64) = (200.0, 0.0);

// Projectiles — damage numbers ported from the prototype registry, then
// retuned for the circular arena by the pinned scorecard (002 D9): the beam
// one-shots wave-1 chasers and swarms, shells one-shot swarms and 2-shot
// chasers.
pub const BOLT_SPEED: f64 = 9.0;
pub const BOLT_DMG: f64 = 1.0;
pub const BOLT_R: f64 = 4.0;
pub const BOLT_TTL: u32 = 240;
pub const SHELL_SPEED: f64 = 6.0;
pub const SHELL_DMG: f64 = 4.0;
pub const SHELL_SPLASH: f64 = 55.0;
pub const SHELL_R: f64 = 6.0;
pub const SHELL_TTL: u32 = 240;
/// Beams one-shot wave-1 chasers and swarms, two-shot tanks.
pub const BEAM_DMG: f64 = 4.0;
/// Hitscan range 300: every enemy approach passes within 240 of the module
/// (closest walked approach is 200·|sin φ| + 40 at the leak ring), so an
/// aimed beam can engage anything from the boot position.
pub const BEAM_RANGE: f64 = 300.0;
pub const BEAM_WIDTH: f64 = 12.0;
pub const BEAM_FX_TTL: u32 = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EnemyKind {
    Chaser,
    Swarm,
    Tank,
    /// Wave-8+ elite: high HP and BEAM-immune (M3). Beams splash off it —
    /// the stock beam-primary defense fails and shells become load-bearing.
    Shield,
}

impl EnemyKind {
    pub fn as_str(self) -> &'static str {
        match self {
            EnemyKind::Chaser => "chaser",
            EnemyKind::Swarm => "swarm",
            EnemyKind::Tank => "tank",
            EnemyKind::Shield => "shield",
        }
    }
    pub fn parse(s: &str) -> Self {
        match s {
            "swarm" => EnemyKind::Swarm,
            "tank" => EnemyKind::Tank,
            "shield" => EnemyKind::Shield,
            _ => EnemyKind::Chaser,
        }
    }
    fn hp_mult(self) -> f64 {
        match self {
            EnemyKind::Chaser => 1.0,
            EnemyKind::Swarm => 0.5,
            EnemyKind::Tank => 3.0,
            EnemyKind::Shield => 8.0,
        }
    }
    /// Speed as a ratio of the world's baseline enemy speed.
    fn speed_mult(self) -> f64 {
        match self {
            EnemyKind::Chaser => 1.0,
            EnemyKind::Swarm => 5.0 / 3.0,
            EnemyKind::Tank => 2.0 / 3.0,
            EnemyKind::Shield => 0.5,
        }
    }
    fn radius(self) -> f64 {
        match self {
            EnemyKind::Chaser => 10.0,
            EnemyKind::Swarm => 7.0,
            EnemyKind::Tank => 14.0,
            EnemyKind::Shield => 16.0,
        }
    }
    /// Damage to the tower on leak.
    fn leak_damage(self) -> f64 {
        match self {
            EnemyKind::Chaser => 5.0,
            EnemyKind::Swarm => 3.0,
            EnemyKind::Tank => 10.0,
            EnemyKind::Shield => 15.0,
        }
    }
    /// Resource granted on kill, before the wave scaling (M5).
    fn value(self) -> f64 {
        match self {
            EnemyKind::Chaser | EnemyKind::Swarm => 1.0,
            EnemyKind::Tank => 3.0,
            EnemyKind::Shield => 2.0,
        }
    }
    /// M3: beams deal 0 to shields — the forced-adaptation hook.
    fn beam_immune(self) -> bool {
        self == EnemyKind::Shield
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Enemy {
    pub id: u64,
    pub kind: EnemyKind,
    pub x: f64,
    pub y: f64,
    pub hp: f64,
    pub r: f64,
    pub speed: f64,
    /// The wave this enemy spawned in (M2): the client prices max HP from
    /// it, so render-time rings never lie about a boundary-crossing enemy.
    pub spawn_wave: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProjKind {
    Bolt,
    Shell,
}

impl ProjKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ProjKind::Bolt => "bolt",
            ProjKind::Shell => "shell",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Projectile {
    pub id: u64,
    pub kind: ProjKind,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub dmg: f64,
    pub splash: f64,
    pub r: f64,
    pub ttl: u32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Beam {
    pub id: u64,
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub ttl: u32,
}

/// A player module: its interpreter runtime plus its id. Position, heading,
/// frame, latch and target mode all live inside the runtime.
#[derive(Debug, Clone)]
pub struct ModuleUnit {
    pub id: u32,
    pub rt: Runtime,
}

/// Enemy archetype mix policy. `Wave` is the live progression curve; the
/// scorecard situations pin a single archetype like the prototype did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mix {
    Wave,
    ChaserOnly,
    SwarmOnly,
    TankOnly,
    /// The M3 scorecard situation: shield-only spawns — beams deal 0.
    ShieldOnly,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SimConfig {
    /// Advance the wave number every WAVE_DURATION_TICKS.
    pub waves_enabled: bool,
    /// Depleted integrity restarts the wave (scorecard runs disable this to
    /// keep 3000-tick runs comparable, like the prototype's lives-free sim).
    pub integrity_enabled: bool,
    pub spawn_interval: f64,
    pub enemy_hp: f64,
    pub enemy_speed: f64,
    pub mix: Mix,
}

impl SimConfig {
    /// The live progression defaults.
    pub fn live() -> Self {
        SimConfig {
            waves_enabled: true,
            integrity_enabled: true,
            spawn_interval: BASE_SPAWN_INTERVAL,
            enemy_hp: BASE_ENEMY_HP,
            enemy_speed: BASE_ENEMY_SPEED,
            mix: Mix::Wave,
        }
    }

    pub fn spawn_interval_at(&self, wave: u32) -> f64 {
        if !self.waves_enabled {
            return self.spawn_interval;
        }
        (self.spawn_interval / WAVE_SCALE.powi(wave as i32 - 1)).max(MIN_SPAWN_INTERVAL)
    }

    pub fn hp_at(&self, wave: u32) -> f64 {
        if !self.waves_enabled {
            return self.enemy_hp;
        }
        self.enemy_hp * WAVE_SCALE.powi(wave as i32 - 1)
    }
}

/// The scorecard situations — the stream/rush/tanks analogues.
pub const SITUATIONS: &[(&str, SimConfig)] = &[
    (
        "stream",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 40.0,
            enemy_hp: 3.0,
            enemy_speed: 0.6,
            mix: Mix::ChaserOnly,
        },
    ),
    (
        "rush",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 20.0,
            enemy_hp: 4.0, // swarm ×0.5 → 2 effective HP
            enemy_speed: 1.0,
            mix: Mix::SwarmOnly,
        },
    ),
    (
        "tanks",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 30.0,
            enemy_hp: 8.0,
            enemy_speed: 0.4,
            mix: Mix::TankOnly,
        },
    ),
    (
        // M3: the wave-8 analogue — shield-only spawns at a wave-8 pace.
        // Beam-only programs deal literally nothing; shell programs hold.
        "shield",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 60.0,
            enemy_hp: 2.0,   // ×8 shield mult → 16 effective HP
            enemy_speed: 1.0, // ×0.5 shield mult → 0.5 u/tick, like live wave 8
            mix: Mix::ShieldOnly,
        },
    ),
];

pub fn situation(name: &str) -> SimConfig {
    SITUATIONS
        .iter()
        .find(|(n, _)| *n == name)
        .map(|(_, c)| *c)
        .unwrap_or_else(|| panic!("unknown situation: {name}"))
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Stats {
    pub kills: u32,
    pub leaks: u32,
    pub shots: u32,
    pub hits: u32,
    pub first_kill_tick: Option<u64>,
}

#[derive(Debug, Clone)]
pub struct SimState {
    pub config: SimConfig,
    pub tick_no: u64,
    pub integrity: f64,
    pub resource: f64,
    pub wave: u32,
    pub highest_wave: u32,
    /// The hidden stream's generator (006 D1): keyed ChaCha12, hydrated from
    /// the private `rng_secrets` row. Draws advance it; the reducer snapshots
    /// 32 fresh bytes after the tick as the next tick's seed. `step()` parks
    /// it out of the field (`None`) for the module loop, so a draw spelled
    /// `self.rng` there panics instead of silently reading a placeholder
    /// stream.
    pub rng: Option<ChaCha12Rng>,
    pub spawn_timer: f64,
    pub wave_timer: u32,
    pub next_id: u64,
    pub next_module_id: u32,
    /// Wave restarts on depleted integrity this run (R12 observability).
    pub restarts: u64,
    /// Lifetime kills across every wave this run (M1 measurement surface).
    pub kills_lifetime: u64,
    /// Kills in the current wave only; resets when the wave number changes
    /// or a wave restarts (M1).
    pub wave_kills: u32,
    pub modules: Vec<ModuleUnit>,
    pub enemies: Vec<Enemy>,
    pub projectiles: Vec<Projectile>,
    pub beams: Vec<Beam>,
    pub stats: Stats,
}

impl SimState {
    /// A fresh world with its boot module. An unparseable program idles the
    /// module (and records the refusal) instead of panicking.
    ///
    /// The fixed-seed seam (006 D7): tests inject fixed 32-byte keys through
    /// it; production seeds come from the private `rng_secrets` row.
    pub fn new(config: SimConfig, key: [u8; 32], program_json: &str) -> Self {
        let mut state = SimState {
            config,
            tick_no: 0,
            integrity: INTEGRITY_MAX,
            resource: BOOT_RESOURCE,
            wave: 1,
            highest_wave: 1,
            rng: Some(ChaCha12Rng::from_seed(key)),
            spawn_timer: config.spawn_interval_at(1),
            wave_timer: WAVE_DURATION_TICKS,
            next_id: 1,
            next_module_id: 1,
            restarts: 0,
            kills_lifetime: 0,
            wave_kills: 0,
            modules: Vec::new(),
            enemies: Vec::new(),
            projectiles: Vec::new(),
            beams: Vec::new(),
            stats: Stats::default(),
        };
        let (x, y) = BOOT_MODULE_POS;
        let (rt, error) = compile_or_idle(program_json, x, y);
        let mut rt = rt;
        rt.error = error;
        state.modules.push(ModuleUnit { id: state.next_module_id, rt });
        state.next_module_id += 1;
        state
    }

    pub fn add_module(&mut self, x: f64, y: f64, program_json: &str) {
        let (mut rt, error) = compile_or_idle(program_json, x, y);
        rt.error = error;
        self.modules.push(ModuleUnit { id: self.next_module_id, rt });
        self.next_module_id += 1;
    }

    /// Advance the world by one 50 ms tick.
    pub fn step(&mut self) {
        self.tick_no += 1;

        // 1. Programs run. Modules tick in id order; each module reads the
        //    world as of its own turn and its effects land before the next
        //    module's interpreter runs — deterministic interleaving.
        self.modules.sort_by_key(|m| m.id);
        // The generator is not Copy: park it in a plain local for the module
        // loop — the field sits at None meanwhile, so an in-loop draw spelled
        // `self.rng` panics instead of silently reading a placeholder stream.
        let mut rng = self
            .rng
            .take()
            .expect("chain already parked — step must never reenter");
        for i in 0..self.modules.len() {
            let mut queue = SpawnQueue::default();
            {
                let SimState { modules, enemies, tick_no, resource, .. } = self;
                let x = modules[i].rt.x;
                let y = modules[i].rt.y;
                let heading = modules[i].rt.heading;
                let target_mode = modules[i].rt.target_mode;
                let mut reader = ModuleReader {
                    enemies: &*enemies,
                    tick_no: *tick_no,
                    resource: *resource,
                    x,
                    y,
                    heading,
                    target_mode,
                    rng: &mut rng,
                };
                tick_runtime(&mut modules[i].rt, &mut reader, &mut queue);
            }
            let (x, y) = (self.modules[i].rt.x, self.modules[i].rt.y);
            self.apply_queue(x, y, &queue);
            // flow.move economy: wave-scaled charge, floored at what we hold.
            for _ in 0..queue.moves {
                let cost = move_cost(self.wave);
                self.resource -= self.resource.min(cost);
            }
        }
        self.rng = Some(rng);

        // 2. Wave spawn.
        self.spawn_timer -= 1.0;
        if self.spawn_timer <= 0.0 {
            self.spawn_timer += self.config.spawn_interval_at(self.wave);
            self.spawn_enemy();
        }

        // 3. Enemies walk toward the tower; leaks hit integrity.
        let mut leaked_damage = 0.0;
        let mut leaks = 0u32;
        self.enemies.retain_mut(|e| {
            let d = dist(e.x, e.y, 0.0, 0.0);
            if d <= TOWER_RADIUS + e.r {
                leaked_damage += e.kind.leak_damage();
                leaks += 1;
                return false;
            }
            e.x -= e.x / d * e.speed;
            e.y -= e.y / d * e.speed;
            true
        });
        self.stats.leaks += leaks;
        if self.config.integrity_enabled {
            self.integrity -= leaked_damage;
        }

        // 4. Projectiles.
        self.step_projectiles();

        // 5. Beam FX decay.
        for b in &mut self.beams {
            b.ttl -= 1;
        }
        self.beams.retain(|b| b.ttl > 0);

        // 6. Wave progression / restart.
        if self.config.waves_enabled {
            self.wave_timer -= 1;
            if self.wave_timer == 0 {
                self.wave += 1;
                self.highest_wave = self.highest_wave.max(self.wave);
                self.wave_timer = WAVE_DURATION_TICKS;
                self.spawn_timer = self.config.spawn_interval_at(self.wave);
                self.wave_kills = 0; // M1: per-wave measurement resets on change
            }
        }
        if self.config.integrity_enabled && self.integrity <= 0.0 {
            // Wave restart: all progress KEPT (resources, modules, programs,
            // highest_wave); the wave number stays and the pressure resumes.
            self.restarts += 1;
            self.integrity = INTEGRITY_MAX;
            self.enemies.clear();
            self.projectiles.clear();
            self.beams.clear();
            self.spawn_timer = self.config.spawn_interval_at(self.wave);
            self.wave_timer = WAVE_DURATION_TICKS;
            self.wave_kills = 0; // the wave starts over — its kills do too
        }
    }

    fn spawn_enemy(&mut self) {
        let wave = self.wave;
        let kind = match self.config.mix {
            Mix::ChaserOnly => EnemyKind::Chaser,
            Mix::SwarmOnly => EnemyKind::Swarm,
            Mix::TankOnly => EnemyKind::Tank,
            Mix::ShieldOnly => EnemyKind::Shield,
            Mix::Wave => {
                let r = draw01(self.rng.as_mut().expect("chain drawn while parked — a module-loop draw would read an agent-known stream"));
                if wave <= 2 {
                    EnemyKind::Chaser
                } else if wave <= 4 {
                    if r < 0.6 {
                        EnemyKind::Chaser
                    } else {
                        EnemyKind::Swarm
                    }
                } else if wave < 8 {
                    if r < 0.45 {
                        EnemyKind::Chaser
                    } else if r < 0.8 {
                        EnemyKind::Swarm
                    } else {
                        EnemyKind::Tank
                    }
                    // M3: shields join from wave 8 — roughly one spawn in ten.
                } else if r < 0.40 {
                    EnemyKind::Chaser
                } else if r < 0.70 {
                    EnemyKind::Swarm
                } else if r < 0.90 {
                    EnemyKind::Tank
                } else {
                    EnemyKind::Shield
                }
            }
        };
        let angle = draw01(self.rng.as_mut().expect("chain drawn while parked — a module-loop draw would read an agent-known stream")) * std::f64::consts::TAU;
        let hp = self.config.hp_at(wave) * kind.hp_mult();
        let speed = self.config.enemy_speed * kind.speed_mult();
        self.enemies.push(Enemy {
            id: self.next_id,
            kind,
            x: angle.cos() * ARENA_RADIUS,
            y: angle.sin() * ARENA_RADIUS,
            hp,
            r: kind.radius(),
            speed,
            spawn_wave: wave,
        });
        self.next_id += 1;
    }

    fn apply_queue(&mut self, x: f64, y: f64, queue: &SpawnQueue) {
        for (kind, heading) in &queue.spawns {
            self.stats.shots += 1;
            let rad = heading.to_radians();
            if *kind == "beam" {
                self.fire_beam(x, y, rad);
                continue;
            }
            let kind = if *kind == "shell" { ProjKind::Shell } else { ProjKind::Bolt };
            let (speed, dmg, splash, r, ttl) = match kind {
                ProjKind::Bolt => (BOLT_SPEED, BOLT_DMG, 0.0, BOLT_R, BOLT_TTL),
                ProjKind::Shell => (SHELL_SPEED, SHELL_DMG, SHELL_SPLASH, SHELL_R, SHELL_TTL),
            };
            self.projectiles.push(Projectile {
                id: self.next_id,
                kind,
                x,
                y,
                vx: rad.cos() * speed,
                vy: rad.sin() * speed,
                dmg,
                splash,
                r,
                ttl,
            });
            self.next_id += 1;
        }
    }

    /// Hitscan: first enemy along the ray within range and width.
    fn fire_beam(&mut self, x: f64, y: f64, rad: f64) {
        let dx = rad.cos();
        let dy = rad.sin();
        let mut best: Option<usize> = None;
        let mut best_t = f64::INFINITY;
        for (i, e) in self.enemies.iter().enumerate() {
            let ex = e.x - x;
            let ey = e.y - y;
            let t = ex * dx + ey * dy;
            let perp = (ex * dy - ey * dx).abs();
            if t > 0.0 && t <= BEAM_RANGE + e.r && perp <= BEAM_WIDTH + e.r && t < best_t {
                best = Some(i);
                best_t = t;
            }
        }
        let end = match best {
            Some(i) => dist(x, y, self.enemies[i].x, self.enemies[i].y),
            None => BEAM_RANGE,
        };
        self.beams.push(Beam { id: self.next_id, x1: x, y1: y, x2: x + dx * end, y2: y + dy * end, ttl: BEAM_FX_TTL });
        self.next_id += 1;
        if let Some(i) = best {
            // M3: beams splash off shields — the tracer draws, no damage lands.
            if !self.enemies[i].kind.beam_immune() {
                self.damage(i, BEAM_DMG);
            }
        }
    }

    /// Apply damage to enemy index; credit hits and kills.
    fn damage(&mut self, i: usize, dmg: f64) {
        self.stats.hits += 1;
        let e = &mut self.enemies[i];
        e.hp -= dmg;
        if e.hp <= 0.0 {
            let kind = e.kind;
            self.enemies.remove(i);
            self.credit_kill(kind);
        }
    }

    /// Kill bookkeeping: stats, lifetime + per-wave counters (M1), and the
    /// wave-scaled reward (M5).
    fn credit_kill(&mut self, kind: EnemyKind) {
        self.stats.kills += 1;
        self.kills_lifetime += 1;
        self.wave_kills += 1;
        self.resource += kill_value(kind, self.wave);
        if self.stats.first_kill_tick.is_none() {
            self.stats.first_kill_tick = Some(self.tick_no);
        }
    }

    fn step_projectiles(&mut self) {
        let projectiles = std::mem::take(&mut self.projectiles);
        let mut survivors: Vec<Projectile> = Vec::with_capacity(projectiles.len());
        for mut p in projectiles {
            p.x += p.vx;
            p.y += p.vy;
            p.ttl -= 1;
            let out_of_arena = p.x * p.x + p.y * p.y > (ARENA_RADIUS + 40.0) * (ARENA_RADIUS + 40.0);
            if p.ttl == 0 || out_of_arena {
                continue;
            }
            // First enemy (in id-ordered storage) within contact radius.
            let hit = self
                .enemies
                .iter()
                .position(|e| dist(e.x, e.y, p.x, p.y) <= e.r + p.r);
            let Some(hit) = hit else {
                survivors.push(p);
                continue;
            };
            if p.splash > 0.0 {
                // Splash: damage every enemy within the radius; dead ones
                // drain after the pass. Highest index first so removals keep
                // the other indices valid.
                let mut dead: Vec<usize> = Vec::new();
                for (i, e) in self.enemies.iter().enumerate() {
                    if dist(e.x, e.y, p.x, p.y) <= p.splash + e.r {
                        dead.push(i);
                    }
                }
                for i in dead.into_iter().rev() {
                    self.stats.hits += 1;
                    self.enemies[i].hp -= p.dmg;
                }
                self.drain_dead();
            } else {
                self.damage(hit, p.dmg);
            }
        }
        self.projectiles = survivors;
    }

    /// Remove dead enemies (in index order), crediting kills and income.
    fn drain_dead(&mut self) {
        let mut i = 0;
        while i < self.enemies.len() {
            if self.enemies[i].hp <= 0.0 {
                let kind = self.enemies[i].kind;
                self.enemies.remove(i);
                self.credit_kill(kind);
            } else {
                i += 1;
            }
        }
    }
}

/// Compile a program for a module; on refusal, fall back to a minimal idle
/// runtime and return the refusal text.
pub fn compile_or_idle(program_json: &str, x: f64, y: f64) -> (Runtime, Option<String>) {
    match compile(program_json) {
        Ok(prog) => (Runtime::new(prog, x, y), None),
        Err(errors) => {
            let msg = errors.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ");
            let mut idle = compile(
                r#"{"version":1,"nodes":[{"id":"s","type":"flow.start","x":0,"y":0}],"edges":[]}"#,
            )
            .expect("idle program compiles");
            // The placeholder is not a real program: it must not overwrite
            // the row's program JSON.
            idle.source = String::new();
            (Runtime::new(idle, x, y), Some(msg))
        }
    }
}

// ---- per-module reader and spawn queue ----

#[derive(Default)]
struct SpawnQueue {
    spawns: Vec<(&'static str, f64)>,
    moves: u32,
}

impl Host for SpawnQueue {
    fn spawn(&mut self, projectile: &'static str, heading_deg: f64) {
        self.spawns.push((projectile, wrap(heading_deg)));
    }
    fn charge_move(&mut self) {
        self.moves += 1;
    }
}

/// Snapshot of a module's runtime context at the start of its tick. The
/// reader sees the world through it — enemies as of this module's turn,
/// position/heading/mode as of tick start.
struct ModuleReader<'a> {
    enemies: &'a [Enemy],
    tick_no: u64,
    resource: f64,
    x: f64,
    y: f64,
    heading: f64,
    target_mode: &'static str,
    rng: &'a mut ChaCha12Rng,
}

impl<'a> ModuleReader<'a> {
    /// The selected enemy under the target mode (ties break on lower id).
    fn select(&self) -> Option<&'a Enemy> {
        match self.target_mode {
            "strongest" => self
                .enemies
                .iter()
                .min_by(|a, b| cmp_f64_desc(a.hp, b.hp).then(a.id.cmp(&b.id))),
            "advanced" => self.enemies.iter().min_by(|a, b| {
                cmp_f64_asc(dist(a.x, a.y, 0.0, 0.0), dist(b.x, b.y, 0.0, 0.0)).then(a.id.cmp(&b.id))
            }),
            _ => self.enemies.iter().min_by(|a, b| {
                cmp_f64_asc(dist(a.x, a.y, self.x, self.y), dist(b.x, b.y, self.x, self.y))
                    .then(a.id.cmp(&b.id))
            }),
        }
    }

    fn enemy_velocity(e: &Enemy) -> (f64, f64) {
        let d = dist(e.x, e.y, 0.0, 0.0).max(1e-9);
        // Archetype speed relative to the world baseline: the enemy row's
        // speed is already the archetype's absolute speed.
        (-(e.x / d) * e.speed, -(e.y / d) * e.speed)
    }
}

fn cmp_f64_asc(a: f64, b: f64) -> std::cmp::Ordering {
    a.partial_cmp(&b).unwrap_or(std::cmp::Ordering::Equal)
}
fn cmp_f64_desc(a: f64, b: f64) -> std::cmp::Ordering {
    b.partial_cmp(&a).unwrap_or(std::cmp::Ordering::Equal)
}

impl WorldReader for ModuleReader<'_> {
    fn heading(&self) -> f64 {
        self.heading
    }

    fn bearing(&self) -> f64 {
        match self.select() {
            Some(e) => wrap((e.y - self.y).atan2(e.x - self.x).to_degrees()),
            None => self.heading,
        }
    }

    /// Intercept bearing for the named projectile assuming constant enemy
    /// velocity — the generalized 2D solve of the prototype's lane form.
    fn lead_bearing(&mut self, projectile: &str) -> f64 {
        let Some(e) = self.select() else {
            return self.heading;
        };
        let e = *e;
        let direct = || wrap((e.y - self.y).atan2(e.x - self.x).to_degrees());
        if projectile == "beam" {
            return direct(); // instant, no lead
        }
        let (vx, vy) = ModuleReader::enemy_velocity(&e);
        let s = if projectile == "shell" { SHELL_SPEED } else { BOLT_SPEED };
        let rel_x = e.x - self.x;
        let rel_y = e.y - self.y;
        // |rel + v·t| = s·t  →  (v·v − s²)t² + 2(rel·v)t + |rel|² = 0
        let a = vx * vx + vy * vy - s * s;
        let b = 2.0 * (rel_x * vx + rel_y * vy);
        let c = rel_x * rel_x + rel_y * rel_y;
        let disc = b * b - 4.0 * a * c;
        if disc < 0.0 {
            return direct();
        }
        let sq = disc.sqrt();
        let t1 = (-b + sq) / (2.0 * a);
        let t2 = (-b - sq) / (2.0 * a);
        let t = [t1, t2]
            .into_iter()
            .filter(|t| t.is_finite() && *t > 0.0)
            .min_by(|p, q| cmp_f64_asc(*p, *q));
        match t {
            Some(t) => wrap((rel_y + vy * t).atan2(rel_x + vx * t).to_degrees()),
            None => direct(),
        }
    }

    fn distance(&mut self) -> f64 {
        match self.select() {
            Some(e) => sanitize(dist(e.x, e.y, self.x, self.y)),
            None => sanitize(f64::INFINITY), // clamps to NUM_CAP: gates read false
        }
    }

    fn count(&self) -> f64 {
        self.enemies.len() as f64
    }

    fn tick(&self) -> f64 {
        self.tick_no as f64
    }

    fn resource(&self) -> f64 {
        self.resource
    }

    fn random(&mut self, min: f64, max: f64) -> f64 {
        let (lo, hi) = if min <= max { (min, max) } else { (max, min) };
        lo + draw01(self.rng) * (hi - lo)
    }
}

// ---- the hidden stream (006 D1): keyed ChaCha12 ----

/// One draw in [0, 1): the top 53 bits of a u64 from the generator, divided
/// by 2^53 — the exact mapping the former xorshift `rng01` gave its call
/// sites. Draw formulas and bands moved unchanged; only the stream differs.
pub fn draw01(rng: &mut ChaCha12Rng) -> f64 {
    (rng.next_u64() >> 11) as f64 / (1u64 << 53) as f64
}

/// Expand a 64-bit seed into a 32-byte key: the u64 written little-endian
/// into each of the four word slots of `[u8; 32]`, occurrence `i` rotated by
/// `17·i` bits so identical words never align. The same expansion `init`
/// applies to the publish-timestamp micros — it spreads one u64's entropy
/// across the key, it does not create any. Tests inject fixed keys through
/// the `SimState::new` seam via this helper; the sim itself never builds keys.
pub fn expand_key_u64(seed: u64) -> [u8; 32] {
    let mut key = [0u8; 32];
    for (i, word) in key.chunks_exact_mut(8).enumerate() {
        word.copy_from_slice(&seed.rotate_left(17 * i as u32).to_le_bytes());
    }
    key
}

// ---- scorecard harness ----

#[derive(Debug, Clone, PartialEq)]
pub struct ScenarioRow {
    pub program: &'static str,
    pub situation: &'static str,
    pub spawned: u32,
    pub killed: u32,
    pub leaked: u32,
    pub shots: u32,
    pub hits: u32,
    pub first_kill_tick: Option<u64>,
    pub error: Option<String>,
}

/// Run one program across one situation for `ticks` ticks with a fixed seed.
/// Wave advance and integrity restart are disabled (scoring mode), matching
/// the prototype harness semantics.
pub fn run_scenario(
    program: &'static str,
    program_json: &str,
    situation_name: &'static str,
    ticks: u32,
    seed: u64,
) -> ScenarioRow {
    let mut state = SimState::new(situation(situation_name), expand_key_u64(seed), program_json);
    for _ in 0..ticks {
        state.step();
    }
    let spawned = state.stats.kills + state.stats.leaks + state.enemies.len() as u32;
    ScenarioRow {
        program,
        situation: situation_name,
        spawned,
        killed: state.stats.kills,
        leaked: state.stats.leaks,
        shots: state.stats.shots,
        hits: state.stats.hits,
        first_kill_tick: state.stats.first_kill_tick,
        error: state.modules.first().and_then(|m| m.rt.error.clone()),
    }
}

/// Compile a program with a context, used by tests and the reducer path.
pub fn compiled(program_json: &str) -> Result<CompiledProgram, String> {
    compile(program_json).map_err(|errors| {
        errors.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ")
    })
}
