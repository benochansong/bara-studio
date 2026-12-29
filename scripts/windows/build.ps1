$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Resolve-Path "$PSScriptRoot\..\..")
function Invoke-StudioStep {
  & npm.cmd @args
  if($LASTEXITCODE -ne 0){ throw "Step failed $args" }
}
if(!(Test-Path -LiteralPath 'resources/ffmpeg/win32-x64/LICENSE')){throw 'Stage the approved FFmpeg binaries and licence before building'}
Invoke-StudioStep ci
Invoke-StudioStep run typecheck
Invoke-StudioStep run lint
Invoke-StudioStep run i18n:check
Invoke-StudioStep test -- --maxWorkers=3 --testTimeout=180000
Invoke-StudioStep run package:win
Invoke-StudioStep run verify:package
Invoke-StudioStep run dist:win
Invoke-StudioStep run dist:zip
Invoke-StudioStep run verify:installer
