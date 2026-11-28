# This file is responsible for configuring your application
# and its dependencies with the aid of the Config module.
#
# This configuration file is loaded before any dependency and
# is restricted to this project.

# General application configuration
import Config

config :htd_service,
  generators: [timestamp_type: :utc_datetime]

# SpacetimeDB surface the frontman proxies under /stdb. Audited from the pinned
# TypeScript SDK (sdks/typescript/src/sdk/ws.ts:103-115): only the
# websocket-token exchange and the subscribe upgrade. The oracle runner does
# NOT cross this door — it talks loopback /call directly (006 P5), so the
# allowlist stays exactly these two entries. Anything else under /stdb
# answers 404 JSON (HtdServiceWeb.StdbAllowlist).
config :htd_service, :stdb_allowlist, [
  {"POST", ["v1", "identity", "websocket-token"]},
  {"GET", ["v1", "database", :*, "subscribe"]}
]

# Oracle runner defaults (006 P5a/D4). The loopback stdb_url is the runner's
# own path — it never crosses the /stdb frontman (the allowlist above stays
# ws-token + subscribe). token/gateway_url/model/rate_limit are env-driven
# in config/runtime.exs; burst/poll/give-up clocks are the D4 constants.
config :htd_service, :oracle_stdb_url, "http://127.0.0.1:3000"
config :htd_service, :oracle_db, "htd"
config :htd_service, :oracle_token, nil
config :htd_service, :oracle_gateway_url, nil
config :htd_service, :oracle_model, "jev-latest"
config :htd_service, :oracle_rate_limit, 60
config :htd_service, :oracle_burst, 10
config :htd_service, :oracle_poll_ms, 1000
config :htd_service, :oracle_give_up_ms, 15_000
config :htd_service, :oracle_client, HtdService.Oracle.Client

# Configure the endpoint
config :htd_service, HtdServiceWeb.Endpoint,
  url: [host: "localhost"],
  adapter: Bandit.PhoenixAdapter,
  render_errors: [
    formats: [json: HtdServiceWeb.ErrorJSON],
    layout: false
  ],
  pubsub_server: HtdService.PubSub,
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
