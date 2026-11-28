import Config

# No `force_ssl`: the sprite edge terminates TLS. Redirecting there from an
# unprobed edge is a redirect-loop class; TLS policy belongs to the edge.

# Do not print debug messages in production
config :logger, level: :info

# Runtime production configuration, including reading
# of environment variables, is done on config/runtime.exs.
