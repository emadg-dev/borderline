$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot\..

# Pin Wrangler independently so deployment does not rewrite or replace a
# node_modules tree that may be in use by the local development servers.
$Wrangler = @('--yes', 'wrangler@4.170.0')

function Invoke-Step {
    param(
        [Parameter(Mandatory = $true)][string]$Label,
        [Parameter(Mandatory = $true)][string]$Command,
        [Parameter(Mandatory = $true)][string[]]$Arguments
    )

    Write-Host ""
    Write-Host "==> $Label" -ForegroundColor Cyan
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed (exit code $LASTEXITCODE)."
    }
}

try {
    Write-Host "Borderline deployment preflight" -ForegroundColor Cyan

    $configPath = Join-Path (Get-Location) 'wrangler.jsonc'
    if (-not (Test-Path $configPath)) {
        throw "wrangler.jsonc was not found."
    }

    $config = Get-Content $configPath -Raw | ConvertFrom-Json
    if (-not $config.d1_databases -or $config.d1_databases.Count -lt 1) {
        throw "No D1 database is configured in wrangler.jsonc."
    }

    foreach ($database in $config.d1_databases) {
        $parsedId = [guid]::Empty
        if (-not [guid]::TryParse([string]$database.database_id, [ref]$parsedId) -or $parsedId -eq [guid]::Empty) {
            throw "D1 database_id is missing or still a placeholder for '$($database.database_name)'. Create the remote D1 database and set its real ID in wrangler.jsonc before deploying."
        }
    }

    Invoke-Step -Label 'Checking Cloudflare authentication' -Command 'npx.cmd' -Arguments ($Wrangler + @('whoami'))

    if (-not (Test-Path '.\node_modules\.bin\vite.cmd')) {
        Invoke-Step -Label 'Installing locked project dependencies' -Command 'npm.cmd' -Arguments @('ci')
    } else {
        Write-Host 'Using the existing project dependencies; no node_modules replacement needed.'
    }

    Invoke-Step -Label 'Applying remote D1 migrations' -Command 'npx.cmd' -Arguments ($Wrangler + @('d1', 'migrations', 'apply', [string]$config.d1_databases[0].database_name, '--remote'))
    Invoke-Step -Label 'Building application' -Command 'npm.cmd' -Arguments @('run', 'build')
    Invoke-Step -Label 'Deploying Worker' -Command 'npx.cmd' -Arguments ($Wrangler + @('deploy'))
    Invoke-Step -Label 'Deploying Cloudflare Pages' -Command 'npx.cmd' -Arguments ($Wrangler + @('pages', 'deploy', '.\dist', '--project-name=borderline', '--branch=main'))

    Write-Host ""
    Write-Host 'Deployment completed successfully.' -ForegroundColor Green
    Write-Host 'Worker: https://borderline.emzii.workers.dev'
    Write-Host 'Pages:  https://borderline-8gy.pages.dev'
    exit 0
}
catch {
    Write-Host ""
    Write-Host "Deployment stopped: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
