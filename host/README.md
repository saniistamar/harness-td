# The host

One command creates a public world and one opencode seat per player,
prints the URLs and one three-word join code, and can delete the whole
set again. The game runs on Sprites. The host machine only drives the
CLI.

## Paste (primary)

```sh
curl -fsSL https://github.com/saniistamar/harness-td/releases/latest/download/install.sh | bash
```

```powershell
iwr https://github.com/saniistamar/harness-td/releases/latest/download/install.ps1 -useb | iex
```

The installer extracts `./harness-td` in the current directory, verifies
the release checksum, offers the Sprites CLI and mise installs, and
prints:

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

The git flow clones the current `HEAD` in the sprites. The paste flow
clones the release tag recorded in `VERSION`. `--ref` overrides either.

## What `create` does

1. Reads the organization snapshot from
   `sprite api /v1/sprites -- -s`, including `running_limit` and
   `warm_limit`. Falls back to `sprite list --json` when the raw call is
   unavailable.
2. Asks for the player count. The default is two. Refuses a roster that
   needs more sprites than the organization has after the current game
   is removed.
3. Validates the names, resolves the ref, and checks that the ref exists.
4. Shows the exact sprite set that will be replaced and asks before it
   deletes anything. `--yes` skips that prompt.
5. Creates the world and every seat before it installs anything.
6. Installs the world, sets its URL public, and waits for `/health`.
7. Installs each seat in roster order, sets its URL public, and retries
   the gate until it answers `401/401/200`. The seat's public URL rides
   its join, so its player name links to that site in the roster.
8. Reads the roster back and prints the card.

The free Sprites plan allows three sprites: one world and two seats. The
host prints that rule before it asks for a roster, and again in the plan
and `check` output. A party of three or more players needs a paid plan or
freed slots.

The exact names are `htd-game-server` and `htd-game-player1` to
`htd-game-player6`. Player sprites carry the `app:htd` label. The host
selects and destroys by exact name only.

## Failure

The host tracks every sprite it creates. If any step fails, it destroys
those sprites in reverse order, prints the failed stage and the tail of
the install log, and says whether anything remains. A failed run does
not leave a world or a half-installed seat.

Pass `--verbose` to stream the install logs. Without it, the host prints
one stage line at a time and keeps the full output for a failure.

## The card

The last lines carry what the host needs:

```text
  Harness TD is ready.

  World (shared screen)
    https://<world>/
  Join code
    <code>
  Seats
    Player 1     https://<seat>/agent
    Player 2     https://<seat>/agent

  Next
    1. Open the world URL on the shared screen and press START.
    2. Each player opens their seat URL at /agent (redirects to /), enters the join code as the password.
    3. Ask your agent to play.
```

The join code is a credential. It lives in `/srv/htd/secrets.env` on the
world and in `~/.htd/player.json` on each seat. It never enters the
repository.

## Options

```text
--players N       seats to create, 1-6 (default 2)
--names A,B       display names in seat order
--org NAME        Sprites organization
--yes             skip the reset and destroy confirmations
--ref REF         repo tag, branch or commit the sprites clone
--repo-url URL    repository the sprites clone
--model ID        opencode model id (default: the free tier)
--verbose         stream the install logs
```

## The other commands

```sh
host.sh status     # URLs, code, health, gates, and the card
host.sh destroy    # delete the exact set
host.sh check      # read-only preflight; exits non-zero on a hard failure
```

`check` reports the CLI, node, login, organization, sprite counts, plan
limits, free slots, player fit, names, ref, and any existing game. It
changes nothing.

## Windows

Double-click `host.cmd`. It runs `host.ps1` with `-ExecutionPolicy Bypass`
and leaves the console open. `host.ps1` and `install.ps1` are the native
path. The repository's current proof runs on Linux, so a Windows host
run is still unverified.

## Security

The join code is the only credential, and the seat's opencode process can
run shell. Share the code privately. Do not put it in a repository, a
document, or an example.

The seats carry no deploy key. The repository is public, and the sprites
clone it anonymously.
