$ErrorActionPreference = 'Stop'

$node = Get-Command node -ErrorAction SilentlyContinue
$npm = Get-Command npm -ErrorAction SilentlyContinue
if (-not $node -or -not $npm) {
    throw 'Node.js 20 or newer and npm are required. Install the current Node.js LTS release, then reopen PowerShell.'
}

$version = (& node --version).Trim().TrimStart('v')
$major = [int]($version.Split('.')[0])
if ($major -lt 20) { throw "Node.js 20+ required; found $version." }

Write-Host 'Installing pinned Nuphus MCP runtime (0.3.4)...'
& npm install --global '@nuphus/nuphus-mcp@0.3.4'
if ($LASTEXITCODE -ne 0) { throw "Nuphus installation failed with exit code $LASTEXITCODE." }

$server = Get-Command nuphus-mcp -ErrorAction SilentlyContinue
if (-not $server) { throw 'npm completed but nuphus-mcp is not on PATH. Reopen PowerShell and verify npm global bin is on PATH.' }

Write-Host "Nuphus MCP installed at $($server.Source)" -ForegroundColor Green
Write-Host 'Strict write confirmation will be enabled by the MCP Desktop Tools client.'
Write-Host 'Next: run npm test, then node .\src\cli.mjs list from this directory.'
