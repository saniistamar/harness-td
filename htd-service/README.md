# htd-service

The harness-td frontman. One process serves three things:

1. the SPA from a static dist,
2. the SpacetimeDB API under `/stdb`, restricted to the audited SDK routes,
3. `GET /health` for probes.

The sprite edge terminates TLS and serves this app on `:8080`. There is no
`force_ssl` here. TLS policy belongs to the edge.

The release carries no in-sprite supervisor: crash recovery is the setup
script re-run (`scripts/setup-sprite.sh`), whose `sprite-env` service
record and beam-liveness guard restart the process and never touch a
recovered world.

## Environment

Read at boot, before the web server starts. The app reads plain environment
variables — on the appliance sprite they live in two files the setup script
writes and the service start sources together: `/srv/htd/secrets.env`
(chmod 600 — `SECRET_KEY_BASE`, `HTD_SEED`, `HTD_SYSTEM_TOKEN` and
`HTD_JOIN_CODE`) and `/srv/htd/env` (chmod 644, the rest
— a config edit never needs the secret's file permissions). The app boots
without `SPA_DIST` and without a backend; page requests then answer
`404 {"error":"not found"}`.

| Variable          | Default                     | Meaning                                                                                                                 |
| ----------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `SPACETIME_URL`   | `http://127.0.0.1:3000`     | Backend for the `/stdb` reverse proxy. `/srv/htd/env`.                                                                  |
| `SPA_DIST`        | `../htd-web/dist`           | Static dist. `Plug.Static` serves its files. The catch-all sends its `index.html`. `/srv/htd/env`.                      |
| `PORT`            | `4000` (dev), `8080` (prod) | HTTP listen port. `/srv/htd/env`.                                                                                       |
| `SECRET_KEY_BASE` | none                        | Required in prod. Generate with `mix phx.gen.secret`. `/srv/htd/secrets.env`.                                           |
| `READ_TIMEOUT_MS` | `900000`                    | Client-socket idle ceiling (ms): a client sending nothing for this long is closed; the SDK reconnects and resubscribes. |
| `PHX_HOST`        | `example.com`               | Host name for generated URLs. `/srv/htd/env`.                                                                           |

Set `PHX_SERVER=true` to start the web server inside a release.

## Commands

Run from this directory. The project pins the toolchain in `../mise.toml`.

| Command                    | Effect                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| `mix setup`                | Fetch dependencies.                                                                             |
| `mix phx.server`           | Dev server on `:4000`.                                                                          |
| `mix test`                 | Test suite. Exits 0 only when all green.                                                        |
| `MIX_ENV=prod mix release` | Builds the release tarball `htd_service-<version>.tar`. The appliance setup script installs it. |

## Routes

- `GET /health` — JSON `{"status":"ok"}`.
- `/stdb/v1/...` — reverse proxy to `$SPACETIME_URL/v1/...`. WebSocket
  upgrades keep their subprotocol negotiation. An allowlist restricts the
  surface to the audited SDK requests:

  | Method | Path                            |
  | ------ | ------------------------------- |
  | `POST` | `/v1/identity/websocket-token`  |
  | `GET`  | `/v1/database/<name>/subscribe` |

  Everything else under `/stdb` answers `404 {"error":"not found"}`. This
  includes publish, `/v1/database/*/sql`, `/v1/metrics`, and unknown routes.
- `GET /` and every other non-file GET — the SPA dist's `index.html`, or
  `404 {"error":"not found"}` without a dist.

The allowlist is the `:stdb_allowlist` app env in `config/config.exs`. Each
entry is a `{method, segments}` pair. `:*` matches one segment. Add an audited
route there. No code change is needed. `HtdServiceWeb.StdbAllowlist` enforces
it, and the tests in `test/htd_service/route_allowlist_test.exs` are the freeze
lock: a new entry needs a proxied-route test, and a refused route must stay
404.

## Idle sockets

SpacetimeDB subscriptions sit silent between updates. The transport read
timeout (`thousand_island_options: [read_timeout: ...]`) is `900_000` ms
(15 minutes) in prod and test config, so an idle game socket stays open.
ReverseIt's `websocket_idle_timeout` is a different timer — the close-handshake
window — and stays default.
