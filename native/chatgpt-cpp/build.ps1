$ErrorActionPreference = 'Stop'
$solution = Join-Path $PSScriptRoot 'ChatGPTcpp.sln'
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path $solution)) { throw "Visual Studio solution not found: $solution" }
if (-not (Test-Path $vswhere)) { throw 'Visual Studio Installer / vswhere.exe was not found. Install Visual Studio 2022 with Desktop development with C++.' }
$installPath = & $vswhere -latest -products '*' -requires Microsoft.Component.MSBuild -property installationPath
if (-not $installPath) { throw 'MSBuild was not found. Install the Visual Studio 2022 C++ workload.' }
$msbuild = Join-Path $installPath 'MSBuild\Current\Bin\MSBuild.exe'
if (-not (Test-Path $msbuild)) { throw "MSBuild executable not found at $msbuild" }
& $msbuild $solution /restore /m /p:Configuration=Release /p:Platform=x64
if ($LASTEXITCODE -ne 0) { throw "Build failed with exit code $LASTEXITCODE" }
$exe = Join-Path $PSScriptRoot 'bin\x64\Release\ChatGPT.cpp.exe'
if (-not (Test-Path $exe)) { throw "MSBuild returned success but the expected executable is missing: $exe" }
Write-Host 'Build succeeded.' -ForegroundColor Green
Write-Host $exe
