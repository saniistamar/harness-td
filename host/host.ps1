# host.ps1 — the Windows entry the one-liner tells the host to run.
$ErrorActionPreference = "Stop"
$HostDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Main = Join-Path $HostDir "src\main.ts"

if ($args.Count -gt 0 -and ($args[0] -eq "-h" -or $args[0] -eq "--help")) {
	@"
htd-host — create and remove a harness-td party.

Usage: host.cmd [create|status|destroy|check] [options]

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
"@
	exit 0
}

function Refresh-Path {
	$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

function Confirm-Step([string]$Question) {
	$answer = Read-Host "$Question [Y/n]"
	return -not ($answer -match '^(n|no)$')
}

if (-not (Get-Command sprite -ErrorAction SilentlyContinue)) {
	Write-Host "the Sprites CLI is missing."
	Write-Host "  Windows: iwr https://sprites.dev/install.ps1 -useb | iex"
	if (Confirm-Step "Install it now?") {
		iwr https://sprites.dev/install.ps1 -useb | iex
		Refresh-Path
	}
}
if (-not (Get-Command sprite -ErrorAction SilentlyContinue)) { throw "the Sprites CLI is still missing; install it and re-run" }

if (-not (Get-Command mise -ErrorAction SilentlyContinue)) {
	Write-Host "mise is missing."
	Write-Host "  Windows: irm https://mise.run/powershell | iex"
	if (Confirm-Step "Install it now?") {
		irm https://mise.run/powershell | iex
		Refresh-Path
	}
}
if (-not (Get-Command mise -ErrorAction SilentlyContinue)) { throw "mise is still missing; install it and re-run" }

$env:MISE_NO_CONFIG = "1"
$cliArgs = @($args)
if ($cliArgs.Count -eq 0) { $cliArgs = @("create") }
& mise exec "node@24.22.1" -- node $Main @cliArgs
exit $LASTEXITCODE
