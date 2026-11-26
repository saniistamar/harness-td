defmodule HtdServer.FakeOracleStack do
  @moduledoc """
  Stub SpacetimeDB `/call` surface + TypeSafe gateway for the oracle runner
  tests, speaking the wire shapes landed in htd-spacetime/src/oracle.rs and
  the P4 verification:

    - procedures (`claim_system`, `pending_jobs`): HTTP 200, body
      `{"Ok": ...}` / `{"Err": "E_*: ..."}`.
    - the reducer (`submit_answer`): an ack on 200 (no value); refusals come
      back as error responses carrying the `E_*` message.
    - the gateway: the pinned live shape (conductor steer, 2026-11-26) —
      request `{model, state, questions: {digest: {type, ...}}}`; response
      `{model, answers: {digest: {type, noul|choice|score}}}`.

  The claim row semantics mirror oracle.rs: the first claim deposits the
  sha256 of the token (`claimed`); a matching re-claim verifies; a different
  token refuses `E_BAD_TOKEN`; a non-64-hex token refuses on shape. Both
  servers run on loopback via Bandit, so the runner exercises its real
  Finch HTTP path end to end.
  """

  alias __MODULE__.State

  @stack_key {__MODULE__, :agent}

  defstruct [:agent, :stdb_port, :gateway_port]

  @doc "Starts the agent-backed stub stack; processes link to the caller (the test)."
  def start! do
    {:ok, agent} = Agent.start_link(fn -> State.new() end)
    :persistent_term.put(@stack_key, agent)
    stdb_port = reserve_port()
    gateway_port = reserve_port()
    {:ok, stdb} = Bandit.start_link(plug: {__MODULE__.Stdb, agent}, port: stdb_port)
    {:ok, gateway} = Bandit.start_link(plug: {__MODULE__.Gateway, agent}, port: gateway_port)

    %__MODULE__{agent: agent, stdb_port: stdb_port, gateway_port: gateway_port}
  end

  defp reserve_port do
    {:ok, socket} = :gen_tcp.listen(0, [:binary, ip: {127, 0, 0, 1}, active: false])
    {:ok, port} = :inet.port(socket)
    :gen_tcp.close(socket)
    port
  end

  def stdb_url(%__MODULE__{stdb_port: port}), do: "http://127.0.0.1:#{port}"
  def gateway_url(%__MODULE__{gateway_port: port}), do: "http://127.0.0.1:#{port}/v1/systemone"

  # ---- scriptable state (read/write from the test process) -------------

  @doc "Pre-deposits a claim for `token` — the runner's claim then refuses E_BAD_TOKEN."
  def preset_claim(stack, token), do: State.put(stack.agent, claim_hash: sha256(token))

  @doc """
  Wipes the claim row behind a live runner — the `--delete-data` republish
  precedent. The next drain refuses E_NO_CLAIM; re-claiming re-deposits.
  """
  def clear_claim(stack), do: State.put(stack.agent, claim_hash: nil)

  @doc "Queues jobs for the next pending_jobs drains (FIFO)."
  def queue_jobs(stack, jobs), do: State.update(stack.agent, &%{&1 | jobs: &1.jobs ++ jobs})

  @doc """
  Scripts the gateway: entries are consumed per request —
  `{:status, code, headers, body}` | `{:delay, ms}` | `{:answers, map}`.
  An exhausted script answers the pinned shape for the asked kind.
  """
  def set_gateway_script(stack, script), do: State.put(stack.agent, gateway_script: script)

  def claim_responses(stack), do: Enum.reverse(State.get(stack.agent).claim_responses)
  def pending_calls(stack), do: State.get(stack.agent).pending_calls

  def submissions(stack), do: Enum.reverse(State.get(stack.agent).submissions)
  def gateway_requests(stack), do: Enum.reverse(State.get(stack.agent).gateway_requests)

  defp sha256(token), do: :crypto.hash(:sha256, token)

  defmodule State do
    @moduledoc false

    def new do
      %{
        claim_hash: nil,
        claim_responses: [],
        jobs: [],
        pending_calls: 0,
        submissions: [],
        gateway_requests: [],
        gateway_script: []
      }
    end

    def get(agent), do: Agent.get(agent, & &1)
    def put(agent, kw), do: Agent.update(agent, &Map.merge(&1, Map.new(kw)))
    def update(agent, fun), do: Agent.update(agent, fun)
  end

  # ---- the SpacetimeDB /call stub ---------------------------------------

  defmodule Stdb do
    @moduledoc false

    use Plug.Router

    # Route bodies read the live stack's agent from :persistent_term
    # (Plug.Router gives route bodies no init-opts scope; tests are serial).
    defp agent, do: :persistent_term.get({HtdServer.FakeOracleStack, :agent})

    plug Plug.Parsers, parsers: [:json], pass: ["*/*"], json_decoder: Jason
    plug :match
    plug :dispatch

    post "/v1/database/:db/call/claim_system" do
      [token] = args(conn)
      st = state(agent())

      cond do
        not hex_64?(token) ->
          ok(%{"Err" => "E_BAD_TOKEN: token must be exactly 64 hex chars"}, conn)

        is_nil(st.claim_hash) ->
          State.put(agent(),
            claim_hash: sha256(token),
            claim_responses: ["claimed" | st.claim_responses]
          )

          ok(%{"Ok" => "claimed"}, conn)

        st.claim_hash == sha256(token) ->
          State.put(agent(), claim_responses: ["verified" | st.claim_responses])
          ok(%{"Ok" => "verified"}, conn)

        true ->
          State.put(agent(), claim_responses: ["E_BAD_TOKEN" | st.claim_responses])
          ok(%{"Err" => "E_BAD_TOKEN: system role already claimed with a different token"}, conn)
      end
    end

    post "/v1/database/:db/call/pending_jobs" do
      [token, limit] = args(conn)
      State.update(agent(), &%{&1 | pending_calls: &1.pending_calls + 1})
      st = state(agent())

      cond do
        is_nil(st.claim_hash) ->
          ok(%{"Err" => "E_NO_CLAIM: system role not claimed — call claim_system first"}, conn)

        st.claim_hash == sha256(token) ->
          limit = clamp(limit)
          {jobs, rest} = Enum.split(st.jobs, limit)
          State.update(agent(), &%{&1 | jobs: rest})
          ok(%{"Ok" => jobs}, conn)

        true ->
          ok(%{"Err" => "E_BAD_TOKEN: token does not match the claimed system role"}, conn)
      end
    end

    # The reducer: an ack (no value) on success; refusals are error
    # responses carrying the E_* message (the landed wire fact).
    post "/v1/database/:db/call/submit_answer" do
      [token, digest, answer, source, model] = args(conn)
      st = state(agent())

      cond do
        is_nil(st.claim_hash) ->
          send_resp(conn, 500, "E_NO_CLAIM: system role not claimed — call claim_system first")

        st.claim_hash != sha256(token) ->
          send_resp(conn, 500, "E_BAD_TOKEN: token does not match the claimed system role")

        source not in ["jev", "fallback"] ->
          send_resp(conn, 500, "E_BAD_SOURCE: source must be \"jev\" or \"fallback\"")

        true ->
          State.update(
            agent(),
            &%{&1 | submissions: [[token, digest, answer, source, model] | &1.submissions]}
          )

          send_resp(conn, 200, "")
      end
    end

    match _ do
      send_resp(conn, 404, "not found")
    end

    # Plug.Parsers wraps a top-level JSON array under the "_json" key.
    defp args(conn) do
      case conn.body_params do
        list when is_list(list) -> list
        %{"_json" => list} when is_list(list) -> list
      end
    end

    defp ok(body, conn) do
      conn
      |> put_resp_header("content-type", "application/json")
      |> send_resp(200, Jason.encode!(body))
    end

    defp hex_64?(s), do: is_binary(s) and byte_size(s) == 64 and s =~ ~r/^[0-9a-fA-F]{64}$/

    defp clamp(limit) when is_integer(limit) and limit >= 1, do: min(limit, 128)
    defp clamp(_), do: 1

    defp state(agent), do: State.get(agent)

    defp sha256(token), do: :crypto.hash(:sha256, token)
  end

  # ---- the gateway stub -------------------------------------------------

  defmodule Gateway do
    @moduledoc false

    use Plug.Router

    defp agent, do: :persistent_term.get({HtdServer.FakeOracleStack, :agent})

    defp state(agent), do: State.get(agent)

    plug Plug.Parsers, parsers: [:json], pass: ["*/*"], json_decoder: Jason
    plug :match
    plug :dispatch

    # any path: the runner posts to the pinned .../v1/systemone URL
    post _ do
      request = conn.body_params
      State.update(agent(), &%{&1 | gateway_requests: [request | &1.gateway_requests]})
      st = state(agent())
      {entry, rest} = List.pop_at(st.gateway_script, 0)
      State.put(agent(), gateway_script: rest)

      case entry do
        {:delay, ms} ->
          Process.sleep(ms)
          respond(conn, request, nil)

        {:status, code, headers, body} ->
          conn = Enum.reduce(headers, conn, fn {k, v}, c -> put_resp_header(c, k, v) end)
          send_resp(conn, code, body)

        {:answers, answers} ->
          respond(conn, request, answers)

        nil ->
          respond(conn, request, nil)
      end
    end

    match _ do
      send_resp(conn, 404, "not found")
    end

    # Answers in the pinned live shape for the single question asked.
    defp respond(conn, request, answers_override) do
      [{digest, question}] = Map.to_list(request["questions"])
      answers = answers_override || %{digest => stub_answer(question)}
      payload = %{"model" => "stub-jev-9.9.9", "answers" => answers}

      conn
      |> put_resp_header("content-type", "application/json")
      |> send_resp(200, Jason.encode!(payload))
    end

    defp stub_answer(%{"type" => "noul"}),
      do: %{"type" => "noul", "noul" => 0.98, "confidence" => 0.91}

    defp stub_answer(%{"type" => "choice"} = question) do
      case parse_options(question["options"]) do
        [] -> %{"type" => "choice", "choice" => "nowhere", "confidence" => 0.1}
        options -> %{"type" => "choice", "choice" => List.last(options), "confidence" => 0.66}
      end
    end

    defp stub_answer(%{"type" => "score"}),
      do: %{"type" => "score", "score" => 2.05, "confidence" => 0.85}

    # The request carries the options as a stringified list "[a, b, c]".
    defp parse_options("[" <> rest),
      do: rest |> String.trim_trailing("]") |> String.split(", ", trim: true)

    defp parse_options(_), do: []
  end
end
