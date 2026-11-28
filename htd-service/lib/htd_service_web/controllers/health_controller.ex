defmodule HtdServiceWeb.HealthController do
  @moduledoc false

  use HtdServiceWeb, :controller

  def show(conn, _params) do
    json(conn, %{status: "ok"})
  end
end
