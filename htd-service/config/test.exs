import Config

# We don't run a server during test. If one is required,
# you can enable the server option below.
config :htd_service, HtdServiceWeb.Endpoint,
  http: [
    ip: {127, 0, 0, 1},
    port: 4002,
    # 15 min transport idle timeout, matching prod: a live SpacetimeDB
    # subscription sits silent between updates.
    thousand_island_options: [read_timeout: 900_000]
  ],
  secret_key_base: "3ZqdJf2fq/59yRymx35PbGJJ1rwhcXMV1fUmTxv3/MfJy+UNxXPVZoNr6lkheW5B",
  server: true

# Print only warnings and errors during test
config :logger, level: :warning

# Initialize plugs at runtime for faster test compilation
config :phoenix, :plug_init_mode, :runtime

# Sort query params output of verified routes for robust url comparisons
config :phoenix,
  sort_verified_routes_query_params: true
