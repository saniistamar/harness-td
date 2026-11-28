defmodule HtdService.Oracle.RunnerTest do
  # The runner proven against the stub stack (FakeOracleStack): boot-claim
  # idempotency, drain → gateway → submit(jev), budget exhaustion, 429
  # backoff + recovery, give-up at the compressed deadline, wrong-token
  # refusal, the token-absent idle, a fallback submit round-tripping with
  # source=fallback (F1), and lost-claim demotion + re-claim (F4).
  # Everything runs over real HTTP (Finch → Bandit loopback stubs).
  use ExUnit.Case, async: false

  # the runner logs refusal/backoff warnings by design — keep them out of
  # the suite output; the loud-refusal assertions capture explicitly
  @moduletag :capture_log

  import ExUnit.CaptureLog

  alias HtdService.Oracle.Runner
  alias HtdService.FakeOracleStack

  @token String.duplicate("ab", 32)
  @other_token String.duplicate("cd", 32)
  @digest_a String.duplicate("1", 64)
  @digest_b String.duplicate("2", 64)

  # The app's own runner (booted by the test application) holds the default
  # name — every test runner registers a unique name.
  defp start_runner(cfg, overrides \\ []) do
    name = :"oracle_runner_#{System.unique_integer([:positive])}"
    start_supervised!({Runner, [name: name] ++ overrides ++ cfg})
  end

  setup do
    stack = FakeOracleStack.start!()

    cfg = [
      oracle_stdb_url: FakeOracleStack.stdb_url(stack),
      oracle_token: @token,
      oracle_gateway_url: FakeOracleStack.gateway_url(stack),
      oracle_model: "req-model",
      oracle_poll_ms: 20
    ]

    %{stack: stack, cfg: cfg}
  end

  test "boot claim is idempotent: claimed then verified, polling follows", %{
    stack: stack,
    cfg: cfg
  } do
    {:ok, a} = Runner.start_link(Keyword.put(cfg, :name, :oracle_a))
    wait_until(fn -> FakeOracleStack.claim_responses(stack) == ["claimed"] end)
    wait_until(fn -> FakeOracleStack.pending_calls(stack) >= 1 end)
    GenServer.stop(a)

    {:ok, b} = Runner.start_link(Keyword.put(cfg, :name, :oracle_b))
    wait_until(fn -> FakeOracleStack.claim_responses(stack) == ["claimed", "verified"] end)
    assert Process.alive?(b)
    wait_until(fn -> FakeOracleStack.pending_calls(stack) >= 2 end)
  end

  test "drained noul job round-trips: gateway call then submit_answer(jev), response model recorded",
       %{
         stack: stack,
         cfg: cfg
       } do
    FakeOracleStack.queue_jobs(stack, [job("noul", @digest_a)])
    start_runner(cfg)

    assert [request] = wait_until_one(fn -> FakeOracleStack.gateway_requests(stack) end)
    assert request["model"] == "req-model"
    assert request["state"] == "hp:0.5"
    digest = @digest_a
    assert %{^digest => %{"type" => "noul", "instructions" => "decide"}} = request["questions"]

    # submit_answer arg order per oracle.rs; the model column carries the
    # RESPONSE model, not the requested one (D8 drift visibility)
    assert [submission] = wait_until_one(fn -> FakeOracleStack.submissions(stack) end)
    assert submission == [@token, @digest_a, %{"bool" => true}, "jev", "stub-jev-9.9.9"]
  end

  test "drained choice job answers the option index; drained jobs submit FIFO", %{
    stack: stack,
    cfg: cfg
  } do
    FakeOracleStack.queue_jobs(stack, [
      job("choice", @digest_a, options: ["hold", "sally", "retreat"]),
      job("choice", @digest_b, options: ["hold", "sally"])
    ])

    start_runner(cfg)

    assert [first, second] = wait_until_count(fn -> FakeOracleStack.submissions(stack) end, 2)
    assert [@token, @digest_a, %{"index" => 2}, "jev", "stub-jev-9.9.9"] = first
    assert [@token, @digest_b, %{"index" => 1}, "jev", "stub-jev-9.9.9"] = second
  end

  test "budget exhaustion answers fallback immediately — no gateway hit", %{
    stack: stack,
    cfg: cfg
  } do
    FakeOracleStack.queue_jobs(stack, [job("noul", @digest_a)])
    start_runner(cfg, oracle_burst: 0, oracle_rate_limit: 0)

    assert [submission] = wait_until_one(fn -> FakeOracleStack.submissions(stack) end)
    assert [@token, @digest_a, %{"bool" => bool}, "fallback", ""] = submission
    assert is_boolean(bool)
    assert FakeOracleStack.gateway_requests(stack) == []
  end

  test "no gateway configured answers fallback immediately", %{stack: stack, cfg: cfg} do
    FakeOracleStack.queue_jobs(stack, [job("score", @digest_a, min: 1.0, max: 10.0)])
    start_runner(cfg, oracle_gateway_url: nil)

    assert [submission] = wait_until_one(fn -> FakeOracleStack.submissions(stack) end)
    assert [@token, @digest_a, %{"num" => v}, "fallback", ""] = submission
    assert v >= 1.0 and v <= 10.0
    assert FakeOracleStack.gateway_requests(stack) == []
  end

  test "a fallback submit round-trips: the stub STDB records source=fallback", %{
    stack: stack,
    cfg: cfg
  } do
    # F1: the degraded bit rides the answer's source — whatever the fallback
    # reason (here: the gateway is unreachable at the transport level), the
    # submit must REACH the module carrying source="fallback". The stub's
    # submit_answer handler refuses any other source, so a recorded
    # submission is the stub seeing exactly that.
    FakeOracleStack.queue_jobs(stack, [job("score", @digest_a, min: 2.0, max: 8.0)])
    start_runner(cfg, oracle_gateway_url: "http://127.0.0.1:1/v1/systemone")

    assert [submission] = wait_until_one(fn -> FakeOracleStack.submissions(stack) end)
    assert [@token, @digest_a, %{"num" => v}, "fallback", ""] = submission
    assert v >= 2.0 and v <= 8.0
  end

  test "a lost claim (E_NO_CLAIM on drain) demotes the runner; it re-claims and resumes", %{
    stack: stack,
    cfg: cfg
  } do
    FakeOracleStack.queue_jobs(stack, [job("noul", @digest_a)])
    start_runner(cfg)
    assert [first] = wait_until_one(fn -> FakeOracleStack.submissions(stack) end)
    assert [_token, _digest, _answer, "jev", "stub-jev-9.9.9"] = first

    log =
      capture_log(fn ->
        # The claim row vanishes behind a live runner (the --delete-data
        # precedent): the next drain refuses E_NO_CLAIM, the runner demotes
        # to the boot-claim loop, re-deposits the token, and the queue
        # resumes on the second job.
        FakeOracleStack.clear_claim(stack)
        FakeOracleStack.queue_jobs(stack, [job("choice", @digest_b, options: ["hold", "sally"])])

        assert [_, second] = wait_until_count(fn -> FakeOracleStack.submissions(stack) end, 2)
        assert second == [@token, @digest_b, %{"index" => 1}, "jev", "stub-jev-9.9.9"]
      end)

    assert log =~ "E_NO_CLAIM"
    assert FakeOracleStack.claim_responses(stack) == ["claimed", "claimed"]
  end

  test "429 backs off and then recovers to a jev answer", %{stack: stack, cfg: cfg} do
    FakeOracleStack.queue_jobs(stack, [job("noul", @digest_a)])
    FakeOracleStack.set_gateway_script(stack, [{:status, 429, [{"retry-after", "0"}], ""}])
    start_runner(cfg)

    assert [_, _ | _] = wait_until_count(fn -> FakeOracleStack.gateway_requests(stack) end, 2)

    assert [submission] = wait_until_one(fn -> FakeOracleStack.submissions(stack) end)
    assert submission == [@token, @digest_a, %{"bool" => true}, "jev", "stub-jev-9.9.9"]
  end

  test "retry-after past the give-up deadline falls back (compressed clock)", %{
    stack: stack,
    cfg: cfg
  } do
    FakeOracleStack.queue_jobs(stack, [job("noul", @digest_a)])
    FakeOracleStack.set_gateway_script(stack, [{:status, 429, [{"retry-after", "3600"}], ""}])
    start_runner(cfg, oracle_give_up_ms: 200)

    assert [submission] = wait_until_one(fn -> FakeOracleStack.submissions(stack) end)
    assert [@token, @digest_a, %{"bool" => _}, "fallback", ""] = submission
    assert length(FakeOracleStack.gateway_requests(stack)) == 1
  end

  test "a wrong token refuses the claim loudly and the runner stays idle", %{
    stack: stack,
    cfg: cfg
  } do
    FakeOracleStack.preset_claim(stack, @other_token)

    log =
      capture_log(fn ->
        pid = start_runner(cfg)
        Process.sleep(250)
        assert Process.alive?(pid)
      end)

    responses = FakeOracleStack.claim_responses(stack)
    assert responses != [] and Enum.all?(responses, &(&1 == "E_BAD_TOKEN"))
    assert log =~ "E_BAD_TOKEN"
    assert FakeOracleStack.pending_calls(stack) == 0
  end

  test "missing token idles with a log line, never crashes, never calls", %{
    stack: stack,
    cfg: cfg
  } do
    log =
      capture_log(fn ->
        pid = start_runner(cfg, oracle_token: nil)
        Process.sleep(150)
        assert Process.alive?(pid)
      end)

    assert log =~ "HTD_SYSTEM_TOKEN"
    assert FakeOracleStack.claim_responses(stack) == []
    assert FakeOracleStack.pending_calls(stack) == 0
  end

  # ---- helpers ---------------------------------------------------------

  # The live wire form (probed on the deployed sprite, 2026-11-26): the
  # OracleJob rides as a positional tuple in the declared field order —
  # [digest, kind, instructions, options, min, max, state, module_id,
  #  node_id] — not a named map.
  defp job(kind, digest, opts \\ []) do
    [
      digest,
      kind,
      Keyword.get(opts, :instructions, "decide"),
      Keyword.get(opts, :options, []),
      Keyword.get(opts, :min, 0),
      Keyword.get(opts, :max, 0),
      "hp:0.5",
      1,
      "n1"
    ]
  end

  defp wait_until(fun, timeout \\ 3_000) do
    deadline = System.monotonic_time(:millisecond) + timeout

    do_wait_until(fun, deadline, fun.())
  end

  defp do_wait_until(_fun, deadline, true), do: :ok

  defp do_wait_until(fun, deadline, false) do
    if System.monotonic_time(:millisecond) >= deadline do
      flunk("condition not met before the deadline")
    end

    Process.sleep(15)
    do_wait_until(fun, deadline, fun.())
  end

  defp wait_until_one(fun) do
    wait_until(fn -> fun.() != [] end)
    fun.()
  end

  defp wait_until_count(fun, count) do
    wait_until(fn -> length(fun.()) >= count end)
    fun.()
  end
end
