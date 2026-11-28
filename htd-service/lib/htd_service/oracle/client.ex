defmodule HtdService.Oracle.Client do
  @moduledoc """
  The oracle runner's HTTP POST behaviour, with a Finch-backed JSON default.

  One callback: a plain JSON POST per D4 — no websocket client, no SDK
  dependency. The default implementation posts with
  `Content-Type: application/json` through the shared `HtdService.Oracle.Finch`
  pool; tests prove the real HTTP path against local Bandit stubs and may
  also inject a behaviour double via the `:oracle_client` config key.
  """

  @typedoc "`{:ok, status, headers, body}` or `{:error, reason}`"
  @type result :: {:ok, pos_integer(), [{binary(), binary()}], binary()} | {:error, term()}

  @callback post_json(url :: binary(), body :: binary(), opts :: keyword()) :: result()

  @pool HtdService.Oracle.Finch
  @default_timeout_ms 10_000

  @spec post_json(binary(), binary(), keyword()) :: result()
  def post_json(url, body, opts \\ []) when is_binary(url) and is_binary(body) do
    pool = Keyword.get(opts, :pool, @pool)
    timeout_ms = Keyword.get(opts, :timeout_ms, @default_timeout_ms)
    headers = Keyword.get(opts, :headers, [{"content-type", "application/json"}])

    request = Finch.build(:post, url, headers, body)

    case Finch.request(request, pool, receive_timeout: timeout_ms) do
      {:ok, %Finch.Response{status: status, headers: headers, body: body}} ->
        {:ok, status, headers, body}

      {:error, reason} ->
        {:error, reason}
    end
  end
end
