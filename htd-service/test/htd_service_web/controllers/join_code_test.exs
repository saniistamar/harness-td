defmodule HtdServiceWeb.JoinCodeTest do
  use HtdServiceWeb.ConnCase, async: false

  setup do
    previous_code = Application.get_env(:htd_service, :join_code)
    previous_phase = Application.get_env(:htd_service, :world_phase_client)

    on_exit(fn ->
      restore(:join_code, previous_code)
      restore(:world_phase_client, previous_phase)
    end)

    :ok
  end

  test "GET /join-code answers the code while pregame", %{conn: conn} do
    Application.put_env(:htd_service, :join_code, "amber-tide-seven")
    Application.put_env(:htd_service, :world_phase_client, fn -> :pregame end)

    response = get(conn, "/join-code")

    assert json_response(response, 200) == %{"code" => "amber-tide-seven"}
    assert get_resp_header(response, "cache-control") == ["no-store"]
  end

  test "GET /join-code answers 404 once running", %{conn: conn} do
    Application.put_env(:htd_service, :join_code, "amber-tide-seven")
    Application.put_env(:htd_service, :world_phase_client, fn -> :running end)

    assert json_response(get(conn, "/join-code"), 404) == %{"error" => "not found"}
  end

  test "GET /join-code answers 404 without a stored code", %{conn: conn} do
    Application.put_env(:htd_service, :join_code, nil)
    Application.put_env(:htd_service, :world_phase_client, fn -> :pregame end)

    assert json_response(get(conn, "/join-code"), 404) == %{"error" => "not found"}
  end

  test "the phase decoder reads both wire shapes" do
    assert HtdService.WorldPhase.decode(~s([0,"pregame"])) == :pregame
    assert HtdService.WorldPhase.decode(~s({"Ok":"running"})) == :running
    assert HtdService.WorldPhase.decode("garbage") == :unknown
  end

  defp restore(key, nil), do: Application.delete_env(:htd_service, key)
  defp restore(key, value), do: Application.put_env(:htd_service, key, value)
end
