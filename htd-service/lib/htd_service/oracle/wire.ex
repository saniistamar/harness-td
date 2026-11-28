defmodule HtdService.Oracle.Wire do
  @moduledoc """
  Codecs for the module's `/call` surface — the landed contract in
  htd-spacetime/src/oracle.rs (006 P4). The request body is the JSON ARRAY
  of positional args; procedure answers ride HTTP 200 as the probed sum
  form `[0, payload]` / `[1, "E_*: ..."]` (v2.16.3, 2026-11-26), with the
  older `{"Ok": ...}` / `{"Err": "E_*: ..."}` map form still tolerated;
  reducer refusals are error responses carrying the `E_*` message (an ack
  carries no value).

  Refusal paths and log lines carry refusal CODES and digests only — the
  raw token is a plaintext argument on every privileged call, so it never
  appears in a message, a raised error, or a log line.
  """

  alias HtdService.Oracle.Job

  @max_jobs_per_drain 128

  # claim_system(token) — oracle.rs:99
  @spec claim_body(String.t()) :: binary()
  def claim_body(token), do: Jason.encode!([token])

  # pending_jobs(token, limit) — oracle.rs:119; the module clamps to
  # [1, 128] (MAX_JOBS_PER_DRAIN), the runner clamps to the same floor.
  @spec pending_body(String.t(), pos_integer()) :: binary()
  def pending_body(token, limit) do
    limit = limit |> max(1) |> min(@max_jobs_per_drain)
    Jason.encode!([token, limit])
  end

  # submit_answer(token, digest, answer, source, model) — oracle.rs:157,
  # exact arg order. The answer is the DecideAnswerTag JSON form: probed
  # live on the deployed sprite (2026-11-26) — a tagged sum rides as
  # {"bool": true} / {"index": n} / {"num": f} (LOWERCASE variant keys;
  # the capitalized form 400s "unknown variant"), unlike the Result sum
  # on procedure returns, which rides as [0, v].
  @spec submit_body(String.t(), String.t(), Job.answer(), String.t(), String.t()) :: binary()
  def submit_body(token, digest, {tag, value}, source, model) do
    Jason.encode!([
      token,
      digest,
      %{tag |> Atom.to_string() |> to_snake_case() => value},
      source,
      model
    ])
  end

  @doc """
  Decode one `/call` response. `{:ok, value}` is a procedure return value
  (or `:ack` for a reducer's value-less 200); `{:error, message}` is a
  refusal — the live `[1, ...]` sum form, or the `E_*` code extracted from
  an error response. Unrecognised success bodies FAIL CLOSED (P7 volley):
  a submit that did not record must not read as success.
  """
  @spec decode_result(pos_integer(), binary()) :: {:ok, term() | :ack} | {:error, String.t()}
  def decode_result(status, body) when status in 200..299 do
    # A bare, empty 200 is the landed reducer commit ack (client-api
    # reducer_outcome_response) — never a value.
    if String.trim(body) == "" do
      {:ok, :ack}
    else
      case Jason.decode(body) do
        # The live sum form (probed v2.16.3, 2026-11-26): a 2-array with a
        # numeric variant tag — 0 = Ok, 1 = Err. A nil payload is the
        # possible reducer ack shape; treat it as ack, never as a value:
        # the runner's submit matches {:ok, :ack} only.
        {:ok, [0, nil]} -> {:ok, :ack}
        {:ok, [0, value]} -> {:ok, value}
        {:ok, [1, message]} when is_binary(message) -> {:error, message}
        {:ok, nil} -> {:ok, :ack}
        {:ok, _other} -> {:error, "E_BAD_RESPONSE_SHAPE: unrecognised success body"}
        {:error, _} -> {:error, "E_BAD_RESPONSE_SHAPE: success body is not JSON"}
      end
    end
  end

  def decode_result(status, body) do
    case Jason.decode(body) do
      {:ok, [1, message]} when is_binary(message) ->
        {:error, message}

      {:ok, %{"Err" => message}} when is_binary(message) ->
        {:error, message}

      _ ->
        case Regex.run(~r/E_[A-Z0-9_]+/, body || "") do
          [code] -> {:error, code}
          _ -> {:error, "E_HTTP_#{status}"}
        end
    end
  end

  @doc """
  Decode a `pending_jobs` return value into jobs. Rows missing required
  fields (digest / kind / state) are skipped silently — no per-row log line;
  the drain logs only the decoded count. Their recovery belongs to the
  module's own TTL and frame timeout (006 R7).
  """
  @spec decode_jobs(term()) :: {:ok, [Job.t()]} | {:error, :bad_shape}
  def decode_jobs(jobs) when is_list(jobs) do
    decoded = Enum.flat_map(jobs, fn row -> decode_job(row) end)
    {:ok, decoded}
  end

  def decode_jobs(_other), do: {:error, :bad_shape}

  defp decode_job(
         [
           digest,
           kind,
           instructions,
           options,
           min,
           max,
           state,
           module_id,
           node_id
         ]
       )
       when is_binary(digest) and is_binary(state) and is_binary(instructions) and
              is_list(options) and kind in ["noul", "choice", "score"] do
    [
      %Job{
        digest: digest,
        question_kind: kind,
        state: state,
        instructions: instructions,
        options: options,
        min: to_float(min),
        max: to_float(max),
        module_id: module_id,
        node_id: node_id || ""
      }
    ]
  end

  # Tolerated alternative: the named-object form the fake stack used to
  # emit before the live probe (kept so a server-side serializer change
  # degrades loudly in logs, not silently).
  defp decode_job(%{"digest" => digest, "question_kind" => kind, "state" => state} = row)
       when is_binary(digest) and is_binary(state) and kind in ["noul", "choice", "score"] do
    [
      %Job{
        digest: digest,
        question_kind: kind,
        state: state,
        instructions: row["instructions"] || "",
        options: row["options"] || [],
        min: to_float(row["min"]),
        max: to_float(row["max"]),
        module_id: row["module_id"],
        node_id: row["node_id"] || ""
      }
    ]
  end

  defp decode_job(_row), do: []

  defp to_float(n) when is_number(n), do: n * 1.0
  defp to_float(_), do: 0.0

  # The DecideAnswerTag wire form is the snake_case variant name
  # ({"bool": …}/{"index": …}/{"num": …}) — serde names multi-word
  # variants snake_case, so "MultiIndex" must become "multi_index".
  defp to_snake_case(name) do
    name
    |> String.replace(~r/([a-z0-9])([A-Z])/, "\\1_\\2")
    |> String.downcase()
  end

  @doc """
  The refusal code of an error message — the `E_*` prefix only, never the
  full argument-carrying text. Unstructured and transport reasons map to
  stable non-secret class words.
  """
  @spec refusal_code(term()) :: String.t()
  def refusal_code(message) when is_binary(message) do
    case Regex.run(~r/\bE_[A-Z0-9_]+/, message) do
      [code] -> code
      _ -> "unstructured"
    end
  end

  def refusal_code(_other), do: "unknown"

  @doc """
  The runner-side fallback draw (006 D4): mirrors the module's frame-timeout
  draw (htd-spacetime/src/language/interpret.rs decide_fallback) — noul a
  bit, choice a uniform option index, score a uniform point in [min, max].
  The draws come from `:crypto.strong_rand_bytes` (R10: the runner-side
  fallback is a public surface, so the xorshift-class `:rand` is out — the
  module's own fallback rides the hidden stream, this one rides the host's
  CSPRNG).
  """
  @spec fallback_answer(Job.t()) :: Job.answer()
  def fallback_answer(%Job{question_kind: "noul"}), do: {:Bool, uniform() < 0.5}

  def fallback_answer(%Job{question_kind: "choice", options: options}) do
    count = max(length(options), 1)
    {:Index, min(trunc(uniform() * count), count - 1)}
  end

  def fallback_answer(%Job{question_kind: "score", min: min, max: max}) do
    {:Num, min + uniform() * (max - min)}
  end

  # Uniform float in [0, 1): 53 bits of CSPRNG output scaled to a double —
  # the same width the old `:rand.uniform` float exposed, now unpredictable.
  defp uniform do
    <<n::unsigned-integer-size(53), _::size(3)>> = :crypto.strong_rand_bytes(7)
    n / 9_007_199_254_740_992.0
  end
end
