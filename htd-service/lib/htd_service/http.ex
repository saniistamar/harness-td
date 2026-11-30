defmodule HtdService.Http do
  @moduledoc """
  A plain JSON POST over the shared Finch pool.

  The loopback SpacetimeDB calls use this one seam: no websocket client, no
  SDK dependency. The pool is supervised beside the endpoint, so a pool
  crash restarts here rather than inside a caller.
  """

  @typedoc "`{:ok, status, headers, body}` or `{:error, reason}`"
  @type result :: {:ok, pos_integer(), [{binary(), binary()}], binary()} | {:error, term()}

  @pool HtdService.Http.Finch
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
