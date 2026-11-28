defmodule HtdService.Oracle.Runner do
  @moduledoc """
  The oracle queue's sole executor (006 P5a/D4): claims the system role at
  boot, drains `pending_jobs` over loopback `/call` every `poll_ms`, consults
  the TypeSafe gateway, and writes answers back through `submit_answer`.
  Zero web surface — the frontman allowlist gains nothing.

  Degradation lives module-side (`worlds.oracle_degraded` flips on answer
  sources); this process owns no world writes and NEVER calls `rotate_seed`
  (006 R5 — rotation is operator-supplied re-keying, run by hand).

  Loops, never crashes:

    - token absent (`:oracle_token` unset) → idle, re-reads env each cycle;
      warns once, then debugs per cycle.
    - claim refused → loud refusal-code log + exponential backoff (cap 30s),
      stays idle. A refused claim never restarts the supervisor.
    - `E_NO_CLAIM` on a drain or submit (the claim row vanished — the
      `--delete-data` republish precedent) demotes to the boot-claim loop:
      claimed=false → claim_tick re-runs with backoff (006 D6 ordering).
    - drain/submit/gateway failures degrade to the fallback answer paths
      (no gateway, over budget, give-up past `give_up_ms`), all submitting
      `source="fallback"` with `model=""` (the module flips the degraded
      bit); transient failures never raise past the tick.

  Budget (D4): token bucket of `burst` refilled at `rate_limit`/min, FIFO.
  A job that cannot take a token NOW is answered fallback immediately —
  never queue-delayed past usefulness. A 429/529 refunds its token and
  retries per retry-after (progressive 2s/4s/8s cap 30s when the header is
  absent); a backoff that runs past the give-up deadline falls back.

  Logging carries shapes, codes, and digests only: never the token, never
  call arguments (the raw token transits every privileged call as a
  plaintext argument — loopback-only + no-arg-logging is the mitigation).
  """

  use GenServer

  require Logger

  alias HtdService.Oracle.{Client, Gateway, Wire}

  @max_backoff_ms 30_000
  @gateway_timeout_ms 10_000
  @stdb_timeout_ms 5_000

  defstruct [
    :cfg,
    :opts,
    :tokens,
    :last_refill,
    :claim_backoff_ms,
    claimed: false,
    idle_warned: false,
    retries: []
  ]

  @doc """
  Config is the flat app env (`:oracle_*` keys, defaults in config/config.exs,
  env reads in config/runtime.exs) merged under `opts` — tests pass their own
  endpoints and clocks directly. The shared Finch pool is a supervised
  application child (`HtdService.Application`, F7) — never started here.
  """
  def start_link(opts \\ []) do
    {name, opts} = Keyword.pop(opts, :name, __MODULE__)
    GenServer.start_link(__MODULE__, opts, name: name)
  end

  @impl true
  def init(opts) do
    cfg = resolve_config(opts)

    state = %__MODULE__{
      cfg: cfg,
      opts: opts,
      tokens: cfg.burst * 1.0,
      last_refill: now_ms(),
      claim_backoff_ms: cfg.poll_ms
    }

    if cfg.token do
      Logger.info(
        "oracle runner starting db=#{cfg.db} budget=#{cfg.rate_limit}/min burst=#{cfg.burst}"
      )

      {:ok, state, {:continue, :tick}}
    else
      {:ok, state, {:continue, :idle}}
    end
  end

  @impl true
  def handle_continue(:tick, state), do: {:noreply, schedule_tick(0, state)}
  def handle_continue(:idle, state), do: {:noreply, schedule_idle(state)}

  @impl true
  def handle_info(:tick, state) do
    {state, delay} = safe_tick(state)
    {:noreply, schedule_tick(delay, state)}
  end

  def handle_info(:idle, state) do
    case resolve_config(state.opts).token do
      nil ->
        # Warn once; the same token-less state must not spam a warning every
        # cycle forever (F9).
        if state.idle_warned do
          Logger.debug("oracle idle — HTD_SYSTEM_TOKEN unset")
        else
          Logger.warning("oracle idle — HTD_SYSTEM_TOKEN unset")
        end

        {:noreply, schedule_idle(%{state | idle_warned: true})}

      _token ->
        Logger.info("oracle token present — claiming")

        {:noreply,
         schedule_tick(0, %{state | cfg: resolve_config(state.opts), idle_warned: false})}
    end
  end

  # ---- the loop --------------------------------------------------------

  # Never crash: a raised tick logs its class and reschedules — the loop
  # stays degraded-idle, the supervisor's restart count stays at zero.
  defp safe_tick(state) do
    tick(state)
  rescue
    e ->
      Logger.error("oracle tick failed class=#{Exception.format(:error, e)}")
      {state, state.cfg.poll_ms}
  catch
    kind, e ->
      Logger.error("oracle tick failed class=#{kind}:#{inspect(e)}")
      {state, state.cfg.poll_ms}
  end

  defp tick(state) do
    state = refill(state, now_ms())

    if state.claimed do
      claimed_tick(state, now_ms())
    else
      claim_tick(state)
    end
  end

  defp claim_tick(%{cfg: cfg} = state) do
    case claim(state) do
      {:ok, word} ->
        Logger.info("oracle system role #{word}")
        {%{state | claimed: true, claim_backoff_ms: cfg.poll_ms, idle_warned: false}, cfg.poll_ms}

      {:refused, code} ->
        Logger.error("oracle claim refused code=#{code} — backing off")
        backoff(state)

      {:transport, reason} ->
        Logger.warning("oracle claim unreachable class=#{transport_class(reason)}")
        backoff(state)
    end
  end

  defp backoff(state) do
    delay = min(state.claim_backoff_ms * 2, @max_backoff_ms)
    {%{state | claim_backoff_ms: delay}, delay}
  end

  defp claimed_tick(%{cfg: cfg} = state, now) do
    {state, due, keep} = sweep_retries(state, now)
    {state, drained} = drain(state)
    state = process_queue(%{state | retries: keep}, due, drained, cfg.give_up_ms)
    {state, cfg.poll_ms}
  end

  defp claim(%{cfg: cfg} = _state) do
    case call(cfg, "claim_system", Wire.claim_body(cfg.token)) do
      {:ok, word} when word in ["claimed", "verified"] -> {:ok, word}
      {:ok, _other} -> {:refused, "E_BAD_CLAIM_SHAPE"}
      {:refused, message} -> {:refused, Wire.refusal_code(message)}
      {:transport, reason} -> {:transport, reason}
    end
  end

  # E_NO_CLAIM on a drain (or a submit below) means the claim row vanished
  # under a live runner — the `--delete-data` republish precedent (F4). The
  # runner demotes to the boot-claim loop: claimed=false → claim_tick
  # re-runs with backoff and re-deposits the token.
  defp demote(%{cfg: cfg} = state, where) do
    Logger.warning(
      "oracle #{where} refused code=E_NO_CLAIM — claim lost, demoting to the boot-claim loop"
    )

    %{state | claimed: false, claim_backoff_ms: cfg.poll_ms}
  end

  defp drain(%{cfg: cfg} = state) do
    case call(cfg, "pending_jobs", Wire.pending_body(cfg.token, max(cfg.burst, 1))) do
      {:ok, value} ->
        case Wire.decode_jobs(value) do
          {:ok, jobs} ->
            Logger.info("oracle drained count=#{length(jobs)}")
            # No deadline stamping here (F8): each job gets its own deadline
            # at its dispatch moment.
            {state, jobs}

          {:error, :bad_shape} ->
            Logger.error("oracle drain decode failed class=bad_shape")
            {state, []}
        end

      {:refused, message} ->
        if Wire.refusal_code(message) == "E_NO_CLAIM" do
          {demote(state, "drain"), []}
        else
          Logger.warning("oracle drain refused code=#{Wire.refusal_code(message)}")
          {state, []}
        end

      {:transport, reason} ->
        Logger.warning("oracle drain unreachable class=#{transport_class(reason)}")
        {state, []}
    end
  end

  # Retries past the deadline fall back; due retries re-enter the queue in
  # their original order (FIFO), keeping the give-up deadline and attempt.
  defp sweep_retries(state, now) do
    {expired, rest} =
      Enum.split_with(state.retries, fn {_job, deadline, _nb, _a} -> now >= deadline end)

    state =
      Enum.reduce(expired, state, fn {job, _d, _nb, _a}, st -> fallback(st, job, :give_up) end)

    {due, keep} = Enum.split_with(rest, fn {_job, _deadline, nb, _a} -> now >= nb end)
    {state, Enum.map(due, fn {job, deadline, _nb, attempt} -> {job, deadline, attempt} end), keep}
  end

  # Per-job give-up deadlines (F8/R12): a fresh job's deadline is its OWN
  # dispatch moment + give_up_ms — the drain no longer stamps one shared
  # batch deadline, so a long queue never spends job N's budget before job N
  # dispatches. Due retries re-enter with the deadline their original
  # dispatch minted. Bounded-CONCURRENT dispatch is explicitly deferred
  # (R12): serial dispatch degrades visibly under P7's live load.
  defp process_queue(state, retries, fresh, give_up_ms) do
    fresh_entries = Enum.map(fresh, fn job -> {job, nil, 0} end)

    Enum.reduce(retries ++ fresh_entries, state, fn {job, deadline, attempt}, st ->
      deadline = deadline || now_ms() + give_up_ms

      if now_ms() >= deadline do
        fallback(st, job, :give_up)
      else
        case take_token(st) do
          {:ok, st} -> dispatch(st, job, deadline, attempt)
          :empty -> fallback(st, job, :over_budget)
        end
      end
    end)
  end

  defp dispatch(%{cfg: cfg} = state, job, deadline, attempt) do
    if is_nil(cfg.gateway_url) do
      fallback(state, job, :no_gateway)
    else
      body = Gateway.request_body(job, cfg.model)
      remaining = deadline - now_ms()
      timeout = remaining |> max(200) |> min(@gateway_timeout_ms)

      case cfg.client.post_json(cfg.gateway_url, body, timeout_ms: timeout) do
        {:ok, status, headers, resp_body} ->
          case Gateway.parse_response(job, cfg.model, attempt, status, headers, resp_body) do
            {:ok, answer, model, usage} ->
              Logger.debug("oracle gateway usage #{inspect(usage)}")
              submit(state, job, answer, "jev", model)

            {:retry, retry_ms} ->
              Logger.warning(
                "oracle gateway backoff digest=#{job.digest} retry_after_ms=#{retry_ms} attempt=#{attempt}"
              )

              entry = {job, deadline, now_ms() + retry_ms, attempt + 1}
              # refund: a refused call spends nothing (D4)
              %{
                state
                | retries: state.retries ++ [entry],
                  tokens: min(state.tokens + 1.0, cfg.burst * 1.0)
              }

            {:fallback, {:unknown_choice, text}} ->
              Logger.warning("oracle unknown choice digest=#{job.digest} choice=#{text}")
              fallback(state, job, :unknown_choice)

            {:fallback, reason} ->
              fallback(state, job, reason)
          end

        {:error, reason} ->
          fallback(state, job, {:transport, transport_class(reason)})
      end
    end
  end

  defp fallback(state, job, reason) do
    answer = Wire.fallback_answer(job)
    submit(state, job, answer, "fallback", "")
    Logger.info("oracle fallback digest=#{job.digest} reason=#{reason_code(reason)}")
    state
  end

  defp submit(%{cfg: cfg} = state, job, answer, source, model) do
    body = Wire.submit_body(cfg.token, job.digest, answer, source, model)

    case call(cfg, "submit_answer", body) do
      {:ok, :ack} ->
        Logger.info(
          "oracle answered digest=#{job.digest} source=#{source} kind=#{job.question_kind} model=#{model}"
        )

      {:refused, message} ->
        if Wire.refusal_code(message) == "E_NO_CLAIM" do
          demote(state, "submit (digest=#{job.digest})")
        else
          Logger.warning(
            "oracle submit refused code=#{Wire.refusal_code(message)} digest=#{job.digest}"
          )

          state
        end

      {:transport, reason} ->
        Logger.warning(
          "oracle submit unreachable class=#{transport_class(reason)} digest=#{job.digest}"
        )
    end

    state
  end

  # ---- plumbing --------------------------------------------------------

  defp call(cfg, procedure, body) do
    url =
      String.trim_trailing(cfg.stdb_url, "/") <>
        "/v1/database/" <> cfg.db <> "/call/" <> procedure

    case cfg.client.post_json(url, body, timeout_ms: @stdb_timeout_ms) do
      {:ok, status, _headers, resp_body} ->
        case Wire.decode_result(status, resp_body) do
          {:ok, value} -> {:ok, value}
          {:error, message} -> {:refused, message}
        end

      {:error, reason} ->
        {:transport, reason}
    end
  end

  defp take_token(state) when state.tokens >= 1.0,
    do: {:ok, %{state | tokens: state.tokens - 1.0}}

  defp take_token(_state), do: :empty

  defp refill(%{cfg: cfg} = state, now) do
    gained = (now - state.last_refill) * (cfg.rate_limit / 60_000)
    %{state | tokens: min(state.tokens + gained, cfg.burst * 1.0), last_refill: now}
  end

  defp schedule_tick(delay, state) do
    Process.send_after(self(), :tick, delay)
    state
  end

  defp schedule_idle(state) do
    Process.send_after(self(), :idle, state.cfg.poll_ms)
    state
  end

  defp resolve_config(opts) do
    cfg = fn key, default ->
      Keyword.get(opts, key, Application.get_env(:htd_service, key, default))
    end

    %{
      stdb_url: cfg.(:oracle_stdb_url, "http://127.0.0.1:3000"),
      db: cfg.(:oracle_db, "htd"),
      token: cfg.(:oracle_token, nil),
      gateway_url: cfg.(:oracle_gateway_url, nil),
      model: cfg.(:oracle_model, "jev-latest"),
      rate_limit: cfg.(:oracle_rate_limit, 60),
      burst: cfg.(:oracle_burst, 10),
      poll_ms: cfg.(:oracle_poll_ms, 1000),
      give_up_ms: cfg.(:oracle_give_up_ms, 15_000),
      client: cfg.(:oracle_client, Client)
    }
  end

  defp reason_code({:transport, class}), do: "transport_" <> class
  defp reason_code({:http_status, status}), do: "http_#{status}"
  defp reason_code({:unknown_choice, _text}), do: "unknown_choice"
  defp reason_code(reason) when is_atom(reason), do: Atom.to_string(reason)
  defp reason_code(_other), do: "unknown"

  defp transport_class(%{reason: reason}) when is_atom(reason), do: Atom.to_string(reason)
  defp transport_class(reason) when is_atom(reason), do: Atom.to_string(reason)
  defp transport_class(_other), do: "transport"

  defp now_ms, do: System.monotonic_time(:millisecond)
end
