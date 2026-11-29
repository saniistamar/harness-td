#!/bin/sh
# install.sh — download the host bundle into the current directory.
#
# The primary host flow. It needs curl and tar, never git. The bundle is
# the release asset built from the same tag the sprites clone; the game
# itself stays on the sprites.
set -eu

REPO=saniistamar/harness-td
BASE=https://github.com/$REPO/releases/latest/download
ARCHIVE=harness-td-host.tar.gz
DEST=$PWD/harness-td
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT INT TERM

say() { printf '%s\n' "$*"; }
die() { printf 'install: %s\n' "$*" >&2; exit 1; }
confirm() {
	[ -r /dev/tty ] || return 1
	printf '%s [Y/n] ' "$1" >/dev/tty
	read -r answer </dev/tty || answer=''
	case "$answer" in
	n | N | no | NO) return 1 ;;
	*) return 0 ;;
	esac
}

say "downloading $ARCHIVE"
curl -fsSL -o "$TMP/$ARCHIVE" "$BASE/$ARCHIVE" || die "download failed"
curl -fsSL -o "$TMP/SHA256SUMS" "$BASE/SHA256SUMS" || die "checksum download failed"
(
	cd "$TMP"
	if command -v sha256sum >/dev/null 2>&1; then
		grep " $ARCHIVE\$" SHA256SUMS | sha256sum -c -
	else
		grep " $ARCHIVE\$" SHA256SUMS | shasum -a 256 -c -
	fi
) || die "checksum mismatch"

if [ -e "$DEST" ]; then
	confirm "Replace $DEST?" || die "remove it or run the installer elsewhere"
	rm -rf "$DEST"
fi
say "extracting ./harness-td"
tar xzf "$TMP/$ARCHIVE" -C "$PWD" || die "extract failed"

if ! command -v sprite >/dev/null 2>&1; then
	say "the Sprites CLI is missing."
	say "  macOS/Linux: curl https://sprites.dev/install.sh | bash"
	if confirm "Install it now?"; then
		curl https://sprites.dev/install.sh | bash
		export PATH="$HOME/.local/bin:$PATH"
	fi
fi
if ! command -v mise >/dev/null 2>&1; then
	say "mise is missing."
	say "  macOS/Linux: curl https://mise.run | sh"
	if confirm "Install it now?"; then
		curl https://mise.run | sh
		export PATH="$HOME/.local/bin:$PATH"
	fi
fi
if command -v sprite >/dev/null 2>&1; then
	if ! sprite list >/dev/null 2>&1; then
		say "the Sprites CLI is not logged in."
		confirm "Run sprite login now?" && sprite login || true
	fi
fi

say ""
say "run: $DEST/host/host.sh"
