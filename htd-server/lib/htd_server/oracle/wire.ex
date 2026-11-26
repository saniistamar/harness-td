defmodule HtdServer.Oracle.Wire do
  @moduledoc """
  Codecs for the module's `/call` surface — the landed contract in
  htd-spacetime/src/oracle.rs (006 P4). The request body is the JSON ARRAY
  of positional args; procedure answers ride HTTP 200 as `{"Ok": ...}` /
  `{"Err": "E_*: ..."}`; reducer refusals are error responses carrying the
  `E_*` message (an ack carries no value).

  Refusal paths and log lines carry refusal CODES and digests only — the
  raw token is a plaintext argument on every privileged call, so it never
  appears in a message, a raised error, or a log line.
  """

  alias HtdServer.Oracle.Job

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
  # exact arg order. The answer is the DecideAnswerTag JSON form: a sum
  # type rides as {"<Variant>": value} (the {"Ok": ...} Result precedent).
  @spec submit_body(String.t(), String.t(), Job.answer(), String.t(), String.t()) :: binary()
  def submit_body(token, digest, {tag, value}, source, model) do
    Jason.encode!([token, digest, %{Atom.to_string(tag) => value}, source, model])
  end

  @doc """
  Decode one `/call` response. `{:ok, value}` is a procedure return value
  (or `:ack` for a reducer's value-less 200); `{:error, message}` is a
  refusal — an `{"Err": ...}` body, or the `E_*` code extracted from an
  error response.
  """
  @spec decode_result(pos_integer(), binary()) :: {:ok, term() | :ack} | {:error, String.t()}
  def decode_result(status, body) when status in 200..299 do
    case Jason.decode(body) do
      {:ok, %{"Ok" => value}} -> {:ok, value}
      {:ok, %{"Err" => message}} when is_binary(message) -> {:error, message}
      {:ok, _other} -> {:ok, :ack}
      {:error, _} -> {:ok, :ack}
    end
  end

  def decode_result(status, body) do
    case Jason.decode(body) do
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
