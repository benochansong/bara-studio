# Rebuild isolated test media. Requires a local ffmpeg with libx264 and drawtext.
param([string]$FFmpeg = 'ffmpeg')
$ErrorActionPreference='Stop'
$target = Join-Path $PWD '.tools\documentary'
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item -LiteralPath 'C:\Windows\Fonts\consolab.ttf' -Destination '.tools\testfont.ttf'
function New-BaraTestMedia([string]$File,[string]$Filter,[string[]]$Options){
 $path=Join-Path $target $File
 if(Test-Path -LiteralPath $path){return}
 & $FFmpeg -hide_banner -loglevel error -nostdin -f lavfi -i $Filter @Options $path
 if($LASTEXITCODE){throw $File}
}
$palette=@('162F45','145451','893C36','423468')
for($i=0;$i -lt 4;$i++){
 $c=$palette[$i]
 New-BaraTestMedia "Scene $i.mp4" "color=c=0x$($c):s=640x360:r=30:d=20" @('-vf',"drawbox=x=44:y=74:w=4:h=70:color=0x5ACEDB:t=fill,drawtext=fontfile=.tools/testfont.ttf:text='BARA   /   FIELD NOTES    0$($i+1)':fontsize=24:x=68:y=86:fontcolor=white,drawtext=fontfile=.tools/testfont.ttf:text='FRAME   %{n}':fontsize=13:x=68:y=122:fontcolor=0x8BBFD1,drawtext=fontfile=.tools/testfont.ttf:text='|':fontsize=42:x='mod(t*70,640)':y=270:fontcolor=0x73DFCF",'-c:v','libx264','-preset','ultrafast','-g','30','-pix_fmt','yuv420p')
}
for($i=0;$i -lt 6;$i++){
 $word=@('DOCUMENTARY','INTERVIEW','ANALYSIS','SOURCES','RESEARCH','STATISTICS')[$i]
 New-BaraTestMedia "Card $i.png" "color=black@0:s=640x360,format=rgba" @('-vf',"drawbox=x=42:y=212:w=306:h=48:color=0x3785FF@0.85:t=fill:replace=1,drawtext=fontfile=.tools/testfont.ttf:text='$word':fontsize=25:x=58:y=224:fontcolor=white",'-frames:v','1')
}
for($i=0;$i -lt 4;$i++){
 New-BaraTestMedia "Audio $i.wav" "sine=frequency=$($i*110+220):sample_rate=48000:duration=60" @('-af','volume=0.1')
}
