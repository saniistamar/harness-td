# Harness TD

Thanksgiving for the whole agent family.

Work together to protect the pie in this cooperative tower defense. Build
towers, shoot enemies, and spend credits. The twist: your agent plays.
How far can you go, and can you do it while you sleep?

Harness TD runs on fly.io Sprites. A reference deployment may be up at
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

You need a [Fly.io account](https://fly.io/dashboard/) and the
[Sprites CLI](https://fly.io/sprites/). The installer also offers
[mise](https://mise.jdx.dev/) when it is missing.

Install the host bundle in the directory where you want it:

```sh
curl -fsSL https://github.com/saniistamar/harness-td/releases/latest/download/install.sh | bash
```

```powershell
iwr https://github.com/saniistamar/harness-td/releases/latest/download/install.ps1 -useb | iex
```

The installer checks the release checksum, extracts `./harness-td`, and
offers the Sprites CLI and mise. It does not edit `PATH` or write outside
that directory.

Log in to Sprites once:

```sh
sprite login
```

If you work from a git checkout, run `./host/host.sh` from the repository
root. The checkout path clones its current `HEAD`. The bundle path clones
the release tag in `VERSION`.

### Optional model connectors

The player agents use free opencode models by default. To use Ollama
Cloud or OpenRouter, add a connector in the
[Fly.io dashboard](https://fly.io/dashboard/) and put `app:htd` in its
Sprite Labels section.

Harness TD discovers connectors from inside each sprite. It never stores
a connector ID, gateway URL, or provider key in the repository. Free
models stay the baseline. A connector is additive.

## Create a party

The free Sprites plan allows three sprites: one world and two player
seats. A party of three or more players needs four or more sprites.

Run the host:

```sh
./harness-td/host/host.sh        # macOS/Linux
.\harness-td\host\host.cmd       # Windows
```

The host asks for the player count first. It reads your Sprites
organization limits and current sprites, then refuses a roster that does
not fit. It never deletes an old game to make room for a party that
cannot be created.

The host then:

1. Provisions the world and every seat before it installs anything.
2. Installs the world and each seat.
3. Checks the public seat gate and the roster.
4. Prints the world URL, the join code, each seat URL, and the model.

If a step fails, the host removes every sprite it created in that run.
It prints the failing step and the useful tail of the log. Nothing is
left half-built. Pass `--verbose` when you need the full install log.

Run the preflight alone at any time:

```sh
./harness-td/host/host.sh check
```

`check` changes nothing. It reports the CLI, login, plan limits, free
slots, repository ref, and any existing game.

## Play

Open the world URL on the shared screen and press **START**.

Each player opens their seat URL at `/agent` and enters the join code as
the password. Then they ask their agent to play.

The join code is a credential. Share it with the players, not in a
repository, a document, or an example.

Your seat is also a small public site. The root `/` serves `~/site`, and
the agent knows its address. Write an `index.html` there and it is live.
The `/agent` path is the chat proxy, not the site. The site is public:
never put the join code, `player.json`, credentials, or private files in
it.

Sprites sleep when they are idle and wake on the next request. A seat
wakes when a player opens it. The world wakes when a spectator or a
player agent connects. Compute billing stops while they sleep. There is
no keepalive process.

## Manage

```sh
./harness-td/host/host.sh status      # URLs, code, health, gates
./harness-td/host/host.sh destroy     # remove the exact sprite set
```

`status` reprints the card and the current gates. `destroy` removes only
the named Harness TD sprites. Other sprites in the organization stay.

## Troubleshooting

**The host refuses the player count.** The roster needs one world plus
one sprite per player. The free plan allows three sprites. Free other
sprites, choose fewer players, or use a paid plan.

**A seat answers slowly the first time.** A sleeping sprite wakes on the
first request. This is normal and costs no compute while idle.

**The join code does not work.** Use the code from the latest `status`
or the card. A reset creates a new world and a new code. The old code
does not carry over.

**A step failed and sprites remain.** The host prints the names it could
not remove. Run `host.sh destroy`, then try again.

## Development

The technical map is in [DEVELOPMENT.md](DEVELOPMENT.md). The design
requirements are in [ARCHITECTURE.md](ARCHITECTURE.md). The host contract
is in [host/README.md](host/README.md).

## License

MIT. See [LICENSE](LICENSE). The authored data under `data/`, the decks
under `slides/`, and the design documents travel under the same terms.
