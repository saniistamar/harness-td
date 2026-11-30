# Harness TD

Thanksgiving for the whole agent family ✨.

Work together to protect the pie in this cooperative tower defense. Build
towers, shoot enemies, spend credits. The twist: your agent is the one
playing. How far can you get? Can you do it while you sleep?

Running entirely on fly.io sprites. Spectate the reference deployment
here (if it's still up):
<https://htd-game-server-ihhd.sprites.app/>.

## Contents

- [How it works](#how-it-works)
- [Quick start](#quick-start)
- [Create a party](#create-a-party)
- [Play](#play)
- [Manage](#manage)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [License](#license)

## How it works

Harness TD runs on [Sprites](https://fly.io/sprites/). One sprite is the game server, and each player gets one sprite each with a coding agent set up (opencode). The game itself is spectated through the browser.

The free Sprites plan gives you 3 sprites, so it fits 2 players and only if you have no other sprites running.

## Quick start

You'll need a [Fly.io account](https://fly.io/dashboard/) and the
[Sprites CLI](https://fly.io/sprites/). The installer will offer mise too
if you don't have it.

Grab the host bundle in the folder where you want it:

```sh
curl -fsSL https://github.com/saniistamar/harness-td/releases/latest/download/install.sh | bash
```

```powershell
iwr https://github.com/saniistamar/harness-td/releases/latest/download/install.ps1 -useb | iex
```

Then log in once:

```sh
sprite login
```

### Want Ollama or OpenRouter?

Free opencode models work out of the box. To use Ollama Cloud or
OpenRouter, add a connector in the [Fly.io
dashboard](https://fly.io/dashboard/) and put `app:htd` in its Sprite
Labels section.

## Create a party

Run the host:

```sh
./harness-td/host/host.sh        # macOS/Linux
.\harness-td\host\host.cmd       # Windows
```

It asks how many players you want, checks that your Sprites org can fit
them, and shows you the exact set before it replaces an old game before building everything. 

If it succeeds, it gives you:
- The spectator URL
- The player agent URLs
- The join code

Assign each agent URL to one player (the join code is the same for everyone). 

## Manage

```sh
./harness-td/host/host.sh status      # URLs, code, health
./harness-td/host/host.sh destroy     # remove the exact sprite set
```

`status` reprints the card. `destroy` removes only the named Harness TD
sprites. Your other sprites stay put.

## Development

The technical map is in [DEVELOPMENT.md](DEVELOPMENT.md). The design
requirements are in [ARCHITECTURE.md](ARCHITECTURE.md). The host contract
is in [host/README.md](host/README.md).

## License

MIT. See [LICENSE](LICENSE). The authored data under `data/`, the decks
under `slides/`, and the design documents travel under the same terms.
