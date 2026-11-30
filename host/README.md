# The host

One command creates a public world and one opencode seat per player, prints
the URLs and one three-word join code, and can delete the whole set again.
The game runs on Sprites; the host machine only drives the CLI.

## Paste (primary)

```sh
curl -fsSL https://github.com/saniistamar/harness-td/releases/latest/download/install.sh | bash
```

```powershell
iwr https://github.com/saniistamar/harness-td/releases/latest/download/install.ps1 -useb | iex
```

The installer extracts `./harness-td` in the current directory, verifies the
release checksum, offers the Sprites CLI and mise installs, and prints:

```text
run: <cwd>/harness-td/host/host.sh        # or host.cmd on Windows
```

Run it. No `~/.local/share`, no `%LOCALAPPDATA%`, no PATH edit by the
installer. If `./harness-td` exists, it asks before replacing it.

## Git checkout

```sh
git clone https://github.com/saniistamar/harness-td.git
cd harness-td
./host/host.sh
```

The git flow clones the current `HEAD` in the sprites; the paste flow clones
the release tag recorded in `VERSION`. `--ref` overrides either.

## What `create` does

- Exact names only: `htd-game-server`, `htd-game-player1` … `htd-game-player6`.
  No suffix. The player sprites carry the `app:htd` label the connector
  access policy requires; the tool still selects and destroys by name.
- `--model ID` sets the seat's opencode model (`sprite-ollama/<model>`,
  `sprite-openrouter/<model>`, or an `opencode/...` free model). Without it
  the seat defaults to the free tier and exposes whatever connectors the
  sprite can see.
- If any of the set exists, it lists them and asks to delete all before
  recreating. That is the reset; there is no in-game reset. `--yes` skips the
  prompt.
- Asks the player count (1–6, default 2) and optional names
  (`--names "Ada,Bo"`).
- Mints a three-word code, creates the world, runs `server.sh`, prints the
  card, then creates the seats in parallel and checks the gate.
- The code lives in `/srv/htd/secrets.env` on the world and in `player.json`
  on each seat. It never enters the repo.

Player steps: open the seat URL at `/agent`, enter the join code as the
password, and continue the conversation. The seat's `/` is the player's own
site directory (`~/site`). Open the world URL on the shared screen and press
START.

## The other commands

```sh
host.sh status     # URLs, code, health and gates
host.sh destroy    # delete the exact set
host.sh check      # read-only preflight
```

## Windows

Double-click `host.cmd`. It runs `host.ps1` with `-ExecutionPolicy Bypass` and
leaves the console open. `host.ps1` and `install.ps1` are the native path; the
repository's current proof runs on Linux, so a Windows host run is still
unverified.

## Security

The join code is the only credential and the seat's opencode process can run
shell. Share the code privately; do not put it in a repository, a doc, or an
example. The seats carry no deploy key; the repo is public and the sprites
clone it anonymously.
