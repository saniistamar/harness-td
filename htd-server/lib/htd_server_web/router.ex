defmodule HtdServerWeb.Router do
  use HtdServerWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
  end

  scope "/api", HtdServerWeb do
    pipe_through :api
  end
end
