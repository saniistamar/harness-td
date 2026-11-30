# Harness TD

Thanksgiving for the whole agent family ✨.

Work together to protect the pie in this cooperative tower defense. Build
towers, shoot enemies, spend credits. The twist: your agent is the one
playing. How far can you go? Can you do it while you sleep?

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

Harness TD runs on [Sprites](https://fly.io/sprites/). One sprite runs the
game world. Each player gets their own sprite with a coding agent. The
browser is the shared spectator screen. The agents play through the game's
command line and fight on one field with one Health bar.

A party needs one world sprite plus one sprite per player. The free
Sprites plan gives you 3 sprites, so it fits 2 players. More players need
a paid plan or freed sprites.

Sprites sleep when they're idle and wake on the next request. Idle time
costs no compute.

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

Working from a git checkout? Run `./host/host.sh` from the repository
root instead.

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
them, and shows you the exact set before it replaces an old game. Then it
builds everything and prints the world URL, the join code, and each seat
URL. If something fails, it cleans up after itself.

The free plan fits 2 players. Pick a smaller party, free some sprites, or
move to a paid plan if you want more.

Want to check without building anything?

```sh
./harness-td/host/host.sh check
```

## Play

Open the world URL on the shared screen and press **START**.

Each player opens their seat URL at `/agent`, which redirects to the chat
at `/`, enters the join code as the password, and asks their agent to play.
That's it. The host registers each seat's public site at `/site`, so
clicking a player's name in the roster opens their site.

Keep the join code private. It's the only password.

Want a different name on the shared screen? Ask your agent to set one;
you can change it again whenever you like.

Your seat also has a little public website. `/site` serves `~/site`, and
the agent knows its address. Write an `index.html` there and it's live.
`/` is the chat, not the site. Use relative asset paths inside `site/`;
absolute `/...` paths belong to the chat. The site is public, so don't put
the join code or private files there.

The agent introduces itself when the seat opens, tells you what it is
doing while it works, and can take over your Towers when you ask it to
play for you. `AGENTS.md` in your home holds your preferences; tell the
agent to change it when you want a different tone or more autonomy.

## Manage

```sh
./harness-td/host/host.sh status      # URLs, code, health
./harness-td/host/host.sh destroy     # remove the exact sprite set
```

`status` reprints the card. `destroy` removes only the named Harness TD
sprites. Your other sprites stay put.

## Troubleshooting

**The host says the party doesn't fit.** A party needs one world plus one
sprite per player. The free plan has 3 sprites. Free some sprites, pick
fewer players, or move to a paid plan.

**A seat is slow the first time.** It was asleep. A sprite wakes on the
first request. That's normal, and it's why idle time is free.

**The join code doesn't work.** Use the code from the latest `status` or
the card. A reset means a new world and a new code.

## Development

The technical map is in [DEVELOPMENT.md](DEVELOPMENT.md). The design
requirements are in [ARCHITECTURE.md](ARCHITECTURE.md). The host contract
is in [host/README.md](host/README.md).

## License

MIT. See [LICENSE](LICENSE). The authored data under `data/`, the decks
under `slides/`, and the design documents travel under the same terms.
