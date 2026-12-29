param([string]$FFmpeg = 'ffmpeg')
$ErrorActionPreference='Stop'
$path = Join-Path $PWD '.tools\advanced.mp4'
if(!(Test-Path -LiteralPath $path)){
 New-Item -ItemType Directory -Force -Path '.tools' | Out-Null
 Copy-Item -LiteralPath 'C:\Windows\Fonts\consolab.ttf' -Destination '.tools\testfont.ttf'
 & $FFmpeg -nostdin -loglevel error -f lavfi -i 'color=c=0x182843:s=640x360:r=30:d=60' -f lavfi -i 'sine=frequency=330:sample_rate=48000:duration=60' -vf "drawbox=x=68:y=78:w=4:h=168:color=0x46decd:t=fill,drawtext=fontfile=.tools/testfont.ttf:text='BARA   /   FIELD NOTES':fontsize=24:x=98:y=85:fontcolor=0x7abbff,drawtext=fontfile=.tools/testfont.ttf:text='FRAME %{n}':fontsize=64:x=98:y=144:fontcolor=white,drawtext=fontfile=.tools/testfont.ttf:text='|':fontsize=44:x='mod(t*70,640)':y=280:fontcolor=0x46decd" -af volume=0.1 -c:v libx264 -preset ultrafast -g 30 -pix_fmt yuv420p -c:a aac $path
 if($LASTEXITCODE){throw 'Could not create the test clip'}
}
