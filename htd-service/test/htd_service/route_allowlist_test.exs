defmodule HtdService.RouteAllowlistTest do
  # The freeze lock: only the audited SDK surface crosses the /stdb door
  # (audited from the pinned TypeScript SDK, sdk/ws.ts:103-115).
  #
  # Serial: each test re-points the proxy backend at its own fake upstream, so
  # a regressed guard shows up as the upstream's plain 404 instead of the
  # guard's JSON 404 — the exact-body assertions below fail.
  use HtdServiceWeb.ConnCase, async: false

  alias HtdService.FakeStdbUpstream

  @guard_404 ~s({"error":"not found"})

  setup do
    # Reserve an ephemeral port, then hand it to Bandit (tiny TOCTOU risk,
    # fine for a test upstream).
    {:ok, socket} = :gen_tcp.listen(0, [:binary, ip: {127, 0, 0, 1}, active: false])
    {:ok, port} = :inet.port(socket)
    :gen_tcp.close(socket)

    {:ok, _upstream} = Bandit.start_link(plug: FakeStdbUpstream, port: port)

    Application.put_env(:htd_service, :spacetime_url, "http://127.0.0.1:#{port}")
    HtdServiceWeb.StdbProxy.reset()

    on_exit(fn ->
      HtdServiceWeb.StdbProxy.reset()
      Application.put_env(:htd_service, :spacetime_url, "http://127.0.0.1:3000")
    end)

    :ok
  end

  test "POST /stdb/v1/database/<name>/publish is refused", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/stdb/v1/database/game/publish", Jason.encode!(%{"reducer" => "ban"}))

    assert response(conn, 404) == @guard_404
  end

  test "POST /stdb/v1/database/<name>/sql is refused", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/stdb/v1/database/game/sql", Jason.encode!(%{"sql" => "SELECT 1"}))

    assert response(conn, 404) == @guard_404
  end

  test "GET /stdb/v1/metrics is refused", %{conn: conn} do
    assert conn |> get("/stdb/v1/metrics") |> response(404) == @guard_404
  end

  test "wrong method on an audited path is refused", %{conn: conn} do
    assert conn |> get("/stdb/v1/identity/websocket-token") |> response(404) == @guard_404
  end

  test "unknown route under an audited prefix is refused", %{conn: conn} do
    assert conn |> get("/stdb/v1/database/game/schema") |> response(404) == @guard_404
  end

  test "POST /stdb/v1/identity (identity minting) is refused", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/stdb/v1/identity", Jason.encode!(%{}))

    assert response(conn, 404) == @guard_404
  end

  test "POST /stdb/v1/identity/websocket-token is proxied", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/stdb/v1/identity/websocket-token", Jason.encode!(%{"token" => "abc"}))

    assert json_response(conn, 200)["identity"] == "fake-identity"
  end
end
