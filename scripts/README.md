# harness-td scripts

Headless clients for the htd module. `push-program.mjs` drives the
public SpacetimeDB API: connect, assert the boot preload, hot-swap a
valid program, assert structured refusals.

Pairing: the module publishes under the database name `htd`; the SPA
bakes its matching name in at build time via `VITE_DB_NAME` (default
`htd`), and this directory's `spacetime.json` / `push-program.mjs
--db` default to the same `htd`. All three must name the same
database or the client shows an offline chip.
