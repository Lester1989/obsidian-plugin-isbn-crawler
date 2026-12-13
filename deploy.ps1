<#
  deploy.ps1 - installiert "isbn-crawler" in den ECHTEN Vault.

  Ablauf: Produktions-Build (npm run build), danach werden main.js,
  manifest.json und (falls vorhanden) styles.css in den Plugin-Ordner
  des echten Vaults kopiert. Notizen werden nicht angefasst.

  Aufruf:  deploy.cmd doppelklicken   oder
           powershell -ExecutionPolicy Bypass -File .\deploy.ps1
  Option:  -OhneBuild   überspringt den Build und kopiert den vorhandenen Stand.
#>
param([switch]$OhneBuild)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$Vault    = 'C:\Users\leste\Documents\book-test'
$PluginId = 'isbn-crawler'
$Projekt  = $PSScriptRoot
$Ziel     = Join-Path $Vault ".obsidian\plugins\$PluginId"

if (-not (Test-Path -LiteralPath (Join-Path $Vault '.obsidian'))) {
    Write-Host "[FEHLER] Vault nicht gefunden: $Vault" -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host "  Plugin : isbn-crawler ($PluginId)" -ForegroundColor Cyan
Write-Host "  Quelle : $Projekt"
Write-Host "  Ziel   : $Ziel"
Write-Host ''
$antwort = Read-Host '  In den ECHTEN Vault installieren? [j/N]'
if ($antwort -notmatch '^[jJyY]') { Write-Host '  Abgebrochen.'; exit 0 }

if (-not $OhneBuild) {
    Write-Host '  Baue Produktionsversion (npm run build) ...'
    Push-Location $Projekt
    try {
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) {
            Write-Host '[FEHLER] Build fehlgeschlagen - es wurde nichts kopiert.' -ForegroundColor Red
            exit 1
        }
    } finally { Pop-Location }
}

foreach ($pflicht in @('main.js', 'manifest.json')) {
    if (-not (Test-Path -LiteralPath (Join-Path $Projekt $pflicht))) {
        Write-Host "[FEHLER] $pflicht fehlt im Projektordner." -ForegroundColor Red
        exit 1
    }
}

New-Item -ItemType Directory -Force -Path $Ziel | Out-Null
foreach ($datei in @('main.js', 'manifest.json', 'styles.css')) {
    $quelle = Join-Path $Projekt $datei
    if (Test-Path -LiteralPath $quelle) {
        Copy-Item -LiteralPath $quelle -Destination (Join-Path $Ziel $datei) -Force
        Write-Host "  [OK] $datei" -ForegroundColor Green
    }
}

Write-Host ''
Write-Host '  Fertig.' -ForegroundColor Green
Write-Host '  Beim ersten Mal: Obsidian -> Einstellungen -> Community-Plugins -> Plugin aktivieren.'
Write-Host '  Bei Updates: Plugin dort kurz aus- und wieder einschalten (oder Obsidian neu starten).'
Write-Host ''