# Darkmatter native C11 Windows installer (no Node.js or npm required).
# Pulls signed releases from https://api.kali.best/v1/updates and verifies
# SHA-256 + anti-downgrade seq (and Ed25519 via openssl when installed).
param(
  [string]$ReleaseUrl = "https://api.kali.best/v1/updates",
  [string]$InstallDir = "$env:LOCALAPPDATA\Darkmatter\bin",
  [string]$HomeDir = "$env:USERPROFILE\.cantseegravity"
)

$ErrorActionPreference = "Stop"
$PinnedPubKeyB64 = "MCowBQYDK2VwAyEAOlYogAcR2yeoosMY7pCvdhQpg205Eyps6lG9DGH1F58="
$Asset = "cantseegravity-windows-x64.zip"
$Tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("darkmatter-inst-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $Tmp, $InstallDir, $HomeDir | Out-Null

try {
  $SumsFile = Join-Path $Tmp "SHA256SUMS"
  $SigFile = Join-Path $Tmp "SHA256SUMS.sig"
  $ManifestFile = Join-Path $Tmp "manifest.json"
  $ZipFile = Join-Path $Tmp $Asset

  Invoke-WebRequest -UseBasicParsing -Uri "$ReleaseUrl/SHA256SUMS" -OutFile $SumsFile
  Invoke-WebRequest -UseBasicParsing -Uri "$ReleaseUrl/SHA256SUMS.sig" -OutFile $SigFile

  $OpenSsl = Get-Command openssl -ErrorAction SilentlyContinue
  if ($OpenSsl) {
    $PubPem = Join-Path $Tmp "release_ed25519.pub.pem"
    "-----BEGIN PUBLIC KEY-----`n$PinnedPubKeyB64`n-----END PUBLIC KEY-----`n" | Set-Content -NoNewline -Encoding Ascii $PubPem
    & $OpenSsl.Source pkeyutl -verify -pubin -inkey $PubPem -rawin -in $SumsFile -sigfile $SigFile | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "Ed25519 signature verification failed for SHA256SUMS"
    }
    Write-Host "darkmatter: verified Ed25519 signature"
  }

  Invoke-WebRequest -UseBasicParsing -Uri "$ReleaseUrl/manifest" -OutFile $ManifestFile
  $Manifest = Get-Content -Raw $ManifestFile | ConvertFrom-Json
  $SeqFile = Join-Path $HomeDir ".release_seq"
  $LocalSeq = 0
  if (Test-Path $SeqFile) {
    [void][int64]::TryParse((Get-Content -Raw $SeqFile).Trim(), [ref]$LocalSeq)
  }
  if ([int64]$Manifest.seq -lt $LocalSeq) {
    throw "Downgrade rejected (remote seq $($Manifest.seq) < local seq $LocalSeq)"
  }

  $Line = (Get-Content $SumsFile | Where-Object { $_ -match ("\s\*?" + [regex]::Escape($Asset) + "$") } | Select-Object -First 1)
  if (-not $Line) { throw "SHA256SUMS missing entry for $Asset" }
  $Expected = ($Line -split "\s+")[0].ToLowerInvariant()

  Invoke-WebRequest -UseBasicParsing -Uri "$ReleaseUrl/download/$Asset" -OutFile $ZipFile
  $Actual = (Get-FileHash -Algorithm SHA256 -Path $ZipFile).Hash.ToLowerInvariant()
  if ($Actual -ne $Expected) {
    throw "SHA-256 mismatch for $Asset (expected $Expected, got $Actual)"
  }

  $Extract = Join-Path $Tmp "extract"
  Expand-Archive -Path $ZipFile -DestinationPath $Extract -Force
  $Bin = Get-ChildItem -Path $Extract -Recurse -Filter "cantseegravity.exe" | Select-Object -First 1
  if (-not $Bin) { throw "cantseegravity.exe not found in $Asset" }

  Copy-Item -Force $Bin.FullName (Join-Path $InstallDir "cantseegravity.exe")
  $Manifest.version | Set-Content -Encoding Ascii (Join-Path $HomeDir "VERSION")
  $Manifest.seq | Set-Content -Encoding Ascii $SeqFile
  Write-Host "darkmatter: installed $($Manifest.version) to $(Join-Path $InstallDir 'cantseegravity.exe')"
} finally {
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $Tmp
}
