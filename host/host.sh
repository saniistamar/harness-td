#!/bin/sh
# host.sh — the entry the one-liner tells the host to run.
#
# The repo is cloned at the tag the host bundle was built from; this wrapper
# only picks the Node runtime and runs the CLI. `create` is the default.
set -eu

HOST_DIR=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)

case "${1:-}" in
-h | --help)
	cat <<'EOF'
htd-host — create and remove a harness-td party.

Usage: host.sh [create|status|destroy|check] [options]

  create    create the world and one seat per player (default)
  status    print the URLs, the code and the gates
  destroy   delete the exact sprite set
  check     read-only preflight; no sprites change

  --players N       seats to create, 1-6 (default 2)
  --names A,B       display names in seat order
  --org NAME        Sprites organization
  --yes             skip the reset and destroy confirmations
  --ref REF         repo tag, branch or commit the sprites clone
  --repo-url URL    repository the sprites clone
  --model ID        opencode model id (default: the free tier)
  --verbose         stream the install logs

The free Sprites plan holds 3 sprites: one world and two players.
EOF
	exit 0
	;;
esac

say() { printf '%s\n' "$*"; }
die() { printf 'host: %s\n' "$*" >&2; exit 1; }

confirm() {
	[ -t 0 ] || return 1
	printf '%s [Y/n] ' "$1"
	read -r answer
	case "$answer" in
	n | N | no | NO) return 1 ;;
	*) return 0 ;;
	esac
}

if ! command -v sprite >/dev/null 2>&1; then
	say "the Sprites CLI is missing."
	say "  macOS/Linux: curl https://sprites.dev/install.sh | bash"
	if confirm "Install it now?"; then
		curl https://sprites.dev/install.sh | bash
		export PATH="$HOME/.local/bin:$PATH"
	fi
fi
command -v sprite >/dev/null 2>&1 || die "the Sprites CLI is still missing; install it and re-run"

if ! command -v mise >/dev/null 2>&1; then
	say "mise is missing."
	say "  macOS/Linux: curl https://mise.run | sh"
	if confirm "Install it now?"; then
		curl https://mise.run | sh
		export PATH="$HOME/.local/bin:$PATH"
	fi
fi
command -v mise >/dev/null 2>&1 || die "mise is still missing; install it and re-run"

MISE_NO_CONFIG=1 mise exec node@24.22.1 -- node "$HOST_DIR/src/main.ts" "$@"
