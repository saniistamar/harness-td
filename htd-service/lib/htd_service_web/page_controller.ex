defmodule HtdServiceWeb.PageController do
  @moduledoc """
  SPA fallback for every non-file GET: sends the dist's `index.html`.

  Reads the file per request, so a missing or empty `SPA_DIST` answers 404
  JSON instead of crashing the endpoint (boot-safety invariant).
  """

  use HtdServiceWeb, :controller

  @robots "User-agent: *\nDisallow: /\n"

  @doc """
  A game appliance has no pages a crawler wants; say so, and keep the
  catch-all from answering robots.txt with the SPA index.
  """
  def robots(conn, _params) do
    conn
    |> put_resp_content_type("text/plain")
    |> send_resp(200, @robots)
  end

  def index(conn, _params) do
    index_path = Path.join(HtdServiceWeb.Endpoint.spa_dist(), "index.html")

    case File.read(index_path) do
      {:ok, body} ->
        conn
        |> put_resp_content_type("text/html")
        |> send_resp(200, body)

      {:error, _reason} ->
        conn
        |> put_resp_content_type("application/json")
        |> send_resp(404, ~s({"error":"not found"}))
    end
  end
end
