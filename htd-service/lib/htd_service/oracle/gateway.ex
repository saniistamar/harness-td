defmodule HtdService.Oracle.Gateway do
  @moduledoc """
  TypeSafe gateway codecs — the request/response shapes probed LIVE from the
  sprite (conductor steer, 2026-11-26): one POST to `{gateway_url}`,
  Content-Type application/json, NO auth header (the gateway attaches the key
  for sprite-identified egress).

  Request:

      {"model": "<requested model>",
       "state": "<job state string>",
       "questions": {"<digest>": {per-kind question object}}}

  Per kind the question object carries exactly:
    - noul:   {type, instructions}
    - choice: {type, instructions, options (STRINGIFIED list), criteria (object)}
    - score:  {type, instructions, min, max, criteria (array of level names)}

  Response: `{"model": ..., "answers": {"<digest>": {...}}, "usage": {...}}`
  where an answer is `{type, noul: p}` / `{type, choice: "<option>", ...}` /
  `{type, score: f}`. Mapping to `submit_answer`: noul p → Bool(p >= 0.5);
  choice string → option index by exact match (no match → fallback path, the
  string is logged); score → Num. The answer row's `model` records the
  RESPONSE's model string (D8 drift visibility), never the requested one.
  confidence / probabilities / legend are dropped; usage counters ride back
  for a debug-only log line.

  This module is the seam: the runner touches no gateway JSON itself.
  """

  alias HtdService.Oracle.Job

  @default_retry_after_ms 2_000
  @retry_after_cap_ms 30_000

  # The score legend levels — the connector's default scale vocabulary
  # (conductor steer example: min 1, max 10 → these four levels).
  @score_criteria ["negligible", "minor", "serious", "critical"]

  @type outcome ::
          {:ok, Job.answer(), String.t(), map() | nil}
          | {:retry, non_neg_integer()}
          | {:fallback, term()}

  @doc "Encode the gateway request for one job (one digest in `questions`)."
  @spec request_body(Job.t(), String.t()) :: binary()
  def request_body(%Job{} = job, model) do
    Jason.encode!(%{
      "model" => model,
      "state" => job.state,
      "questions" => %{job.digest => question(job)}
    })
  end

  defp question(%Job{question_kind: "noul"} = job) do
    %{"type" => "noul", "instructions" => job.instructions}
  end

  defp question(%Job{question_kind: "choice"} = job) do
    %{
      "type" => "choice",
      "instructions" => job.instructions,
      # The connector wants the options as a stringified list plus a
      # per-option criteria object. The queue payload carries no per-option
      # descriptions, so the node's instructions stand in for every option.
      "options" => "[" <> Enum.join(job.options, ", ") <> "]",
      "criteria" => Map.new(job.options, fn option -> {option, job.instructions} end)
    }
  end

  defp question(%Job{question_kind: "score"} = job) do
    %{
      "type" => "score",
      "instructions" => job.instructions,
      "min" => job.min,
      "max" => job.max,
      "criteria" => @score_criteria
    }
  end

  @doc """
  Turn a gateway response into a runner outcome. `attempt` counts completed
  retries for this job and feeds the progressive default when a 429/529
  carries no usable retry-after (2s, 4s, 8s … cap 30s).
  """
  @spec parse_response(
          Job.t(),
          String.t(),
          non_neg_integer(),
          pos_integer(),
          [
            {binary(), binary()}
          ],
          binary()
        ) :: outcome()
  def parse_response(_job, _requested_model, attempt, status, headers, _body)
      when status in [429, 529] do
    {:retry, retry_after_ms(headers, attempt)}
  end

  def parse_response(%Job{} = job, requested_model, _attempt, status, _headers, body)
      when status in 200..299 do
    case Jason.decode(body) do
      {:ok, %{"answers" => answers} = decoded} when is_map(answers) ->
        case Map.fetch(answers, job.digest) do
          {:ok, answer} ->
            map_answer(
              job,
              requested_model,
              decoded["model"],
              decoded_usage(decoded["usage"]),
              answer
            )

          :error ->
            {:fallback, :missing_answer}
        end

      {:ok, _} ->
        {:fallback, :bad_response_shape}

      {:error, _} ->
        {:fallback, :bad_response_json}
    end
  end

  def parse_response(_job, _model, _attempt, status, _headers, _body) do
    {:fallback, {:http_status, status}}
  end

  # The answer's `type` must name the kind the digest was asked as.
  defp map_answer(
         %Job{question_kind: kind} = job,
         requested,
         response_model,
         usage,
         %{
           "type" => kind
         } = answer
       ) do
    case answer_value(job, answer) do
      {:ok, value} ->
        {:ok, value, model_string(response_model, requested), usage}

      {:unknown_choice, text} ->
        {:fallback, {:unknown_choice, text}}

      :bad_answer ->
        {:fallback, :bad_answer}
    end
  end

  defp map_answer(_job, _requested, _response_model, _usage, _answer),
    do: {:fallback, :bad_answer_shape}

  defp answer_value(%Job{question_kind: "noul"}, %{"noul" => p})
       when is_number(p) and p >= 0.0 and p <= 1.0,
       do: {:ok, {:Bool, p >= 0.5}}

  defp answer_value(%Job{question_kind: "choice"} = job, %{"choice" => text})
       when is_binary(text) do
    case Enum.find_index(job.options, &(&1 == text)) do
      nil -> {:unknown_choice, text}
      index -> {:ok, {:Index, index}}
    end
  end

  defp answer_value(%Job{question_kind: "score"}, %{"score" => v}) when is_number(v),
    do: {:ok, {:Num, v * 1.0}}

  defp answer_value(_job, _answer), do: :bad_answer

  defp decoded_usage(%{"input_tokens" => i, "output_tokens" => o})
       when is_number(i) and is_number(o),
       do: %{"input_tokens" => i, "output_tokens" => o}

  defp decoded_usage(_), do: nil

  # The RESPONSE model string is the drift-visible fact (D8); the requested
  # model is only the fallback when the response omits it.
  defp model_string(response_model, _requested)
       when is_binary(response_model) and response_model != "",
       do: response_model

  defp model_string(_response_model, requested), do: requested

  defp retry_after_ms(headers, attempt) do
    case header(headers, "retry-after") do
      nil ->
        default_retry_after(attempt)

      value ->
        case Integer.parse(value) do
          {seconds, _} -> min(max(seconds, 0) * 1000, @retry_after_cap_ms)
          :error -> default_retry_after(attempt)
        end
    end
  end

  defp default_retry_after(attempt) do
    Enum.reduce(1..max(attempt, 0)//1, @default_retry_after_ms, fn _, ms ->
      min(ms * 2, @retry_after_cap_ms)
    end)
  end

  defp header(headers, name) do
    case Enum.find(headers, fn {k, _} -> String.downcase(k) == name end) do
      {_, value} -> value
      nil -> nil
    end
  end
end
