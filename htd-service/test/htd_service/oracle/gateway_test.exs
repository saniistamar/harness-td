defmodule HtdService.Oracle.GatewayTest do
  # The pinned live gateway codec (conductor steer, 2026-11-26): the
  # per-kind question objects, the answers map keyed by digest, the
  # response-model rule, and the retry-after semantics.
  use ExUnit.Case, async: true

  alias HtdService.Oracle.{Gateway, Job}

  @digest String.duplicate("7", 64)

  defp noul_job do
    %Job{choice_job() | question_kind: "noul", options: []}
  end

  defp score_job do
    %Job{choice_job() | question_kind: "score", min: 1.0, max: 10.0}
  end

  defp choice_job do
    %Job{
      digest: @digest,
      question_kind: "choice",
      instructions: "pick the tactic",
      options: ["hold", "sally", "retreat"],
      min: 0.0,
      max: 0.0,
      state: "hp:0.4,morale:0.7",
      module_id: 1,
      node_id: "n1"
    }
  end

  test "request body carries the pinned shape for noul" do
    job = %Job{choice_job() | question_kind: "noul", options: []}
    body = Jason.decode!(Gateway.request_body(job, "jev-latest"))

    assert body == %{
             "model" => "jev-latest",
             "state" => "hp:0.4,morale:0.7",
             "questions" => %{@digest => %{"type" => "noul", "instructions" => "pick the tactic"}}
           }
  end

  test "request body stringifies choice options and carries a criteria object" do
    body = Jason.decode!(Gateway.request_body(choice_job(), "jev-latest"))
    question = body["questions"][@digest]

    assert question["options"] == "[hold, sally, retreat]"

    assert question["criteria"] == %{
             "hold" => "pick the tactic",
             "sally" => "pick the tactic",
             "retreat" => "pick the tactic"
           }
  end

  test "request body carries score bounds and the level criteria array" do
    job = %Job{choice_job() | question_kind: "score", min: 1.0, max: 10.0}
    question = Jason.decode!(Gateway.request_body(job, "jev-latest"))["questions"][@digest]

    assert question == %{
             "type" => "score",
             "instructions" => "pick the tactic",
             "min" => 1.0,
             "max" => 10.0,
             "criteria" => ["negligible", "minor", "serious", "critical"]
           }
  end

  test "noul probability maps to Bool(p >= 0.5)" do
    body =
      ~s({"model":"jev-1.14.0","answers":{"#{@digest}":{"type":"noul","noul":0.49,"confidence":0.2}}})

    assert Gateway.parse_response(noul_job(), "jev-latest", 0, 200, [], body) ==
             {:ok, {:Bool, false}, "jev-1.14.0", nil}

    body = ~s({"model":"jev-1.14.0","answers":{"#{@digest}":{"type":"noul","noul":0.5}}})

    assert {:ok, {:Bool, true}, "jev-1.14.0", nil} =
             Gateway.parse_response(noul_job(), "jev-latest", 0, 200, [], body)
  end

  test "choice string maps to the option index; an unknown string falls back" do
    body =
      ~s({"model":"jev-1.14.0","answers":{"#{@digest}":{"type":"choice","choice":"retreat"}}})

    assert Gateway.parse_response(choice_job(), "jev-latest", 0, 200, [], body) ==
             {:ok, {:Index, 2}, "jev-1.14.0", nil}

    body = ~s({"model":"jev-1.14.0","answers":{"#{@digest}":{"type":"choice","choice":"charge"}}})

    assert {:fallback, {:unknown_choice, "charge"}} =
             Gateway.parse_response(choice_job(), "jev-latest", 0, 200, [], body)
  end

  test "score rides the scale as Num and usage surfaces for the debug log" do
    body =
      ~s({"model":"jev-1.14.0","answers":{"#{@digest}":{"type":"score","score":2.05}},"usage":{"input_tokens":374,"output_tokens":57}})

    assert Gateway.parse_response(score_job(), "jev-latest", 0, 200, [], body) ==
             {:ok, {:Num, 2.05}, "jev-1.14.0", %{"input_tokens" => 374, "output_tokens" => 57}}
  end

  test "the RESPONSE model string wins over the requested model (D8)" do
    body = ~s({"model":"jev-9.9.9","answers":{"#{@digest}":{"type":"noul","noul":0.98}}})

    assert {:ok, {:Bool, true}, "jev-9.9.9", nil} =
             Gateway.parse_response(noul_job(), "jev-latest", 0, 200, [], body)

    # a response with no model falls back to the requested one
    body = ~s({"answers":{"#{@digest}":{"type":"noul","noul":0.1}}})

    assert {:ok, {:Bool, false}, "jev-latest", nil} =
             Gateway.parse_response(noul_job(), "jev-latest", 0, 200, [], body)
  end

  test "malformed answers fall back" do
    assert {:fallback, :missing_answer} =
             Gateway.parse_response(
               choice_job(),
               "jev-latest",
               0,
               200,
               [],
               ~s({"model":"m","answers":{}})
             )

    assert {:fallback, :bad_answer_shape} =
             Gateway.parse_response(
               choice_job(),
               "jev-latest",
               0,
               200,
               [],
               ~s({"model":"m","answers":{"#{@digest}":{"type":"score","score":3.0}}})
             )

    assert {:fallback, :bad_answer} =
             Gateway.parse_response(
               noul_job(),
               "jev-latest",
               0,
               200,
               [],
               ~s({"model":"m","answers":{"#{@digest}":{"type":"noul","noul":"high"}}})
             )

    assert {:fallback, :bad_response_json} =
             Gateway.parse_response(choice_job(), "jev-latest", 0, 200, [], "<html>")

    assert {:fallback, {:http_status, 503}} =
             Gateway.parse_response(choice_job(), "jev-latest", 0, 503, [], "")
  end

  test "429/529 retry on the header when present" do
    assert {:retry, 7_000} =
             Gateway.parse_response(
               choice_job(),
               "jev-latest",
               0,
               429,
               [{"retry-after", "7"}],
               ""
             )

    assert {:retry, 0} =
             Gateway.parse_response(
               choice_job(),
               "jev-latest",
               0,
               529,
               [{"retry-after", "0"}],
               ""
             )
  end

  test "missing retry-after backs off progressively 2s/4s/8s, cap 30s" do
    assert {:retry, 2_000} = Gateway.parse_response(choice_job(), "jev-latest", 0, 429, [], "")
    assert {:retry, 4_000} = Gateway.parse_response(choice_job(), "jev-latest", 1, 429, [], "")
    assert {:retry, 8_000} = Gateway.parse_response(choice_job(), "jev-latest", 2, 529, [], "")
    assert {:retry, 30_000} = Gateway.parse_response(choice_job(), "jev-latest", 6, 529, [], "")
  end
end
