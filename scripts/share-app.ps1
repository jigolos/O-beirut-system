param(
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue

if (-not $cloudflared) {
  throw "cloudflared is not installed. Install Cloudflare Tunnel first, then run 'npm run share' again."
}

$localUrl = "http://127.0.0.1:$Port"
$healthUrl = "$localUrl/api/health"
$startedServer = $false
$serverProcess = $null
$stdoutLog = $null
$stderrLog = $null

function Test-AppHealth {
  param([string]$Url)

  try {
    $response = Invoke-RestMethod -Uri $Url -Method Get -TimeoutSec 2
    return $response.ok -eq $true
  } catch {
    return $false
  }
}

function Wait-ForApp {
  param(
    [string]$Url,
    [System.Diagnostics.Process]$Process,
    [int]$TimeoutSeconds = 20
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-AppHealth -Url $Url) {
      return $true
    }

    if ($Process -and $Process.HasExited) {
      return $false
    }

    Start-Sleep -Seconds 1
  }

  return $false
}

try {
  if (-not (Test-AppHealth -Url $healthUrl)) {
    $startedServer = $true
    $stdoutLog = Join-Path $env:TEMP "ob-bar-app-server-$PID.stdout.log"
    $stderrLog = Join-Path $env:TEMP "ob-bar-app-server-$PID.stderr.log"

    $serverProcess = Start-Process `
      -FilePath "node" `
      -ArgumentList @("server.js") `
      -WorkingDirectory $repoRoot `
      -PassThru `
      -RedirectStandardOutput $stdoutLog `
      -RedirectStandardError $stderrLog

    if (-not (Wait-ForApp -Url $healthUrl -Process $serverProcess)) {
      $stdoutTail = if (Test-Path $stdoutLog) { (Get-Content $stdoutLog -Tail 20) -join [Environment]::NewLine } else { "" }
      $stderrTail = if (Test-Path $stderrLog) { (Get-Content $stderrLog -Tail 20) -join [Environment]::NewLine } else { "" }
      throw "The local app did not start on port $Port.`nSTDOUT:`n$stdoutTail`nSTDERR:`n$stderrTail"
    }
  }

  Write-Host ""
  Write-Host "Local app: $localUrl"
  Write-Host "Starting free public Cloudflare tunnel..."
  Write-Host "Share the https://...trycloudflare.com link shown below."
  Write-Host "Keep this window open while other people use the app."
  Write-Host ""

  & $cloudflared.Source tunnel --url $localUrl
} finally {
  if ($startedServer -and $serverProcess -and -not $serverProcess.HasExited) {
    Stop-Process -Id $serverProcess.Id -Force
  }

  if ($stdoutLog -and (Test-Path $stdoutLog)) {
    Remove-Item $stdoutLog -Force -ErrorAction SilentlyContinue
  }

  if ($stderrLog -and (Test-Path $stderrLog)) {
    Remove-Item $stderrLog -Force -ErrorAction SilentlyContinue
  }
}
