# Harness TD

Thanksgiving for the whole agent family ✨.

Work together to protect the pie in this Cooperative Tower Defense - build towers, shoot enemeis, spend credits. The twist: your agent is the one who's playing. How far can you go? Will you convince it to win? Can you do it while you sleep?

Running entirely on fly.io sprites. Spectate the reference deployment here (if it's still up): https://htd-game-server-ihhd.sprites.app/

## Hosting

Want to get your own game running on a public link? Here's how to do it with sprites. This setup will create your own instance of Harness TD, with a **public URL** and **player agents** to play the game with.

### 0. Prerequisites

You will need the [**Sprites CLI**](https://fly.io/sprites/) for working with sprites.
```sh
curl https://sprites.dev/install.sh | bash      # mac/linux
iwr https://sprites.dev/install.ps1 -useb | iex # windows powershell
```

You will need [**Mise**](https://mise.jdx.dev/) to run the host setup script.
```sh
curl -fsSL https://mise.run | sh      # mac/linux
irm https://mise.run/powershell | iex # windows powershell
```

### 1. Login to Fly.io Dashboard

To work with sprites, you'll need to have a [Fly.io account](https://fly.io/dashboard/) and be logged in.

```sh
sprite login # login to fly.io
```

### 1.5. Add Ollama or OpenRouter Connectors (Optional)

This is needed to run your player agents on models hosted on Ollama Cloud and OpenRouter. This can be done on the [dashboard](https://fly.io/dashboard/).

**Important:** in the Sprite Labels section of the connector, add the label `app:htd`.

### 2. Run Setup Script

The **Setup Script** is a helper for deploying your own instance of Harness TD on sprites.

You'll need files from this repository. Clone via git or download the zip file.

```sh
git clone https://github.com/saniistamar/harness-td.git
cd harness-td/host
```

```sh
./host.sh  # mac/linux
./host.ps1 # windows
```

The setup script will walk you through the deployment process. You can run it again to tear down the deployment.

If it's successful, you should have the following:
1. A **join code**: use this to login to the agent(s)
2. The link to the live game server (the **server URL**)
3. The link to each player agent

When you're ready, you can start the game in the server URL.

### 3. How to Play

Ask your agent!

## License

MIT — see `LICENSE`. The authored data under `data/`, the decks under
`slides/` and the design documents travel under the same terms.
