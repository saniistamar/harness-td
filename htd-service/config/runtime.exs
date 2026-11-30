import Config

# config/runtime.exs is executed for all environments, including
# during releases. It is executed after compilation and before the
# system starts, so it is typically used to load production configuration
# and secrets from environment variables or elsewhere. Do not define
# any compile-time configuration in here, as it won't be applied.
# The block below contains prod specific runtime configuration.

# ## Using releases
#
# If you use `mix release`, you need to explicitly enable the server
# by passing the PHX_SERVER=true when you start it:
#
#     PHX_SERVER=true bin/htd_service start
#
# Alternatively, you can use `mix phx.gen.release` to generate a `bin/server`
# script that automatically sets the env var above.
if System.get_env("PHX_SERVER") do
  config :htd_service, HtdServiceWeb.Endpoint, server: true
end

config :htd_service, HtdServiceWeb.Endpoint,
  http: [port: String.to_integer(System.get_env("PORT", "4000"))]

# Runtime knobs, read per boot — never compile-time.
config :htd_service, :spacetime_url, System.get_env("SPACETIME_URL") || "http://127.0.0.1:3000"

config :htd_service,
       :spa_dist,
       System.get_env("SPA_DIST") || Path.expand("../htd-web/dist", File.cwd!())

# The pregame join code: the service's copy of the 600 secret. The
# endpoint serves it only while the sim says the world is pregame.
config :htd_service, :join_code, System.get_env("HTD_JOIN_CODE")
config :htd_service, :stdb_db_name, System.get_env("HTD_DB_NAME", "htd")

# Oracle runner (006 P5a/D4/D8): the token is the 600 secret; the gateway
# trio is plain 644 boot env (the gateway attaches the real key server-side).
# Guarded out of :test (F9): ambient exports on this host — a developer's
# HTD_SYSTEM_TOKEN, TYPESAFE_BASE_URL, HTD_ORACLE_BURST — must never hijack
# the suite; tests inject config through runner opts and stay on the
# neutral config.exs defaults (token nil, no gateway).
if config_env() != :test do
  config :htd_service, :oracle_stdb_url, System.get_env("SPACETIME_URL", "http://127.0.0.1:3000")
  config :htd_service, :oracle_token, System.get_env("HTD_SYSTEM_TOKEN")
  config :htd_service, :oracle_gateway_url, System.get_env("TYPESAFE_BASE_URL")
  config :htd_service, :oracle_model, System.get_env("TYPESAFE_MODEL", "jev-latest")

  config :htd_service,
         :oracle_rate_limit,
         String.to_integer(System.get_env("TYPESAFE_RATE_LIMIT", "60"))

  # D8's spirit — the burst is a knob too.
  config :htd_service,
         :oracle_burst,
         String.to_integer(System.get_env("HTD_ORACLE_BURST", "10"))
end

if config_env() == :prod do
  # The secret key base is used to sign/encrypt cookies and other secrets.
  # A default value is used in config/dev.exs and config/test.exs but you
  # want to use a different value for prod and you most likely don't want
  # to check this value into version control, so we use an environment
  # variable instead.
  secret_key_base =
    System.get_env("SECRET_KEY_BASE") ||
      raise """
      environment variable SECRET_KEY_BASE is missing.
      You can generate one by calling: mix phx.gen.secret
      """

  host = System.get_env("PHX_HOST") || "example.com"

  config :htd_service, :dns_cluster_query, System.get_env("DNS_CLUSTER_QUERY")

  config :htd_service, HtdServiceWeb.Endpoint,
    url: [host: host, port: 443, scheme: "https"],
    http: [
      # Bind on all IPv4 interfaces; the sprite serves this app on :8080.
      ip: {0, 0, 0, 0},
      port: String.to_integer(System.get_env("PORT", "8080")),
      # 15 min transport idle timeout (READ_TIMEOUT_MS): a live
      # SpacetimeDB subscription can sit silent between updates, and
      # ThousandIsland's default (60s) tears idle game sockets down
      # mid-session. ReverseIt's websocket_idle_timeout is a different
      # timer (close handshake) and stays default.
      thousand_island_options: [
        read_timeout: String.to_integer(System.get_env("READ_TIMEOUT_MS", "900000"))
      ]
    ],
    server: true,
    secret_key_base: secret_key_base
end
