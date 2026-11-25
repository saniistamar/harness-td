# harness-td architecture

The design record for the sprite appliance first pass. Ground truth:
the code at the cited paths, and the journal `harness-td/002` (its
decisions as `harness-td/002 D<k>`, its rulings as `harness-td/002
R<k>`). Citations resolve against `journals/harness-td/002-sprite-appliance-siege.md`
in the workshop repo.

## The appliance

One fly.io sprite runs the whole game. Three components, one public
door:

```
browser
  │ HTTPS (websocket upgrades included)
  ▼
sprite edge ── TLS, public URL, routes to :8080
  │
  ▼
htd-server (Phoenix, sprite service "htd-front")
  ├── /            → the SPA dist (htd-web)
  ├── /health      → {"status":"ok"}
  └── /stdb/v1/*   → allowlisted SDK routes only
        │ reverse proxy, raw streaming
        ▼
SpacetimeDB standalone (loopback 127.0.0.1:3000, raw daemon)
  └── database "htd" ← the game module (htd-spacetime, wasm)
```

What runs where:

- The sprite edge terminates TLS and routes the sprite URL to port
  8080. The frontman never sees public plaintext, so it carries no
  `force_ssl` (`harness-td/002 R8`, superseding R7).
- `htd-server` runs as the sprite-env service `htd-front`. The service
  surface routes the URL, streams the logs to
  `/.sprite/logs/services/htd-front.log`, and restarts the process on
  request after a crash (`harness-td/002 R33`). Its stdout also lands
  in `/srv/htd/logs/`.
- SpacetimeDB standalone runs as a raw daemon (`nohup setsid`) on
  loopback `127.0.0.1:3000`, data at `/srv/htd/stddb`. It is invisible
  to `sprite sessions` and survives sprite pause and resume.
- The module publishes as database `htd` from a prebuilt wasm the host
  builds. The sprite builds nothing unless the release binary fails its
  exec probe (`harness-td/002 R34`, R20).

Attended time: the world runs while the sprite is awake and freezes on
pause. No offline progress, no catch-up (`harness-td/002 D2`). A request
wakes the sprite, the world resumes from disk, and the tick gap guard
handles the jump (see the wave model below).

### The frontman's door

The `/stdb` forward admits exactly the audited TypeScript SDK surface:
`POST /v1/identity/websocket-token` and
`GET /v1/database/<name>/subscribe`. Everything else under `/stdb`
answers 404 — publish, SQL, metrics, admin, unknown routes
(`harness-td/002 R10`).

The why: the door is public. Publish is arbitrary module upload to a
paid sprite, and SQL is arbitrary row read. The narrow door keeps the
control plane off the internet. The allowlist is data
(`:stdb_allowlist` in `htd-server/config/config.exs`), and the negative
tests in `htd-server/test/htd_server/route_allowlist_test.exs` freeze
it: a new entry needs a proxied-route test, and a refused route stays
404. An SDK update that adds routes makes this loud at the freeze.

Proxy mechanics:

- `HtdServerWeb.StdbProxy` is a runtime wrapper: it re-reads
  `SPACETIME_URL` per boot, so the backend is a deploy knob, not a
  compile-time bake (`harness-td/002 R4`).
- The endpoint has no `Plug.Parsers`. Parsers buffer request bodies
  and starve the proxy's raw streaming (`harness-td/002 R6`).
- The websocket frame budget is 32 MiB. BSATN frames batch past the
  16 MiB default (`harness-td/002 R5`).
- Idle teardown is ThousandIsland's client-leg `read_timeout`, raised
  to 900 000 ms. Quiet subscriptions sit silent between updates, and
  only inbound client data resets the timer (`harness-td/002 R9`).
  `READ_TIMEOUT_MS` tunes it (`htd-server/README.md`).
- Ops edge: an invalid `SPACETIME_URL` surfaces as a 500 on the first
  `/stdb` request, not at boot.

The prod release refuses to boot without `SECRET_KEY_BASE`. The setup
script generates it once, persists it in `/srv/htd/secrets.env` with
mode 600, and sources it on every start — alongside `/srv/htd/env`
(mode 644), which carries the plain boot env (`SPACETIME_URL`,
`SPA_DIST`, `PORT`, `PHX_HOST`).

### Publish and recovery

The first `spacetime publish` mints the database owner and saves its
token under `/srv/htd/home`. Every later publish reuses it. The setup
script records the published wasm hash in `/srv/htd/module-hash` and
skips publish while the hash is unchanged, so a recovery re-run never
republishes and never touches a recovered world. If the owner
directory is lost while the database still exists, publish fails 403
by design: restore the directory or delete the database. The script
never silently re-owns a world (`scripts/setup-sprite.sh`).

## The module

One wasm module owns the language, the world, and the economy
(`htd-spacetime/src/`). Publish issues one world keyed by the module's
database identity (`harness-td/002 R11`). Every world-scoped row
carries that identity key, so per-player worlds under a future master
stay additive, not a migration. Entity ids are core-assigned
(`world.next_id`), not `#[auto_inc]`, so the sim's id space round-trips
through the rows without colliding with a database sequence
(`harness-td/002 R15`).

The `init` reducer issues the world, starts the 20 Hz tick schedule,
and preloads the deliberately naive boot program (`SWEEPER` in
`htd-spacetime/src/programs.rs`) — the world boots beatable and visibly
leaking (`harness-td/002 D8`). All tables are public; clients subscribe
to all of them, and the tick reducer writes only what changed.

### The language model

The language starts from the 001 node graph (`harness-td/002 D1`): a
program is JSON with `nodes` and `edges`. Flow nodes execute, value
nodes are pure functions. Every value input accepts a typed literal or
a wire. Tick costs live in the registry as data
(`htd-spacetime/src/language/registry.rs`), so retuning is a table
edit.

The 002 extensions: `flow.move` moves the module (movement lives
inside programs), `flow.target` selects a target by mode (`nearest`,
`strongest`, `advanced`), and `flow.init` is the restart-safe latch
that runs exactly once per program start. The full catalogue ships in
`htd-web/src/rust_snapshot.json`.

Caps and discipline:

- 256 nodes max (`MAX_NODES`, `htd-spacetime/src/language/types.rs`);
  over the cap refuses with `E_TOO_LARGE`
  (`htd-spacetime/src/language/compile.rs`).
- 64 KiB payload max at `push_program`
  (`MAX_PROGRAM_BYTES`, `htd-spacetime/src/reducers.rs`), checked
  before parse.
- `compile.rs` is the validation authority. Refusals carry structured
  `E_*` codes in deterministic order. A refused push leaves the old
  program running.
- Clearing is an armed idiom: an empty or start-only program is valid,
  so the editor arms a two-push danger state before a clear commits
  (`harness-td/002 R26`, refined in the P5 fix round).

Hot swap works by node identity. `push_program` validates, stages the
program in the module row's `pending_json`, and the next tick swaps it
in. The interpreter frame carries by node id: same id and type keeps
the in-flight frame. A vanished or retyped node restarts the program
at `start` (`prototype/README.md`, the spec). Behavior changes
mid-wave within one tick.

### The sandbox boundary

Value nodes evaluate per capture, with memoization and a hard budget.
The budget exists because the first shape breached: a diamond value
graph paid double per node (the cycle guard re-walked each path), and
at depth ~30 the scheduled tick hung forever inside the serial
reducer's capture — before any writeback. The rescue push queued
forever, and a sprite restart rehydrated the hang. One valid program
killed the world permanently (P3 volley, boundary-hunter seat,
`harness-td/002`).

The fix, both belted:

- Memoized per-capture evaluation turns diamonds linear
  (`htd-spacetime/src/language/values.rs`). A 256-node worst case
  costs ~1.3k evals.
- `EVAL_STEP_CAP` (10 000) with `E_EVAL_BUDGET`: exhaustion clamps the
  capture's remaining values to 0, the tick proceeds, and the refusal
  is visible. The cap is unreachable for valid programs — belt and
  braces.

Regression tests cover the diamond in debug and release
(`htd-spacetime/src/language/tests.rs`).

### The wave model

Waves are the idle-incremental core (`harness-td/002 D8`): numbered
waves, each stronger, a lost wave restarts with no player progress
lost, higher waves pay more, and mid-wave editing is expected. The
persistent rising number is `highest_wave`.

Shape (`htd-spacetime/src/world.rs`):

- A wave runs 1200 ticks — 60 s at the 50 ms tick (`harness-td/002
  R12`). Spawn interval, enemy HP, and enemy speed scale per wave;
  `WAVE_SCALE` is 1.30. R12 recorded a 1.15 baseline; the P5 fix round
  steepened it to 1.30 because 1.15 never re-breaks a competent
  defense in-window (panel 1, M4).
- A lost wave keeps its number, refills integrity, clears the field,
  and keeps resources, modules, programs, and `highest_wave`
  (`harness-td/002 R12`). `world.restarts` counts them.
- Kill pay rises with the wave: base value × (1 + ⌊(wave−1)/2⌋), so
  camping early waves visibly underpays climbing (panel 1, M5).
- Placement costs 10·2^count; `flow.move` charges 1+⌊(wave−1)/3⌋
  floored at held resource (`harness-td/002 R16`).
- Projectiles are retuned for the circular arena: beam 4 damage at
  300 range, shell 4 damage with 55 splash — every approach passes
  within engagement range, so the scorecard demands real coverage math
  (`harness-td/002 R13`).
- A shielded archetype debuts at wave 8. The scorecard's shield
  situation is its holdable analogue (spawn 60, hp 2 ×8, speed
  ×0.5), not the literal ×1.30⁷ curve (`harness-td/002 R28`).

Pause handling: a wall gap over 5 s (`PAUSE_GAP_SECS`) is a sprite
pause. The resumed tick writes the fresh wave window post-step, so no
tick burns the reset, and `world.pause_skips` counts the skipped
ticks (`harness-td/002 R18`). The proof measured a 55.7 s gap as 47
skipped ticks — skip, not burst. `reset_world` restores boot state and
preserves `rng_state` and the id counters, so a reset world never
replays spawn angles or reuses ids (`harness-td/002 R19`).

### The scorecard contract

The scorecard pins six programs × four situations as cargo tests
(`htd-spacetime/src/scorecard.rs`): stream, rush, tanks, and the
shield analogue. The pins are bounds, not exact zeros — the lane-era
exact zeros are unsatisfiable on a circular arena, and the bounds
preserve the teaching contrast: guard and sentry hold everything,
hunter folds under rush, spinner leaks worst (`harness-td/002 R14`).
The shield situation breaks guard (shell-primary `mixed` holds it —
`harness-td/002 R27`). The language is only whole while these programs
behave as pinned. A retune that shifts a pin must re-pin it
deliberately.

## The client

`htd-web/` is a Vite + TypeScript SPA whose only runtime dependency is
the `spacetimedb` SDK at 2.16.3. The generated bindings in
`src/module_bindings/` carry the import patch described in the root
README.

### Renderer

The composition follows one idea: everything radiates from the tower —
spawn rim, module orbits, projectile vectors, kill bursts
(`harness-td/002 D4`). Flat geometry, a near-mono palette with one
accent, a glyph table that assigns meaning to shape, and one in-world
per-module intent affordance: a target line that mirrors the server's
target formula (`harness-td/002 R23` — rows carry no target id, the
client re-derives the selection). Palette, spacing, and motion live as
tokens in `htd-web/src/tokens.ts`. Zero handmade assets.

### Interpolation and the resume beat

Rows arrive at 20 Hz. The renderer draws at 60 fps. Interpolation
spans come from the world row's `tickNo` — the 2.16.3 SDK
`EventContext` carries no timestamp, so the server's tick counter is
the stamp (`harness-td/002 R29`). The 50 ms budget clamps, and a
paused world rests on `cur` and never drifts ahead of the rows
(`harness-td/002 R25`). On subscribe and resubscribe, the field fades
back in — the resume beat — so a wake never snaps mid-frame
(`htd-web/src/app.ts`).

### The editor

The editor is the 001 editor's approach, not its code assumed working
(`harness-td/002 D7`): own DOM + SVG, zero deps, the program JSON as
the graph model. Validation authority stays in the Rust reducer. The
client pre-checks in `htd-web/src/editor/validate.ts` mirror
`compile.rs`'s codes — including the value-cycle DFS and the wired-input
accounting — so the editor flags exactly what the server would, before
the round trip. Refusals render with their codes, and a refused push
holds the "refused" state until the next attempt. The local library
persists in localStorage and re-checks the `version` field on load
(`harness-td/002 R26`).

### The mirror snapshot

The client needs the module's public vocabulary: node catalogue, caps,
tuning constants, refusal codes. That mirror is generated, not
hand-copied: `HTD_UPDATE_SNAPSHOT=1 cargo test client_snapshot`
re-emits `htd-web/src/rust_snapshot.json` from the Rust tree, and a
source-scan test proves the snapshot's refusal codes cover every `E_*`
literal in the tree (`harness-td/002 R30`). It is a cargo test, not
`build.rs`, because the wasm target and a write outside `OUT_DIR` rule
build.rs out. The discipline: touch the module's public surface,
re-emit the snapshot, commit both together (`htd-spacetime/README.md`).

### The pipe

The client hardcodes `<origin>/stdb/` and never branches on
environment. Dev gets the same-origin shape through the vite proxy to
`:8080` (`htd-web/vite.config.ts`, `harness-td/002 R24`), so dev and
prod run one code path.

## The debts

Open debts, as ruled and recorded:

1. **Keepout camping.** Camping the module keepout ring is a degenerate
   dominant strategy. Enemies damaging modules is the next-pass design
   change (panel 1, Zach seat). The keepout policy lives solely in
   `htd-spacetime/src/geom.rs` (`harness-td/002 R17`).
2. **Owner keys / master tenancy.** The world keys on the module's
   database identity (`harness-td/002 R11`). A real master needs a
   sender-keyed schema plus issuance reducers beyond that identity.
   This pass ships the open door on purpose: any identity may push,
   and no sender enforcement exists (P3 volley, assumption-auditor
   seat).
3. **Program attribution.** Nothing records which identity pushed the
   program a module runs. A master-model seam, deferred with debt
   (panel 1, Zach seat).
4. **Recompile cache.** Programs recompile per tick on the hot path.
   A per-tick recompile cache is deferred as master-scale perf debt
   (P3 volley, premortem seat).
5. **rt.error persistence.** Interpreter runtime errors are not
   persisted — no error column exists, so clients cannot see them.
   The eval cap is unreachable for valid programs, so the invisible
   error class is narrow (P3 round-2 re-check).
6. **Refusal-order documentation.** Deterministic refusal ordering
   landed at P3. The vocabulary doc was booked for P8 and is now this
   document plus `htd-web/src/rust_snapshot.json` (P3 volley,
   premortem seat).
