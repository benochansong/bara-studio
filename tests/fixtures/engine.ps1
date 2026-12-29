$ErrorActionPreference='Stop'
$ff=(Resolve-Path 'resources/ffmpeg/win32-x64/ffmpeg.exe').Path
$dest=New-Item -ItemType Directory -Path '.tools/media09' -Force
function New-TestMedia([string]$Name,[string[]]$Inputs){
 $file=Join-Path $dest $Name
 if(Test-Path -LiteralPath $file){return}
 & $ff -v error -n @Inputs $file
 if ($LASTEXITCODE){throw $Name}
}
function New-TestMovie([string]$Name,[string]$Size,[string]$Rate,[string]$Seconds='10'){
 New-TestMedia $Name @('-f','lavfi','-i',"testsrc2=size=$Size`:rate=$Rate",'-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t',$Seconds,'-c:v','libx264','-preset','ultrafast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-ac','2')
}
New-TestMovie '기술직의 미래.mp4' '1920x1080' '30'
New-TestMovie '용접 작업 영상.mov' '1280x720' '60'
New-TestMovie '전기기사 (01).mp4' '1080x1920' '30'
$a=Join-Path $dest '기술직의 미래.mp4'
New-TestMedia 'silent.mp4' @('-i',$a,'-an','-c','copy')
New-TestMedia '한국어 English.mkv' @('-i',$a,'-f','lavfi','-i','sine=frequency=880:duration=10','-map','0','-map','1','-metadata:s:a:0','language=kor','-metadata:s:a:1','language=eng','-c','copy','-c:a:1','aac')
New-TestMedia '유튜브 썸네일.png' @('-f','lavfi','-i','color=black@0.0:s=640x360,format=rgba,drawbox=x=120:y=80:w=240:h=130:c=cyan@0.8:t=fill:replace=1','-frames:v','1')
New-TestMedia '배경 음악.wav' @('-f','lavfi','-i','sine=frequency=330:sample_rate=48000:duration=10','-ac','2')
New-TestMedia '환경음 테스트 01.wav' @('-f','lavfi','-i','anoisesrc=color=pink:duration=10:amplitude=0.08','-ac','2')
New-TestMovie '1440.mp4' '2560x1440' '24' '2'
New-TestMovie '2160.mp4' '3840x2160' '30' '2'
Get-ChildItem $dest|Select-Object Name,Length
