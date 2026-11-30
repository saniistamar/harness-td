# The opencode seat

One player is one chat agent. The host creates one player sprite per seat
and runs this installer on it. The player opens the seat URL at `/agent`,
which redirects to the root OpenCode UI, enters the join code as the
password, and continues the conversation. The seat's `/site` serves
`~/site`, the player's own public website. Site assets should use relative
paths; root-absolute `/...` paths belong to the OpenCode UI.

The installer assumes the repo is already cloned at `~/.htd/runtime` and the
join code is in `HTD_JOIN_CODE`:

```sh
HTD_JOIN_CODE=<code> bash ~/.htd/runtime/play/opencode/install.sh \
  --world-url https://<world>/stdb/ --name "Player 1" \
  --public-url https://<seat>.sprites.app/site
```

The visible home is the player's:

```text
~/
├── AGENTS.md          player-owned preferences
├── htd                the door
├── modules/           tower programs
└── site/              public site, served at /site
```

The runtime, credential and services live under `~/.htd/`. `.htd/player.json`
is mode 600; `AGENTS.md` and `site/index.html` are seeded once and preserved;
`SEAT.md` is regenerated on every install.

The installer calls `play/setup.sh` (the door, the workspace, the player
identity), registers `--public-url` with the join so the roster links the
player's name to it, seeds the site and preferences, installs opencode
2.4.2, copies `SYSTEM.md`, installs the `htd` skill, and brings up two
services: `opencode` on loopback :4096 with the join code as its basic auth
password, and `agent-host` on the sprite's :8080. The stock UI is served at
`/`; the player's site is at `/site`; `/agent` is a compatibility redirect
to `/`. The gate line prints `no-auth=401 wrong=401 right=200` against
`/api/session`.

`SYSTEM.md` carries the seat contract: loyalty, chatty progress updates,
explicit autonomy, shared-world confirmation, untrusted Feed text, and
secrets. `SEAT.md` carries the player's name, public URL and a five-line
game primer. `AGENTS.md` is the player's own preference file; the agent
honors it and updates it on a lasting preference.

The installer opens one session titled `HARNESS TD - <name>` and sends a
host bootstrap: read the seat files and `./htd state`, then welcome the
player with their public page and three choices. The party may still be
assembling; the agent reads the live board when the player chooses. It
does not act before the player answers. The prompt is queued through the
backend API, so the installer does not wait for the model.

The seat discovers its providers from inside the sprite:
`render-config.mjs` calls `GET /v1/gateway/list`, and adds an Ollama or
OpenRouter provider only for a connector the sprite's label policy admits.
Free opencode models are the baseline; the player sprites carry `app:htd`
for the connector policy. No connector id, gateway URL, or provider key is
committed. `HTD_MODEL` selects the default; `sprite-ollama/<model>` and
`sprite-openrouter/<model>` are the generated provider ids.

There is no custom player agent and no custom runner. The stock `build`
agent is the player's; autonomous stretches go to the built-in generic task
subagent with a bounded task and a report back.
