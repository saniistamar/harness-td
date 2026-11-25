defmodule HtdServerWeb.HealthController do
  @moduledoc false

  use HtdServerWeb, :controller

  def show(conn, _params) do
    json(conn, %{status: "ok"})
  end
end
