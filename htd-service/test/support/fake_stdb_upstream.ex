defmodule HtdService.FakeStdbUpstream do
  @moduledoc """
  Minimal SpacetimeDB stand-in for proxy tests: one subscribe route that
  *requires* the `v3.bsatn.spacetimedb` subprotocol and echoes frames, plus a
  canned identity-token route that echoes the request body back.
  """

  use Plug.Router

  @subprotocol "v3.bsatn.spacetimedb"

  plug Plug.Parsers, parsers: [:json], pass: ["*/*"], json_decoder: Jason
  plug :match
  plug :dispatch

  get "/v1/database/:name/subscribe" do
    offered =
      conn
      |> get_req_header("sec-websocket-protocol")
      |> Enum.flat_map(&Plug.Conn.Utils.list/1)

    if @subprotocol in offered do
      conn
      |> put_resp_header("sec-websocket-protocol", @subprotocol)
      |> WebSockAdapter.upgrade(__MODULE__.Echo, :ok, timeout: 60_000)
    else
      send_resp(conn, 400, "missing #{@subprotocol} subprotocol")
    end
  end

  post "/v1/identity/websocket-token" do
    conn
    |> put_resp_header("content-type", "application/json")
    |> send_resp(
      200,
      Jason.encode!(%{"identity" => "fake-identity", "echoed" => conn.body_params})
    )
  end

  match _ do
    send_resp(conn, 404, "not found")
  end

  defmodule Echo do
    @moduledoc false
    @behaviour WebSock

    @impl true
    def init(state), do: {:ok, state}

    @impl true
    # inbound: {data, [opcode: opcode]}; outbound: {opcode, data}
    def handle_in({data, opcode: opcode}, state), do: {:push, [{opcode, data}], state}

    @impl true
    def handle_info(_message, state), do: {:ok, state}
  end
end
