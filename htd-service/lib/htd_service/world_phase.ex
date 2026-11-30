defmodule HtdService.WorldPhase do
  @moduledoc """
  The pregame gate for the join-code endpoint.

  The service holds the code in its environment (the same 600 secret the
  host mints); the sim holds the phase. This asks the sim over loopback
  with the system token, so the code never leaves the appliance after the
  start. The HTTP call is injectable for tests.
  """

  @default_db "htd"

  @type phase :: :pregame | :running | :unknown

  @spec fetch() :: phase()
  def fetch do
    client = Application.get_env(:htd_service, :world_phase_client, &post/0)

    case client.() do
      :pregame -> :pregame
      :running -> :running
      _ -> :unknown
    end
  end

  defp post do
    token = Application.get_env(:htd_service, :oracle_token)
    base = Application.get_env(:htd_service, :oracle_stdb_url, "http://127.0.0.1:3000")
    db = Application.get_env(:htd_service, :stdb_db_name, @default_db)

    if is_binary(token) and token != "" do
      url = "#{base}/v1/database/#{db}/call/world_phase"

      case HtdService.Oracle.Client.post_json(
             url,
             Jason.encode!([token]),
             headers: [{"content-type", "application/json"}],
             timeout_ms: 2_000
           ) do
        {:ok, 200, _headers, body} -> decode(body)
        _ -> :unknown
      end
    else
      :unknown
    end
  end

  @doc false
  def decode(body) do
    case Jason.decode(body) do
      {:ok, [0, phase]} -> phase(phase)
      {:ok, %{"Ok" => phase}} -> phase(phase)
      {:ok, %{"ok" => phase}} -> phase(phase)
      _ -> :unknown
    end
  end

  defp phase("pregame"), do: :pregame
  defp phase("running"), do: :running
  defp phase(_), do: :unknown
end
