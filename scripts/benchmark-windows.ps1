$ErrorActionPreference='Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
 New-Item -ItemType Directory -Force -Path '.tools' | Out-Null
 $processors=Get-CimInstance Win32_Processor | Select-Object Name, Manufacturer, NumberOfCores, NumberOfLogicalProcessors
 $adapters=Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, AdapterRAM
 @{cpu=$processors;adapters=$adapters}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 -LiteralPath '.tools/hardware51.json'
 npm.cmd run benchmark:hardware
 if ($LASTEXITCODE) { throw 'Hardware benchmark failed' }
} finally { Pop-Location }
