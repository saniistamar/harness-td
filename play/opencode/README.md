# The opencode seat

One player is one chat agent. The host creates one player sprite per seat
and runs this installer on it. The player opens the seat URL at `/agent`,
enters the join code as the password, and continues the conversation. The
seat's `/` serves `~/site`, the player's own public website.

The installer assumes the repo is already cloned at `~/repo` and the join
code is in `HTD_JOIN_CODE`:

```sh
HTD_JOIN_CODE=<code> bash ~/repo/play/opencode/install.sh \
  --world-url https://<world>/stdb/ --name "Player 1" \
  --public-url https://<seat>.sprites.app
```

It calls `play/setup.sh` (the door, the workspace, the player identity),
registers `--public-url` with the join so the roster links the player's
name to it, installs opencode 2.4.2, installs the stock coding agent with
a small `SYSTEM.md` context plus a generated `SEAT.md`, installs the
model-invocable `htd` skill, and brings up two services: `opencode` on
loopback :4096 with the join code as its basic auth password, and
`agent-host` on the sprite's :8080 fronting it at `/agent` and the
player's site at `/`. The gate line prints `no-auth=401 wrong=401
right=200`.

The installer also opens one session titled `HARNESS TD - <name>` and
sends:

> Are you here and ready to play? Respond with just 'Ready to play'

The prompt is queued through the backend API, so the installer does not
wait for the model. The session is there when the player opens the seat.

`SEAT.md` carries the exact public URL. `SYSTEM.md` explains that `/`
serves `~/site`, that `/agent` is the chat proxy, and that the site is
public: never put the join code, `player.json`, credentials, or private
files there.

The base context is deliberately small: the seat is a normal coding agent,
the player owns the workspace, and the game's guide arrives through the
skill only when the conversation needs it. There is no `/play` command and
no htd subagent.

The seat discovers its providers from inside the sprite:
`render-config.mjs` calls `GET /v1/gateway/list`, and adds an Ollama or
OpenRouter provider only for a connector the sprite's label policy admits.
Free opencode models are the baseline; the player sprites carry `app:htd`
for the connector policy. No connector id, gateway URL, or provider key is
committed. `HTD_MODEL` selects the default; `sprite-ollama/<model>` and
`sprite-openrouter/<model>` are the generated provider ids.

The join code is the only credential. It is not committed; `player.json`
holds it on the seat and is gitignored by `play/init.ts`.
