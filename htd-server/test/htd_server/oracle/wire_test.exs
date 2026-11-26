defmodule HtdServer.Oracle.WireTest do
  # The /call codecs against the landed oracle.rs contract:
  # positional-arg JSON arrays, {"Ok": ...}/{"Err": "E_*: ..."} procedure
  # results, E_*-carrying reducer refusals, and the DecideAnswerTag JSON
  # form {"<Variant>": value} (the {"Ok": ...} sum-type precedent).
  use ExUnit.Case, async: true

  alias HtdServer.Oracle.{Job, Wire}

  @token String.duplicate("ab", 32)

  defp noul_job do
    %Job{
      digest: "d" <> String.duplicate("0", 63),
      question_kind: "noul",
      instructions: "fight or flee",
      options: [],
      min: 0.0,
      max: 0.0,
      state: "hp:0.5",
      module_id: 3,
      node_id: "n1"
    }
  end

  test "claim_body is the positional-arg array" do
    assert Wire.claim_body(@token) == ~s(["#{@token}"])
  end

  test "pending_body is [token, limit], clamped to the module's [1, 128]" do
    assert Wire.pending_body(@token, 10) == ~s(["#{@token}",10])
    assert Wire.pending_body(@token, 0) == ~s(["#{@token}",1])
    assert Wire.pending_body(@token, 999) == ~s(["#{@token}",128])
  end

  test "submit_body is [token, digest, answer, source, model] with the tag JSON form" do
    assert Wire.submit_body(@token, "dg", {:Bool, true}, "jev", "jev-1.14.0") ==
             ~s(["#{@token}","dg",{"Bool":true},"jev","jev-1.14.0"])

    assert Wire.submit_body(@token, "dg", {:Index, 2}, "fallback", "") ==
             ~s(["#{@token}","dg",{"Index":2},"fallback",""])

    assert Wire.submit_body(@token, "dg", {:Num, 2.05}, "jev", "jev-1.14.0") =~ ~s({"Num":2.05})
  end

  test "decode_result reads procedure Results and reducer acks" do
    assert Wire.decode_result(200, ~s({"Ok":"claimed"})) == {:ok, "claimed"}
    assert Wire.decode_result(200, ~s({"Ok":[{"digest":"d"}]})) == {:ok, [%{"digest" => "d"}]}
    assert Wire.decode_result(200, ~s({"Err":"E_BAD_TOKEN: no"})) == {:error, "E_BAD_TOKEN: no"}
    assert Wire.decode_result(200, "") == {:ok, :ack}
  end

  test "decode_result extracts E_* codes from error responses" do
    assert Wire.decode_result(500, "E_ANSWERED: request already answered") ==
             {:error, "E_ANSWERED"}

    assert Wire.decode_result(500, ~s({"error":"boom"})) == {:error, "E_HTTP_500"}
  end

  test "decode_jobs builds jobs and skips malformed rows" do
    good = %{
      "digest" => "dg",
      "question_kind" => "score",
      "instructions" => "rate the threat",
      "options" => [],
      "min" => 1,
      "max" => 10,
      "state" => "hp:0.2",
      "module_id" => 1,
      "node_id" => "n9"
    }

    assert Wire.decode_jobs([good, %{"digest" => "x"}]) ==
             {:ok,
              [
                %Job{
                  digest: "dg",
                  question_kind: "score",
                  instructions: "rate the threat",
                  options: [],
                  min: 1.0,
                  max: 10.0,
                  state: "hp:0.2",
                  module_id: 1,
                  node_id: "n9"
                }
              ]}

    assert Wire.decode_jobs("nope") == {:error, :bad_shape}
    assert {:ok, []} = Wire.decode_jobs([])
    assert {:ok, [job]} = Wire.decode_jobs([noul_job_row()])
    assert job.question_kind == "noul"
    assert job.node_id == "n2"
  end

  defp noul_job_row do
    %{
      "digest" => "dg2",
      "question_kind" => "noul",
      "state" => "ammo:0",
      "instructions" => "shoot?",
      "options" => [],
      "min" => 0,
      "max" => 0,
      "module_id" => 7,
      "node_id" => "n2"
    }
  end

  test "refusal_code is the E_* prefix or a stable class word" do
    assert Wire.refusal_code("E_BAD_TOKEN: token does not match") == "E_BAD_TOKEN"
    assert Wire.refusal_code("plain words") == "unstructured"
    assert Wire.refusal_code(nil) == "unknown"
  end

  test "fallback_answer mirrors the module's frame-timeout draws" do
    assert {:Bool, bit} = Wire.fallback_answer(noul_job())
    assert is_boolean(bit)

    choice = %Job{question_kind: "choice", options: ["hold", "sally"], min: 0.0, max: 0.0}
    assert {:Index, index} = Wire.fallback_answer(choice)
    assert index in 0..1

    empty = %Job{question_kind: "choice", options: [], min: 0.0, max: 0.0}
    assert Wire.fallback_answer(empty) == {:Index, 0}

    score = %Job{question_kind: "score", min: 1.0, max: 10.0}
    assert {:Num, v} = Wire.fallback_answer(score)
    assert v >= 1.0 and v <= 10.0
  end
end
