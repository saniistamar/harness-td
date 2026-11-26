# This file is responsible for configuring your application
# and its dependencies with the aid of the Config module.
#
# This configuration file is loaded before any dependency and
# is restricted to this project.

# General application configuration
import Config

config :htd_server,
  generators: [timestamp_type: :utc_datetime]

# SpacetimeDB surface the frontman proxies under /stdb. Audited from the pinned
# TypeScript SDK (sdks/typescript/src/sdk/ws.ts:103-115): only the
# websocket-token exchange and the subscribe upgrade. The oracle runner does
# NOT cross this door — it talks loopback /call directly (006 P5), so the
# allowlist stays exactly these two entries. Anything else under /stdb
# answers 404 JSON (HtdServerWeb.StdbAllowlist).
config :htd_server, :stdb_allowlist, [
  {"POST", ["v1", "identity", "websocket-token"]},
  {"GET", ["v1", "database", :*, "subscribe"]}
]

# Oracle runner defaults (006 P5a/D4). The loopback stdb_url is the runner's
# own path — it never crosses the /stdb frontman (the allowlist above stays
# ws-token + subscribe). token/gateway_url/model/rate_limit are env-driven
# in config/runtime.exs; burst/poll/give-up clocks are the D4 constants.
config :htd_server, :oracle_stdb_url, "http://127.0.0.1:3000"
config :htd_server, :oracle_db, "htd"
config :htd_server, :oracle_token, nil
config :htd_server, :oracle_gateway_url, nil
config :htd_server, :oracle_model, "jev-latest"
config :htd_server, :oracle_rate_limit, 60
config :htd_server, :oracle_burst, 10
config :htd_server, :oracle_poll_ms, 1000
config :htd_server, :oracle_give_up_ms, 15_000
config :htd_server, :oracle_client, HtdServer.Oracle.Client

# Configure the endpoint
config :htd_server, HtdServerWeb.Endpoint,
  url: [host: "localhost"],
  adapter: Bandit.PhoenixAdapter,
  render_errors: [
    formats: [json: HtdServerWeb.ErrorJSON],
    layout: false
  ],
  pubsub_server: HtdServer.PubSub,
  live_view: [signing_salt: "Lh/uslm5"]

# Configure Elixir's Logger
config :logger, :default_formatter,
  format: "$time $metadata[$level] $message\n",
  metadata: [:request_id]

# Use Jason for JSON parsing in Phoenix
config :phoenix, :json_library, Jason

# Import environment specific config. This must remain at the bottom
# of this file so it overrides the configuration defined above.
import_config "#{config_env()}.exs"
