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
# websocket-token exchange and the subscribe upgrade. P5 extends this
# declaratively: add {"METHOD", segments} entries; `:*` matches exactly one
# segment. Anything else under /stdb answers 404 JSON (HtdServerWeb.StdbAllowlist).
config :htd_server, :stdb_allowlist, [
  {"POST", ["v1", "identity", "websocket-token"]},
  {"GET", ["v1", "database", :*, "subscribe"]}
]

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
