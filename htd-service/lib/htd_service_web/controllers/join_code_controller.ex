defmodule HtdServiceWeb.JoinCodeController do
  @moduledoc """
  The pregame join code: the service's copy, served only while the sim
  says the world waits for players. After `start` the endpoint answers
  404, so a reload never exposes the credential to the shared screen.
  """

  use HtdServiceWeb, :controller

  def show(conn, _params) do
    code = Application.get_env(:htd_service, :join_code)

    if is_binary(code) and code != "" and HtdService.WorldPhase.fetch() == :pregame do
      conn
      |> put_resp_header("cache-control", "no-store")
      |> json(%{code: code})
    else
      conn
      |> put_resp_header("cache-control", "no-store")
      |> put_resp_content_type("application/json")
      |> send_resp(404, ~s({"error":"not found"}))
    end
  end
end
