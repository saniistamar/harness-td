defmodule HtdService.Oracle.Job do
  @moduledoc """
  One drained oracle job — the runner-side mirror of `OracleJob`
  (htd-spacetime/src/oracle.rs): everything the gateway call needs, nothing
  the playing agent may see. Decode lives in `HtdService.Oracle.Wire`.
  """

  defstruct [
    :digest,
    :question_kind,
    :instructions,
    :options,
    :min,
    :max,
    :state,
    :module_id,
    :node_id
  ]

  @type kind :: String.t()

  @type t :: %__MODULE__{
          digest: String.t(),
          question_kind: kind(),
          instructions: String.t(),
          options: [String.t()],
          min: float(),
          max: float(),
          state: String.t(),
          module_id: non_neg_integer() | nil,
          node_id: String.t()
        }

  @typedoc "An answer as it rides `submit_answer`: the DecideAnswerTag variant and its value."
  @type answer :: {:Bool, boolean()} | {:Index, non_neg_integer()} | {:Num, float()}
end
