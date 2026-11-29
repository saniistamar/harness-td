#!/usr/bin/env bash
# play/opencode/install.sh — compose the opencode seat on a player sprite.
#
# The host clones the repo to ~/repo and runs this with the join code in
# the environment. The script builds on play/setup.sh (the door, the
# workspace, the player identity), then adds the agent seat: opencode, the
# player and htd agents, the service on :8080, and one idle opening session.
#
#   HTD_JOIN_CODE=... bash ~/repo/play/opencode/install.sh \
#     --world-url https://<world>/stdb/ --name "Player 1"
#
# The repo must already exist at --repo (default ~/repo); the host clones
# it. The script never clones and never sees the host's release bundle.
set -euo pipefail

usage() {
	printf 'usage: install.sh --world-url <door> --name <name> [--repo <dir>]\n' >&2
	exit 2
}

world_url=''
name=''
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
repo=${repo:-$HOME/repo}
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
log "workspace: $HOME · repo: $repo"
log "the door and the player identity"
bash "$repo/play/setup.sh" --url "$repo_url" --clone "$repo" --yes \
	--world-url "$world_url" --code "$code" --name "$name"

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

log "the agent files and the config"
mkdir -p "$HOME/.config/opencode/agents"
cp "$repo/play/opencode/opencode.jsonc" "$HOME/.config/opencode/opencode.jsonc"
cp "$repo/play/opencode/agents/player.md" "$HOME/.config/opencode/agents/player.md"
cp "$repo/play/opencode/agents/htd.md" "$HOME/.config/opencode/agents/htd.md"
rm -f "$HOME/.config/opencode/commands/play.md"
rm -rf "$HOME/.config/opencode/skills/play"

log "the opencode service (the join code is the password)"
sprite-env services delete opencode >/dev/null 2>&1 || true
sprite-env services create opencode \
	--cmd "$oc" \
	--args 'serve,--hostname,0.0.0.0,--port,8080' \
	--dir "$HOME" \
	--env "OPENCODE_PASSWORD=$code" \
	--http-port 8080 --no-stream >/dev/null

http_code=''
for _ in $(seq 1 30); do
	http_code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/ || true)
	[ "$http_code" = 200 ] && break
	sleep 1
done
[ "$http_code" = 200 ] || die "the opencode service did not answer 200 on :8080 (last $http_code)"

log "the opening conversation"
OPENCODE_PASSWORD="$code" "$oc" run --standalone \
	--agent player \
	--title "HARNESS TD - $name" \
	'Are you ready to play?' 2>&1 | tail -2

log "the local gate"
noauth=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/api/session)
wrong=$(curl -s -o /dev/null -w '%{http_code}' -u "opencode:wrong-$RANDOM" http://localhost:8080/api/session)
right=$(curl -s -o /dev/null -w '%{http_code}' -u "opencode:$code" http://localhost:8080/api/session)
printf '[seat] api/session  no-auth=%s  wrong=%s  right=%s\n' "$noauth" "$wrong" "$right"
[ "$noauth" = 401 ] && [ "$wrong" = 401 ] && [ "$right" = 200 ] \
	|| die "the gate is not 401/401/200"

log "seat ready · $name"
