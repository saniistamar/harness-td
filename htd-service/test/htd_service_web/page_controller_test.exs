defmodule HtdServiceWeb.PageControllerTest do
  # SPA index fallback. Serial: the tests swap the :spa_dist app env that
  # Plug.Static and the catch-all read per request.
  use HtdServiceWeb.ConnCase, async: false

  @index "<!doctype html><html><body>htd index</body></html>"

  setup do
    dist =
      Path.join(System.tmp_dir!(), "htd-service-spa-dist-#{System.unique_integer([:positive])}")

    File.mkdir_p!(Path.join(dist, "assets"))
    File.write!(Path.join(dist, "index.html"), @index)
    File.write!(Path.join([dist, "assets", "app.js"]), "console.log('htd');\n")

    original = Application.fetch_env!(:htd_service, :spa_dist)

    on_exit(fn ->
      Application.put_env(:htd_service, :spa_dist, original)
      File.rm_rf!(dist)
    end)

    %{dist: dist}
  end

  defp with_dist(dist), do: Application.put_env(:htd_service, :spa_dist, dist)

  test "GET / serves the dist index", %{conn: conn, dist: dist} do
    with_dist(dist)

    conn = get(conn, "/")

    assert response(conn, 200) == @index
    assert get_resp_header(conn, "content-type") == ["text/html; charset=utf-8"]
  end

  test "GET on a client-side route falls back to the dist index", %{conn: conn, dist: dist} do
    with_dist(dist)

    assert conn |> get("/game/abc") |> response(200) == @index
  end

  test "dist files are served by Plug.Static before the fallback", %{conn: conn, dist: dist} do
    with_dist(dist)

    assert conn |> get("/assets/app.js") |> response(200) =~ "console.log"
  end

  test "GET /robots.txt disallows crawling", %{conn: conn} do
    conn = get(conn, "/robots.txt")

    assert response(conn, 200) == "User-agent: *\nDisallow: /\n"
  end

  test "missing dist answers 404 JSON, never a 500", %{conn: conn} do
    with_dist("/tmp/htd-service-no-such-dist-#{System.unique_integer([:positive])}")

    assert conn |> get("/") |> response(404) == ~s({"error":"not found"})
  end
end
