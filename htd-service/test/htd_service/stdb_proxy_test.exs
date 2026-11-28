defmodule HtdService.StdbProxyTest do
  # Serial: each test re-points the proxy backend at its own fake upstream.
  use HtdServiceWeb.ConnCase, async: false

  alias HtdService.FakeStdbUpstream

  @subprotocol "v3.bsatn.spacetimedb"

  setup do
    # Reserve an ephemeral port, then hand it to Bandit (tiny TOCTOU risk,
    # fine for a test upstream).
    {:ok, socket} = :gen_tcp.listen(0, [:binary, ip: {127, 0, 0, 1}, active: false])
    {:ok, port} = :inet.port(socket)
    :gen_tcp.close(socket)

    {:ok, upstream} = Bandit.start_link(plug: FakeStdbUpstream, port: port)

    Application.put_env(:htd_service, :spacetime_url, "http://127.0.0.1:#{port}")
    HtdServiceWeb.StdbProxy.reset()

    on_exit(fn ->
      HtdServiceWeb.StdbProxy.reset()
      Application.put_env(:htd_service, :spacetime_url, "http://127.0.0.1:3000")
    end)

    %{upstream: upstream}
  end

  test "POST /stdb/v1/identity/websocket-token passes through", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/stdb/v1/identity/websocket-token", Jason.encode!(%{"token" => "abc"}))

    assert json_response(conn, 200)["identity"] == "fake-identity"
    # the request body reached the upstream untouched
    assert json_response(conn, 200)["echoed"] == %{"token" => "abc"}
  end

  test "websocket upgrade keeps the negotiated subprotocol and echoes binary frames" do
    {:ok, mint} = Mint.HTTP.connect(:http, "127.0.0.1", endpoint_port())

    {:ok, mint, ref} =
      Mint.WebSocket.upgrade(:ws, mint, "/stdb/v1/database/game/subscribe", [
        {"sec-websocket-protocol", @subprotocol}
      ])

    {:ok, mint, responses} = await_complete(mint, ref)
    assert {:status, ^ref, 101} = Enum.at(responses, 0)
    {:headers, ^ref, headers} = Enum.at(responses, 1)
    assert List.keyfind(headers, "sec-websocket-protocol", 0) ==
             {"sec-websocket-protocol", @subprotocol}

    {:ok, mint, ws} = Mint.WebSocket.new(mint, ref, 101, headers)

    {:ok, ws, payload} = Mint.WebSocket.encode(ws, {:binary, <<1, "bsatn-frame">>})
    {:ok, mint} = Mint.WebSocket.stream_request_body(mint, ref, payload)

    {:ok, mint, data} = await_data(mint, ref)
    assert {:ok, _ws, [{:binary, <<1, "bsatn-frame">>}]} = Mint.WebSocket.decode(ws, data)

    Mint.HTTP.close(mint)
  end

  test "upgrade without the required subprotocol is rejected end to end" do
    {:ok, mint} = Mint.HTTP.connect(:http, "127.0.0.1", endpoint_port())

    {:ok, mint, ref} =
      Mint.WebSocket.upgrade(:ws, mint, "/stdb/v1/database/game/subscribe", [
        {"sec-websocket-protocol", "v2.bsatn.spacetimedb"}
      ])

    {:ok, mint, responses} = await_complete(mint, ref)
    assert {:status, ^ref, 400} = Enum.at(responses, 0)

    Mint.HTTP.close(mint)
  end

  defp endpoint_port do
    HtdServiceWeb.Endpoint.config(:http) |> Keyword.fetch!(:port)
  end

  defp await_complete(mint, ref, acc \\ []) do
    receive do
      message ->
        case Mint.WebSocket.stream(mint, message) do
          {:ok, mint, responses} ->
            acc = acc ++ responses

            if Enum.any?(responses, &match?({:done, ^ref}, &1)) do
              {:ok, mint, acc}
            else
              await_complete(mint, ref, acc)
            end

          {:error, mint, reason, responses} ->
            {:error, mint, reason, acc ++ responses}

          :unknown ->
            await_complete(mint, ref, acc)
        end
    after
      5_000 -> flunk("no complete response within 5s")
    end
  end

  defp await_data(mint, ref) do
    receive do
      message ->
        case Mint.WebSocket.stream(mint, message) do
          {:ok, mint, responses} ->
            case Enum.find(responses, &match?({:data, ^ref, _}, &1)) do
              {:data, ^ref, data} -> {:ok, mint, data}
              nil -> await_data(mint, ref)
            end

          :unknown ->
            await_data(mint, ref)
        end
    after
      5_000 -> flunk("no frame within 5s")
    end
  end
end
