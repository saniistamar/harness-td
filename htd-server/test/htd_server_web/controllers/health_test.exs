defmodule HtdServerWeb.HealthTest do
  use HtdServerWeb.ConnCase, async: true

  test "GET /health reports ok", %{conn: conn} do
    conn = get(conn, "/health")
    assert json_response(conn, 200) == %{"status" => "ok"}
  end
end
