defmodule HtdServiceWeb.Endpoint do
  use Phoenix.Endpoint, otp_app: :htd_service

  plug Plug.RequestId
  plug Plug.Telemetry, event_prefix: [:phoenix, :endpoint]

  # No Plug.Parsers: every proxied body must stay raw and streaming for
  # ReverseIt; nothing on this frontman parses request bodies.

  plug Plug.Head

  # SPA dist built by htd-web. The MFA is evaluated per request, and Plug.Static
  # only touches the filesystem per request and falls through on a miss — so a
  # missing dir never crashes boot. Router's catch-all then serves index.html.
  plug Plug.Static,
    at: "/",
    from: {__MODULE__, :spa_dist, []},
    gzip: false

  plug HtdServiceWeb.Router

  @doc """
  Serve-at directory for the SPA, as the `Plug.Static` `:from` MFA.
  `SPA_DIST` overrides the default `../htd-web/dist` relative to the working
  directory (project dir in dev, release root in production).
  """
  def spa_dist do
    Application.fetch_env!(:htd_service, :spa_dist)
  end
end
