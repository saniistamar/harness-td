# The opencode seat

One player is one chat agent. The host creates one player sprite per seat
and runs this installer on it. The player opens the seat URL, enters the
join code as the password, and continues the conversation that starts with
`Are you ready to play?`.

The installer assumes the repo is already cloned at `~/repo` and the join
code is in `HTD_JOIN_CODE`:

```sh
HTD_JOIN_CODE=<code> bash ~/repo/play/opencode/install.sh \
  --world-url https://<world>/stdb/ --name "Player 1"
```

It calls `play/setup.sh` (the door, the workspace, the player identity),
installs opencode 2.4.2, writes the `player` primary agent and the `htd`
subagent, creates the `opencode` service on :8080 with the join code as its
basic auth password, and seeds one idle session titled
`HARNESS TD - <name>` with the opening message. The gate line prints
`no-auth=401 wrong=401 right=200`.

The primary answers in one or two sentences and sends every htd action to
the `htd` subagent; it has no shell of its own. There is no `/play` command
and no skill. The agent acts only when the player asks, so opening the seat
shows an idle chat instead of a run already in progress.

The seat uses the Sprites Ollama connector
(`sprite-ollama/beam:cloud`); the player sprites carry the `app:htd` label
the connector requires. The provider and both Ollama models are in
`opencode.jsonc`; no separate model key is copied into the seat.

The join code is the only credential. It is not committed; `player.json`
holds it on the seat and is gitignored by `play/init.ts`.
