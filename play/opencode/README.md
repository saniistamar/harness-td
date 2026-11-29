# The opencode seat

One player is one coding agent. The host creates one player sprite per
seat and runs this installer on it. The player opens the seat URL, enters
the join code as the password, and types `/play`.

The installer assumes the repo is already cloned at `~/repo` and the join
code is in `HTD_JOIN_CODE`:

```sh
HTD_JOIN_CODE=<code> bash ~/repo/play/opencode/install.sh \
  --world-url https://<world>/stdb/ --name "Player 1"
```

It calls `play/setup.sh` (the door, the workspace, the player identity),
installs opencode 2.4.2, writes the `/play` command and the seat config,
creates the `opencode` service on :8080 with the join code as its basic
auth password, and pre-creates a workspace session. The last line proves
the gate: `no-auth=401 wrong=401 right=200`.

The model is opencode's free tier (`opencode/deepseek-v4.1-flash-free`);
no model key is stored. The optional `sprite-ollama` provider in
`opencode.jsonc` is a connector path, unused by default.

The join code is the only credential. It is not committed; `player.json`
holds it on the seat and is gitignored by `play/init.ts`.
