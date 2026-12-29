# Developer setup for the reviewed Gyan 9.1 build. This script never replaces tools.
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw 'Windows x64 required' }
$dir=Join-Path (Split-Path -Parent $PSScriptRoot) 'resources/ffmpeg/win32-x64'
$zip=Join-Path ([System.IO.Path]::GetTempPath()) ("bara-" + [guid]::NewGuid().ToString() + ".zip")
$source='https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'
$sha='b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd'
try {
  Invoke-WebRequest -Uri $source -OutFile $zip -TimeoutSec 900
  if((Get-FileHash -LiteralPath $zip).Hash -ne $sha){throw 'Archive changed. Recheck provenance and update hashes before installing.'}
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive=[System.IO.Compression.ZipFile]::OpenRead($zip)
  try {
    New-Item -Type Directory -Force -Path $dir | Out-Null
    foreach($entry in $archive.Entries){
      if($entry.Name -in 'ffmpeg.exe','ffprobe.exe','LICENSE'){
        $file=Join-Path $dir $entry.Name
        if(-not (Test-Path -LiteralPath $file)){[System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$file)}
      }
    }
  } finally {$archive.Dispose()}
  Get-FileHash -LiteralPath (Join-Path $dir 'ffmpeg.exe'),(Join-Path $dir 'ffprobe.exe')
} finally {if(Test-Path -LiteralPath $zip){Remove-Item -LiteralPath $zip}}
