//! The system capability: the join code, the world phase and seed
//! rotation. RBAC is by token possession, never identity (D6): the role is
//! a single capability — the first caller of `claim_system` deposits a
//! token whose sha256 is stored (R1: hashed, not raw — owner SQL reads
//! private tables); every privileged call re-hashes the presented token and
//! compares in constant time. Refusals are structured `E_*` errors, never
//! panics — except the 32-byte invariant `expect`s, which panic loud rather
//! than corrupt.

use crate::tables::{
    SystemAuth, rng_secrets, session_secrets, system_auth, worlds,
};
use sha2::{Digest as _, Sha256};
use spacetimedb::{Local, ProcedureContext, Table, procedure};

/// sha256 of the presented token — the form every comparison uses (R1: the
/// raw token never sits in a table).
fn token_sha256(token: &str) -> [u8; 32] {
    Sha256::digest(token.as_bytes()).into()
}

/// Constant-time compare (006 D6): fold-XOR over the bytes; length differs
/// refuse outright (both sides are sha256 outputs in practice).
fn token_matches(stored: &[u8], presented: &[u8]) -> bool {
    stored.len() == presented.len()
        && stored.iter().zip(presented).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}

/// The token check every privileged call runs: hash the presented token,
/// compare against the claim row in constant time.
fn check_system(db: &Local, token: &str) -> Result<[u8; 32], String> {
    let hash = token_sha256(token);
    match db.system_auth().id().find(1) {
        None => Err("E_NO_CLAIM: system role not claimed — call claim_system first".into()),
        Some(row) => {
            if token_matches(&row.token_hash, &hash) {
                Ok(hash)
            } else {
                Err("E_BAD_TOKEN: token does not match the claimed system role".into())
            }
        }
    }
}

/// The token shape floor (R1): exactly 64 hex chars — the stored form is a
/// sha256 digest, so anything else refuses before any row is touched. The
/// shape check rides `E_BAD_TOKEN` (it is the caller's credential that is
/// malformed, not the queue's state).
fn is_hex_64(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Claim the system role (006 D6): the database starts unclaimed; the
/// first caller deposits a token and holds the role. Later calls verify
/// (matching token) or refuse (different token) — refusals are structured,
/// never panics. Idempotent at the runner's boot. The token is exactly 64
/// hex chars (R1's shape floor); empty is just one refused shape.
#[procedure]
pub fn claim_system(ctx: &mut ProcedureContext, token: String) -> Result<String, String> {
    if !is_hex_64(&token) {
        return Err("E_BAD_TOKEN: token must be exactly 64 hex chars".into());
    }
    let hash = token_sha256(&token);
    let created_at = ctx.timestamp;
    ctx.try_with_tx(move |tx| {
        match tx.db.system_auth().id().find(1) {
            None => {
                tx.db.system_auth().insert(SystemAuth { id: 1, token_hash: hash.to_vec(), created_at });
                Ok("claimed".into())
            }
            Some(row) => {
                if token_matches(&row.token_hash, &hash) {
                    Ok("verified".into())
                } else {
                    Err("E_BAD_TOKEN: system role already claimed with a different token".into())
                }
            }
        }
    })
}

/// Re-key the hidden chain with OPERATOR-supplied entropy (006 D1/R5):
/// `fresh_material` — exactly 64 hex chars, parsed through the init path's
/// shape check — is XORed into the chain seed. Rotation is a deliberate
/// re-key, not autonomous leak recovery: the runner never auto-rotates, and
/// the strong recovery remains delete + republish with a fresh `HTD_SEED`.
/// The new seed is built in a fixed `[u8; 32]` — never `Vec` growth — so
/// the 32-byte invariant the hydrate path `expect`s holds.
#[procedure]
pub fn rotate_seed(
    ctx: &mut ProcedureContext,
    token: String,
    fresh_material: String,
) -> Result<String, String> {
    let identity = ctx.database_identity();
    ctx.try_with_tx(move |tx| {
        check_system(&tx.db, &token)?;
        let material: [u8; 32] = crate::reducers::parse_seed_hex(&fresh_material)
            .map_err(|_| "E_BAD_MATERIAL: rotation needs 64 hex chars of fresh entropy".to_owned())?;
        let Some(mut secret) = tx.db.rng_secrets().identity().find(identity) else {
            return Err("E_NO_WORLD: no hidden-chain row — the world is unrecoverable".into());
        };
        let old: [u8; 32] = secret
            .seed
            .as_slice()
            .try_into()
            .expect("rng_secrets.seed is exactly 32 bytes");
        let mut next = [0u8; 32];
        for (n, (o, m)) in next.iter_mut().zip(old.into_iter().zip(material)) {
            *n = o ^ m;
        }
        secret.seed = next.to_vec();
        tx.db.rng_secrets().identity().update(secret);
        Ok("rotated".into())
    })
}

/// The world's phase over the loopback capability: the service's
/// join-code endpoint serves the code only while pregame.
#[procedure]
pub fn world_phase(ctx: &mut ProcedureContext, token: String) -> Result<String, String> {
    let identity = ctx.database_identity();
    ctx.try_with_tx(move |tx| {
        check_system(&tx.db, &token)?;
        let Some(world) = tx.db.worlds().identity().find(identity) else {
            return Err("E_NO_WORLD: no world issued yet".into());
        };
        Ok(match world.phase {
            crate::tables::SessionPhase::Pregame => "pregame".into(),
            crate::tables::SessionPhase::Running => "running".into(),
        })
    })
}

/// Mint or re-mint the join code (027 D3/R3): the system-token capability,
/// mirroring `rotate_seed`'s caller check — the appliance sets the row at
/// boot (`HTD_JOIN_CODE` beside `HTD_SEED` in secrets.env) and re-mints on
/// a leak (R14's recovery path). Allowed while running: a re-mint is a
/// credential rotation, not a session boundary — the roster stays locked.
#[procedure]
pub fn set_join_code(
    ctx: &mut ProcedureContext,
    token: String,
    code: String,
) -> Result<String, String> {
    let identity = ctx.database_identity();
    ctx.try_with_tx(move |tx| {
        check_system(&tx.db, &token)?;
        if code.is_empty() {
            return Err("E_MALFORMED: the join code must not be empty".into());
        }
        let Some(mut row) = tx.db.session_secrets().identity().find(identity) else {
            return Err("E_NO_WORLD: no session row — the world is unrecoverable".into());
        };
        row.code = code.clone();
        tx.db.session_secrets().identity().update(row);
        Ok("set".into())
    })
}
