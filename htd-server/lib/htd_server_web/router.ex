defmodule HtdServerWeb.Router do
  use HtdServerWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
  end

  pipeline :stdb do
    plug HtdServerWeb.StdbAllowlist
  end

  scope "/", HtdServerWeb do
    pipe_through :api
    get "/health", HealthController, :show
  end

  # SpacetimeDB under the /stdb prefix: /stdb/v1/* is forwarded to
  # <SPACETIME_URL>/v1/*, websocket upgrades included — but only for the
  # audited SDK surface. HtdServerWeb.StdbAllowlist 404s everything else
  # (publish, SQL, metrics, ...) before the proxy sees it.
  scope "/", HtdServerWeb do
    pipe_through :stdb
    forward "/stdb", StdbProxy
  end
end
