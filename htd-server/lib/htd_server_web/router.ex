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

  # SPA fallback, declared last so /health and /stdb never fall through to it.
  # Plug.Static (in the endpoint) serves real files from SPA_DIST; every
  # non-file GET lands here and gets the dist's index.html, or 404 JSON when
  # no dist is deployed (boot-safety: a missing dist never 500s).
  scope "/", HtdServerWeb do
    get "/robots.txt", PageController, :robots
    get "/*path", PageController, :index
  end
end
