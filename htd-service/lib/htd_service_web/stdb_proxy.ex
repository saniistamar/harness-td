defmodule HtdServiceWeb.StdbProxy do
  @moduledoc """
  Reverse proxy for the SpacetimeDB API under the `/stdb` prefix.

  Forwards everything to the backend named by the `:spacetime_url` app env
  (set at runtime from `SPACETIME_URL`, default `http://127.0.0.1:3000`)
  with the prefix stripped: `/stdb/v1/x` → `<backend>/v1/x`. WebSocket
  upgrades pass through with their subprotocol negotiation intact
  (`ReverseIt` round-trips `Sec-WebSocket-Protocol` verbatim).

  The proxy is `ReverseIt` over a Finch pool named after this module,
  started by `HtdService.Application`.
  """

  @behaviour Plug

  @cache_key {__MODULE__, :config}

  @impl true
  def init(opts), do: opts

  @impl true
  def call(conn, _opts) do
    ReverseIt.call(conn, config())
  end

  @doc """
  The parsed proxy config. Parsed once per boot from app env and cached in
  `:persistent_term`; `reset/0` forces a re-parse (tests, ops).
  """
  def config do
    case :persistent_term.get(@cache_key, :missing) do
      %ReverseIt.Config{} = config ->
        config

      _missing ->
        config = parse_config()
        :persistent_term.put(@cache_key, config)
        config
    end
  end

  @doc "Drops the cached proxy config; the next request re-reads app env."
  def reset, do: :persistent_term.erase(@cache_key)

  defp parse_config do
    ReverseIt.init(
      name: __MODULE__,
      backend: Application.fetch_env!(:htd_service, :spacetime_url),
      strip_path: "/stdb",
      # SpacetimeDB BSATN frames batch well past ReverseIt's 16 MiB default;
      # the transport budget is >= 32 MiB (research-stdb-client.md, F15).
      max_websocket_frame_size: 32 * 1024 * 1024
    )
  end
end
