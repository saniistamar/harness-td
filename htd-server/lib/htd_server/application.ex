defmodule HtdServer.Application do
  # See https://elixir.hexdocs.pm/Application.html
  # for more information on OTP Applications
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    children = [
      HtdServerWeb.Telemetry,
      {DNSCluster, query: Application.get_env(:htd_server, :dns_cluster_query) || :ignore},
      {Phoenix.PubSub, name: HtdServer.PubSub},
      # Finch pool backing the /stdb reverse proxy (see HtdServerWeb.StdbProxy)
      {ReverseIt, name: HtdServerWeb.StdbProxy},
      # Finch pool backing the oracle runner's loopback /call + gateway posts
      # (006 D4/F7): a supervised sibling like the proxy pool — a pool crash
      # restarts here, never from the runner's old ad-hoc ensure_finch.
      {Finch, name: HtdServer.Oracle.Finch},
      # Start to serve requests, typically the last entry
      HtdServerWeb.Endpoint,
      # Oracle runner (006 P5a/D4): claims the system role, drains decide
      # jobs over loopback /call, consults the TypeSafe gateway. Idles
      # (never crashes) while HTD_SYSTEM_TOKEN is unset.
      HtdServer.Oracle.Runner
    ]

    # See https://elixir.hexdocs.pm/Supervisor.html
    # for other strategies and supported options
    opts = [strategy: :one_for_one, name: HtdServer.Supervisor]
    Supervisor.start_link(children, opts)
  end

  # Tell Phoenix to update the endpoint configuration
  # whenever the application is updated.
  @impl true
  def config_change(changed, _new, removed) do
    HtdServerWeb.Endpoint.config_change(changed, removed)
    :ok
  end
end
