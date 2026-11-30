#!/usr/bin/env bash
# The workspace bootstrap (027 D13/D14). Run from the folder a player starts
# from; the clone URL is the argument or --url. Installs git and mise with
# confirmation (skips when present), clones the runtime, drops the hidden
# toolchain, the `htd` shim and the boot Module into the workspace, builds
# the door, and hands over to `htd init`. The credential lands in .htd/.
#
# The clone URL and the world's door URL are two different things: --url is
# where the REPO comes from, --world-url is the door the player knocks on
# (the game sprite's /stdb/ base). With no --world-url, `htd init` asks for
# the URL and the code itself (027 D13).
#
# Usage: setup.sh [--url <repo-url>] [--clone <dir>] [--yes]
#                 [--world-url <door>] [--code <code>] [--site-url <url>]
#                 [--name <name> | --player <name>] [<repo-url>]
# Exit codes: 0 done · 1 unmet · 2 usage.
set -euo pipefail

usage() {
	echo "usage: setup.sh [--url <repo-url>] [--clone <dir>] [--yes]" \
		"[--world-url <door>] [--code <code>] [--site-url <url>]" \
		"[--name <name> | --player <name>] [<repo-url>]" >&2
	exit 2
}

url=''
clone_dir=''
assume_yes=0
world_url=''
code=''
site_url=''
new_name=''
adopt_name=''
while [ $# -gt 0 ]; do
	case "$1" in
	--url)
		[ $# -ge 2 ] || usage
		url=$2
		shift 2
		;;
	--clone)
		[ $# -ge 2 ] || usage
		clone_dir=$2
		shift 2
		;;
	--world-url)
		[ $# -ge 2 ] || usage
		world_url=$2
		shift 2
		;;
	--code)
		[ $# -ge 2 ] || usage
		code=$2
		shift 2
		;;
	--site-url)
		[ $# -ge 2 ] || usage
		site_url=$2
		shift 2
		;;
	--name)
		[ $# -ge 2 ] || usage
		new_name=$2
		shift 2
		;;
	--player)
		[ $# -ge 2 ] || usage
		adopt_name=$2
		shift 2
		;;
	--yes | -y)
		assume_yes=1
		shift
		;;
	-h | --help) usage ;;
	-*) usage ;;
	*)
		[ -z "$url" ] || usage
		url=$1
		shift
		;;
	esac
done
[ -n "$url" ] || usage
# The clone dir defaults to the repo's own name; `htd` is reserved for the
# shim at the workspace root (027 D13).
if [ -z "$clone_dir" ]; then
	clone_dir=$(basename "$url")
	clone_dir=${clone_dir%.git}
fi
if [ "$clone_dir" = htd ] || [ "$clone_dir" = / ]; then
	echo "setup: --clone $clone_dir would shadow the htd shim — pick another directory" >&2
	exit 2
fi

ws=$(pwd)

# Prompts read /dev/tty: the script itself may arrive on stdin (curl | sh).
# No terminal and no --yes means no consent: refuse.
confirm() {
	[ "$assume_yes" = 1 ] && return 0
	printf '%s [Y/n] ' "$1" > /dev/tty 2>/dev/null || return 1
	local answer
	IFS= read -r answer < /dev/tty || answer=''
	case "$answer" in
	n | N | no | NO) return 1 ;;
	*) return 0 ;;
	esac
}

install_git() {
	command -v apt-get > /dev/null 2>&1 || {
		echo "setup: git is missing and no apt-get found — install git, then re-run" >&2
		exit 1
	}
	confirm "git is missing. install it now?" || exit 1
	if [ "$(id -u)" = 0 ]; then
		apt-get update && apt-get install -y git
	else
		command -v sudo > /dev/null 2>&1 || {
			echo "setup: git is missing and no sudo found — install git, then re-run" >&2
			exit 1
		}
		sudo apt-get update && sudo apt-get install -y git
	fi
}

command -v git > /dev/null 2>&1 || install_git

install_mise() {
	confirm "mise is missing. install it now?" || exit 1
	curl -fsSL https://mise.run | sh
}

if ! command -v mise > /dev/null 2>&1; then
	install_mise
fi
export PATH="$HOME/.local/bin:$PATH"
command -v mise > /dev/null 2>&1 || {
	echo "setup: mise did not land on PATH — open a new shell, then re-run" >&2
	exit 1
}

echo "== clone $url -> $clone_dir"
mkdir -p "$(dirname "$clone_dir")"
if [ -d "$clone_dir/.git" ]; then
	echo "setup: $clone_dir is already a clone; keeping it"
else
	GIT_TERMINAL_PROMPT=0 git clone "$url" "$clone_dir"
fi
clone=$(cd "$clone_dir" && pwd)

echo "== the workspace toolchain (play/templates/mise.toml)"
cp "$clone/play/templates/mise.toml" "$ws/.mise.toml"
clone_escaped=$(printf '%s' "$clone" | sed 's/[&|\\]/\\&/g')
sed "s|__HTD_CLONE__|$clone_escaped|" "$clone/play/htd" > "$ws/htd"
chmod +x "$ws/htd"
mkdir -p "$ws/modules" "$ws/.htd"
cp "$clone/play/modules/boot.json" "$ws/modules/boot.json"
(cd "$ws" && mise install)

echo "== build the door"
(cd "$ws" && mise exec -- pnpm --dir "$clone/htdctl" install --frozen-lockfile)
(cd "$ws" && mise exec -- pnpm --dir "$clone/htdctl" run build)
# The script-tree bindings (scripts/module_bindings) import `spacetimedb`;
# htdctl's install is the only copy in the clone, so the bindings resolve it
# through one symlink (node_modules/ is gitignored). The same link makes
# play/init.ts work from a checkout.
ln -sfn ../htdctl/node_modules "$clone/scripts/node_modules"

echo "== htd init"
export HTD_PLAYER="$ws/.htd/player.json"
init_args=()
[ -n "$world_url" ] && init_args+=(--url "$world_url")
[ -n "$code" ] && init_args+=(--code "$code")
[ -n "$site_url" ] && init_args+=(--site-url "$site_url")
[ -n "$new_name" ] && init_args+=(--name "$new_name")
[ -n "$adopt_name" ] && init_args+=(--player "$adopt_name")
if [ ${#init_args[@]} -gt 0 ]; then
	exec "$ws/htd" init "${init_args[@]}"
elif [ -t 0 ]; then
	exec "$ws/htd" init
else
	exec "$ws/htd" init < /dev/tty
fi
