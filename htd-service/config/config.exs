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
# websocket-token exchange and the subscribe upgrade. The ledger calls the
# sim over loopback and never crosses this door, so the allowlist stays
# exactly these two entries. Anything else under /stdb answers 404 JSON
# (HtdServiceWeb.StdbAllowlist).
config :htd_service, :stdb_allowlist, [
  {"POST", ["v1", "identity", "websocket-token"]},
  {"GET", ["v1", "database", :*, "subscribe"]}
]

# The loopback capability behind the join-code gate: the system token and the
# sim's local URL. The endpoint serves the code only while the world is
# pregame; this call is the read.
config :htd_service, :stdb_url, "http://127.0.0.1:3000"
config :htd_service, :stdb_db_name, "htd"
config :htd_service, :system_token, nil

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
