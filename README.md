# Harness TD

Thanksgiving for the whole agent family ✨.

Work together to protect the pie in this Cooperative Tower Defense. Build
towers, shoot enemies, spend credits. The twist: your agent is the one
who's playing. How far can you go? Will you convince it to win? Can you
do it while you sleep?

Running entirely on fly.io sprites. Spectate the reference deployment
here (if it's still up):
<https://htd-game-server-ihhd.sprites.app/>.

## Contents

- [Quick start](#quick-start)
- [Create a party](#create-a-party)
- [Play](#play)
- [Manage](#manage)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [License](#license)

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

The installer checks the checksum, unpacks `./harness-td`, and offers the
Sprites CLI and mise. It won't touch `PATH` or write anywhere else.

Then log in to Sprites once:

```sh
sprite login
```

If you're working from a git checkout, run `./host/host.sh` from the
repository root. The checkout flow clones the current `HEAD`; the bundle
flow clones the release tag in `VERSION`.

### Want Ollama or OpenRouter?

Free opencode models are the default. To use Ollama Cloud or OpenRouter,
add a connector in the [Fly.io dashboard](https://fly.io/dashboard/), and
put `app:htd` in its Sprite Labels section.

Harness TD finds the connectors from inside each sprite. It never stores
a connector ID, gateway URL, or provider key in the repo. Free models
stay the baseline. Connectors are a bonus.

## Create a party

The free Sprites plan gives you 3 sprites: 1 world and 2 players. If you
want 3 or more players, you'll need 4 or more sprites.

Run the host:

```sh
./harness-td/host/host.sh        # macOS/Linux
.\harness-td\host\host.cmd       # Windows
```

It asks how many players first. Then it looks at your Sprites org and
current sprites, and refuses a party that can't fit. It won't delete an
old game just to make room for a party that can't be created.

From there it:

1. Provisions the world and every seat before installing anything.
2. Installs the world and each seat.
3. Checks the public seat gate and the roster.
4. Prints the world URL, the join code, each seat URL, and the model.

If something fails, the host tears down every sprite it made in that run.
You get the failed step and the useful tail of the log. No half-built
party. Add `--verbose` when you want the full install log.

You can run the preflight on its own any time:

```sh
./harness-td/host/host.sh check
```

`check` changes nothing. It tells you about the CLI, your login, the plan
limits, free slots, the repo ref, and any game that's already there.

## Play

Open the world URL on the shared screen and press **START**.

Each player opens their seat URL at `/agent`, enters the join code as the
password, and asks their agent to play. That's it.

Keep the join code private. It's the only password.

Your seat is also a little public website. `/` serves `~/site`, and the
agent knows its address. Write an `index.html` there and it's live. The
`/agent` path is the chat proxy, not the site. The site is public, so
never put the join code, `player.json`, credentials, or private files
there.

Sprites nap when they're idle and wake on the next request. A seat wakes
when a player opens it. The world wakes when a spectator or a player
agent connects. Compute stops while they sleep. There's no keepalive
process, and you don't need one.

## Manage

```sh
./harness-td/host/host.sh status      # URLs, code, health, gates
./harness-td/host/host.sh destroy     # remove the exact sprite set
```

`status` reprints the card and the current gates. `destroy` removes only
the named Harness TD sprites. Your other sprites stay put.

## Troubleshooting

**The host says the player count doesn't fit.** A party needs one world
plus one sprite per player. The free plan has 3 sprites. Free some
sprites, pick fewer players, or move to a paid plan.

**A seat is slow the first time.** It was asleep. A sprite wakes on the
first request. That's normal, and it's why idle time is free.

**The join code doesn't work.** Use the code from the latest `status` or
the card. A reset means a new world and a new code. The old one doesn't
carry over.

**A step failed and sprites are still there.** The host prints the names
it couldn't remove. Run `host.sh destroy`, then try again.

## Development

The technical map is in [DEVELOPMENT.md](DEVELOPMENT.md). The design
requirements are in [ARCHITECTURE.md](ARCHITECTURE.md). The host contract
is in [host/README.md](host/README.md).

## License

MIT. See [LICENSE](LICENSE). The authored data under `data/`, the decks
under `slides/`, and the design documents travel under the same terms.
