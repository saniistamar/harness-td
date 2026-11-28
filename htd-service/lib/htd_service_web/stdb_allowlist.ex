defmodule HtdServiceWeb.StdbAllowlist do
  @moduledoc """
  Route allowlist in front of the `/stdb` reverse proxy.

  A request is proxied only when its `/v1/...` subpath matches an entry of the
  `:stdb_allowlist` app env — a `{method, segments}` pair where segments may
  contain `:*` (matches exactly one segment). Everything else answers 404 JSON
  `{"error":"not found"}`: publish, SQL, `/v1/metrics` and any undiscovered
  SpacetimeDB route never cross the public door. The list lives in
  `config/config.exs` so it extends declaratively; the pinned entries mirror
  the audited SDK surface (`sdks/typescript/src/sdk/ws.ts:103-115`).

  Mounted as a pipeline on the `forward "/stdb"` route, so it runs before the
  proxy plug while `conn.path_info` still carries the full path
  (`["stdb" | subpath]`).
  """

  @behaviour Plug

  import Plug.Conn

  @impl true
  def init(opts), do: opts

  @impl true
  def call(conn, _opts) do
    if allowed?(conn.method, subpath(conn.path_info)) do
      conn
    else
      conn
      |> put_resp_content_type("application/json")
      |> send_resp(404, ~s({"error":"not found"}))
      |> halt()
    end
  end

  # During the pipeline phase the full path is still in `path_info`; the
  # forwarded plug sees it stripped. Accept both shapes.
  defp subpath(["stdb" | rest]), do: rest
  defp subpath(path), do: path

  defp allowed?(method, segments) do
    Enum.any?(allowlist(), fn {allowed_method, pattern} ->
      method == allowed_method and match_segments?(pattern, segments)
    end)
  end

  defp allowlist, do: Application.get_env(:htd_service, :stdb_allowlist, [])

  defp match_segments?([], []), do: true
  defp match_segments?([:* | pattern], [_ | path]), do: match_segments?(pattern, path)
  defp match_segments?([seg | pattern], [seg | path]), do: match_segments?(pattern, path)
  defp match_segments?(_, _), do: false
end
