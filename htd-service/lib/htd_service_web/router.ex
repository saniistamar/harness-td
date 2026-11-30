defmodule HtdServiceWeb.Router do
  use HtdServiceWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
  end

  pipeline :stdb do
    plug HtdServiceWeb.StdbAllowlist
  end

  scope "/", HtdServiceWeb do
    pipe_through :api
    get "/health", HealthController, :show
    get "/join-code", JoinCodeController, :show
  end

  # SpacetimeDB under the /stdb prefix: /stdb/v1/* is forwarded to
  # <SPACETIME_URL>/v1/*, websocket upgrades included — but only for the
  # audited SDK surface. HtdServiceWeb.StdbAllowlist 404s everything else
  # (publish, SQL, metrics, ...) before the proxy sees it.
  scope "/", HtdServiceWeb do
    pipe_through :stdb
    forward "/stdb", StdbProxy
  end

  # SPA fallback, declared last so /health and /stdb never fall through to it.
  # Plug.Static (in the endpoint) serves real files from SPA_DIST; every
  # non-file GET lands here and gets the dist's index.html, or 404 JSON when
  # no dist is deployed (boot-safety: a missing dist never 500s).
  scope "/", HtdServiceWeb do
    get "/robots.txt", PageController, :robots
    get "/*path", PageController, :index
  end
end
