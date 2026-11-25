# htd-server

The harness-td frontman. One process serves three things:

1. the SPA from a static dist,
2. the SpacetimeDB API under `/stdb`, restricted to the audited SDK routes,
3. `GET /health` for probes.

The sprite edge terminates TLS and serves this app on `:8080`. There is no
`force_ssl` here. TLS policy belongs to the edge.

## Environment

Read at boot, before the web server starts. The app boots without `SPA_DIST`
and without a backend; page requests then answer `404 {"error":"not found"}`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `SPACETIME_URL` | `http://127.0.0.1:3000` | Backend for the `/stdb` reverse proxy. |
| `SPA_DIST` | `../htd-web/dist` | Static dist. `Plug.Static` serves its files. The catch-all sends its `index.html`. |
| `PORT` | `4000` (dev), `8080` (prod) | HTTP listen port. |
| `SECRET_KEY_BASE` | none | Required in prod. Generate with `mix phx.gen.secret`. |
| `READ_TIMEOUT_MS` | `900000` | Client-socket idle ceiling (ms): a client sending nothing for this long is closed; the SDK reconnects and resubscribes. |
| `PHX_HOST` | `example.com` | Host name for generated URLs. |

Set `PHX_SERVER=true` to start the web server inside a release.

## Commands

Run from this directory. The project pins the toolchain in
`projects/harness-td/mise.toml`.

| Command | Effect |
| --- | --- |
| `mix setup` | Fetch dependencies. |
| `mix phx.server` | Dev server on `:4000`. |
| `mix test` | Test suite. Exits 0 only when all green. |
| `MIX_ENV=prod mix release` | Builds the release tarball `htd_server-<version>.tar`. The appliance setup script installs it. |

## Routes

- `GET /health` — JSON `{"status":"ok"}`.
- `/stdb/v1/...` — reverse proxy to `$SPACETIME_URL/v1/...`. WebSocket
  upgrades keep their subprotocol negotiation. An allowlist restricts the
  surface to the audited SDK requests:

  | Method | Path |
  | --- | --- |
  | `POST` | `/v1/identity/websocket-token` |
  | `GET` | `/v1/database/<name>/subscribe` |

  Everything else under `/stdb` answers `404 {"error":"not found"}`. This
  includes publish, `/v1/database/*/sql`, `/v1/metrics`, and unknown routes.
- `GET /` and every other non-file GET — the SPA dist's `index.html`, or
  `404 {"error":"not found"}` without a dist.

The allowlist is the `:stdb_allowlist` app env in `config/config.exs`. Each
entry is a `{method, segments}` pair. `:*` matches one segment. Add an audited
route there. No code change is needed. `HtdServerWeb.StdbAllowlist` enforces
it, and the tests in `test/htd_server/route_allowlist_test.exs` are the freeze
lock: a new entry needs a proxied-route test, and a refused route must stay
404.

## Idle sockets

SpacetimeDB subscriptions sit silent between updates. The transport read
timeout (`thousand_island_options: [read_timeout: ...]`) is `900_000` ms
(15 minutes) in prod and test config, so an idle game socket stays open.
ReverseIt's `websocket_idle_timeout` is a different timer — the close-handshake
window — and stays default.
