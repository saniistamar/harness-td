#!/usr/bin/env bash
# play/opencode/install.sh — compose the opencode seat on a player sprite.
#
# The host clones the repo to ~/.htd/runtime and runs this with the join code
# in the environment. The script builds on play/setup.sh (the door, the
# workspace, the player identity), then adds the agent seat: opencode, the
# seat context, the public site, the service on :8080, and one opening
# session.
#
#   HTD_JOIN_CODE=... bash ~/.htd/runtime/play/opencode/install.sh \
#     --world-url https://<world>/stdb/ --name "Player 1" \
#     --public-url https://<seat>.sprites.app
#
# The repo must already exist at --repo (default ~/.htd/runtime); the host
# clones it. The script never clones and never sees the host's release
# bundle.
set -euo pipefail

usage() {
	printf 'usage: install.sh --world-url <door> --name <name> [--public-url <url>] [--repo <dir>]\n' >&2
	exit 2
}

world_url=''
name=''
public_url=''
repo=''
while [ $# -gt 0 ]; do
	case "$1" in
	--world-url)
		[ $# -ge 2 ] || usage
		world_url=$2
		shift 2
		;;
	--name)
		[ $# -ge 2 ] || usage
		name=$2
		shift 2
		;;
	--public-url)
		[ $# -ge 2 ] || usage
		public_url=${2%/}
		shift 2
		;;
	--repo)
		[ $# -ge 2 ] || usage
		repo=$2
		shift 2
		;;
	-h | --help) usage ;;
	*) usage ;;
	esac
done
[ -n "$world_url" ] || usage
[ -n "$name" ] || usage
repo=${repo:-$HOME/.htd/runtime}
code=${HTD_JOIN_CODE:-}

die() { printf '[seat] FATAL: %s\n' "$*" >&2; exit 1; }
log() { printf '[seat] %s\n' "$*"; }

[ -n "$code" ] || die "HTD_JOIN_CODE is not set"
[[ "$code" =~ ^[a-z]+(-[a-z]+){2}$ || "$code" =~ ^[0-9a-f]{16}$ ]] \
	|| die "the join code is neither three lowercase words nor 16 hex"
[ -f "$repo/play/setup.sh" ] || die "no harness-td checkout at $repo"
[ -d "$repo/.git" ] || die "the checkout at $repo is not a git clone; play/setup.sh needs a remote"

repo_url=$(git -C "$repo" remote get-url origin)
[ -n "$repo_url" ] || die "the checkout at $repo has no origin remote"

cd "$HOME"
log "workspace: $HOME · runtime: $repo"
log "the door and the player identity"
bash "$repo/play/setup.sh" --url "$repo_url" --clone "$repo" --yes \
	--world-url "$world_url" --code "$code" --name "$name" \
	--site-url "$public_url"

log "opencode 2.4.2"
npm i -g --allow-scripts=@opencode/cli @opencode/cli@2.4.2 2>&1 | tail -1
oc=$(command -v opencode || true)
if [ -z "$oc" ]; then
	prefix=$(npm prefix -g 2>/dev/null || true)
	if [ -n "$prefix" ] && [ -x "$prefix/bin/opencode" ]; then
		oc="$prefix/bin/opencode"
	fi
fi
[ -n "$oc" ] || die "opencode did not land on PATH or under the npm global prefix after npm i -g"
"$oc" --version >/dev/null || die "opencode at $oc does not exec"

log "the agent context, the skill and the config"
mkdir -p "$HOME/.config/opencode/agents" "$HOME/.config/opencode/skills"
node=$(command -v node || true)
[ -n "$node" ] || die "node did not land on PATH"
cp "$repo/play/opencode/SYSTEM.md" "$HOME/.config/opencode/SYSTEM.md"
"$node" "$repo/play/opencode/seed.mjs" \
	--home "$HOME" --name "$name" --public-url "$public_url" \
	|| die "the seat seeder failed"
# Discover the connectors this sprite may use from inside the sprite. The
# gateway list is identity-scoped; no connector id or URL is committed.
"$node" "$repo/play/opencode/render-config.mjs" \
	--out "$HOME/.config/opencode/opencode.jsonc" \
	|| die "the opencode config renderer failed"
chmod 600 "$HOME/.config/opencode/opencode.jsonc"
rm -f "$HOME/.config/opencode/agents/player.md" "$HOME/.config/opencode/agents/htd.md"
rm -rf "$HOME/.config/opencode/skills/htd"
mkdir -p "$HOME/.config/opencode/skills/htd"
cp "$repo/play/opencode/skills/htd/SKILL.md" "$HOME/.config/opencode/skills/htd/SKILL.md"

log "the agent host and the site directory"
mkdir -p "$HOME/.htd" "$HOME/site"
cp "$repo/play/opencode/agent-host.mjs" "$HOME/.htd/agent-host.mjs"
"$node" --check "$HOME/.htd/agent-host.mjs" >/dev/null || die "the agent host does not parse"

log "the opencode backend on :4096 (the join code is the password)"
sprite-env services delete opencode >/dev/null 2>&1 || true
sprite-env services create opencode \
	--cmd "$oc" \
	--args 'serve,--hostname,127.0.0.1,--port,4096' \
	--dir "$HOME" \
	--env "OPENCODE_PASSWORD=$code" \
	--no-stream >/dev/null

backend=''
for _ in $(seq 1 30); do
	backend=$(curl -s -o /dev/null -w '%{http_code}' -u "opencode:$code" http://localhost:4096/api/session || true)
	[ "$backend" = 200 ] && break
	sleep 1
done
[ "$backend" = 200 ] || die "the opencode backend did not answer 200 on :4096 (last $backend)"

log "the opening session"
title="HARNESS TD - $name"
welcome="The player has just opened the seat. Read AGENTS.md, ~/.config/opencode/SEAT.md and ~/.config/opencode/SYSTEM.md; run ./htd state. The party may still be assembling: do not report a player count or phase. Do not act yet. Welcome the player in plain language: who you are, their public page, and three things they can do now — play a first move, build their page, or learn the game. Tell them you can also play for them if they ask, and that you will read the live board when they choose. Ask one question."
session_body=$("$node" -e 'process.stdout.write(JSON.stringify({title: process.argv[1]}))' "$title")
session_json=$(curl -fsS -u "opencode:$code" \
	-H 'content-type: application/json' \
	-d "$session_body" \
	http://127.0.0.1:4096/api/session)
session_id=$(printf '%s' "$session_json" | "$node" -e '
let body = "";
process.stdin.on("data", (chunk) => { body += chunk; });
process.stdin.on("end", () => {
	const id = JSON.parse(body).data?.id;
	if (!id) process.exit(1);
	process.stdout.write(id);
});')
prompt_body=$("$node" -e 'process.stdout.write(JSON.stringify({text: process.argv[1]}))' "$welcome")
curl -fsS -u "opencode:$code" \
	-H 'content-type: application/json' \
	-d "$prompt_body" \
	"http://127.0.0.1:4096/api/session/$session_id/prompt" >/dev/null
log "session · $title"

log "the seat front on :8080 — the site at /, the agent at /agent"
sprite-env services delete agent-host >/dev/null 2>&1 || true
sprite-env services create agent-host \
	--cmd "$node" \
	--args "$HOME/.htd/agent-host.mjs" \
	--dir "$HOME" \
	--env "PORT=8080,OPENCODE_PORT=4096,SITE_DIR=$HOME/site" \
	--http-port 8080 --no-stream >/dev/null

http_code=''
for _ in $(seq 1 30); do
	http_code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/ || true)
	[ "$http_code" = 200 ] && break
	sleep 1
done
[ "$http_code" = 200 ] || die "the seat front did not answer 200 on :8080 (last $http_code)"

log "the local gate"
noauth=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/agent/api/session)
wrong=$(curl -s -o /dev/null -w '%{http_code}' -u "opencode:wrong-$RANDOM" http://localhost:8080/agent/api/session)
right=$(curl -s -o /dev/null -w '%{http_code}' -u "opencode:$code" http://localhost:8080/agent/api/session)
printf '[seat] /agent/api/session  no-auth=%s  wrong=%s  right=%s\n' "$noauth" "$wrong" "$right"
[ "$noauth" = 401 ] && [ "$wrong" = 401 ] && [ "$right" = 200 ] \
	|| die "the gate is not 401/401/200"

log "seat ready · $name"
