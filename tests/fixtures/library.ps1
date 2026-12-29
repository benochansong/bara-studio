$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$dir=Join-Path (Get-Location) 'test-output\BARA_AUDIO_LIBRARY_DEMO'
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $name='Microsoft Heami Desktop'
  if(-not ($voice.GetInstalledVoices()|Where-Object {$_.Enabled -and $_.VoiceInfo.Name -eq $name -and $_.VoiceInfo.Culture.Name -eq 'ko-KR'})){throw 'Korean voice unavailable'}
  $voice.SelectVoice($name)
  $dest=Join-Path $dir 'Script'
  [void][IO.Directory]::CreateDirectory($dest)
  $i=0
  foreach($line in (Get-Content -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'library.ko.txt'))){
    $path=Join-Path $dest ("line"+$i+".wav")
    if(!(Test-Path -LiteralPath $path)){
      $voice.Rate=0
      $voice.SetOutputToWaveFile($path)
      $voice.Speak($line)
      $voice.SetOutputToNull()
    }
    $i++
  }
  Write-Output $i
}finally{$voice.Dispose()}
