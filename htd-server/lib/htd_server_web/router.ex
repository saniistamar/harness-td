defmodule HtdServerWeb.Router do
  use HtdServerWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
  end

  scope "/", HtdServerWeb do
    pipe_through :api
    get "/health", HealthController, :show
  end

  # SpacetimeDB catch-all under the /stdb prefix: /stdb/v1/* is forwarded to
  # <SPACETIME_URL>/v1/*, websocket upgrades included. Deliberately not a
  # route allowlist; the SDK's exact request surface freezes in P5.
  forward "/stdb", HtdServerWeb.StdbProxy

  @doc """
  Serve-at directory for the SPA, as the `Plug.Static` `:from` MFA.
  `SPA_DIST` overrides the default `../htd-web/dist` relative to the working
  directory (project dir in dev, release root in production).
  """
  def spa_dist do
    Application.fetch_env!(:htd_server, :spa_dist)
  end
end
