# install.ps1 — download the host bundle into the current directory.
#
# The primary host flow on Windows. It needs PowerShell, never git. The
# bundle is the release asset built from the same tag the sprites clone.
$ErrorActionPreference = "Stop"
$Repo = "saniistamar/harness-td"
$Base = "https://github.com/$Repo/releases/latest/download"
$Archive = "harness-td-host.zip"
$Dest = Join-Path (Get-Location) "harness-td"
$Tmp = Join-Path ([IO.Path]::GetTempPath()) ("htd-host-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
	Write-Host "downloading $Archive"
	Invoke-WebRequest -Uri "$Base/$Archive" -OutFile (Join-Path $Tmp $Archive) -UseBasicParsing
	Invoke-WebRequest -Uri "$Base/SHA256SUMS" -OutFile (Join-Path $Tmp "SHA256SUMS") -UseBasicParsing
	$sums = Get-Content (Join-Path $Tmp "SHA256SUMS")
	$line = $sums | Where-Object { $_ -match [regex]::Escape("  $Archive") } | Select-Object -First 1
	if (-not $line) { throw "no checksum line for $Archive" }
	$expected = ($line -split '\s+')[0].ToLower()
	$actual = (Get-FileHash (Join-Path $Tmp $Archive) -Algorithm SHA256).Hash.ToLower()
	if ($expected -ne $actual) { throw "checksum mismatch" }
	if (Test-Path $Dest) {
		$answer = Read-Host "Replace $Dest? [Y/n]"
		if ($answer -match '^(n|no)$') { throw "remove it or run the installer elsewhere" }
		Remove-Item -Recurse -Force $Dest
	}
	Write-Host "extracting .\harness-td"
	Expand-Archive -Path (Join-Path $Tmp $Archive) -DestinationPath (Get-Location) -Force
}
finally {
	Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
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
if (-not (Get-Command mise -ErrorAction SilentlyContinue)) {
	Write-Host "mise is missing."
	Write-Host "  Windows: irm https://mise.run/powershell | iex"
	if (Confirm-Step "Install it now?") {
		irm https://mise.run/powershell | iex
		Refresh-Path
	}
}
if (Get-Command sprite -ErrorAction SilentlyContinue) {
	& sprite list *> $null
	if ($LASTEXITCODE -ne 0) {
		if (Confirm-Step "The Sprites CLI is not logged in. Run sprite login now?") { & sprite login }
	}
}

Write-Host ""
Write-Host "run: $(Join-Path $Dest 'host\host.cmd')"
