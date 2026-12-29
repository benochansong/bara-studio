import { spawn } from 'node:child_process'
import { join } from 'node:path'
// Only fixed source is executable. The locale and raster are stdin data.
const script = String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new()
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1' } | Select-Object -First 1
function Await-Result($op,$type) {
 $task=$asTask.MakeGenericMethod($type).Invoke($null,@($op))
 $task.GetAwaiter().GetResult()
}
$lang=[Console]::ReadLine()
$language=[Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime]::new($lang)
$engine=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]::TryCreateFromLanguage($language)
if (!$engine) {exit 8}
$stream=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime]::new()
$writer=[Windows.Storage.Streams.DataWriter,Windows.Foundation,ContentType=WindowsRuntime]::new($stream)
$writer.WriteBytes([Convert]::FromBase64String([Console]::In.ReadToEnd()))
$null=Await-Result $writer.StoreAsync() ([uint32])
$stream.Seek(0)
$decoderType=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
$decoder=Await-Result $decoderType::CreateAsync($stream) $decoderType
$bitmap=Await-Result $decoder.GetSoftwareBitmapAsync() ([Windows.Graphics.Imaging.SoftwareBitmap,Windows.Foundation,ContentType=WindowsRuntime])
$result=Await-Result $engine.RecognizeAsync($bitmap) ([Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime])
foreach($line in $result.Lines){[Console]::WriteLine($line.Text)}
`
export function ocr(lang: string, image: string, signal: AbortSignal) {
  const buf = Buffer.from(image, 'base64')
  if (
    process.platform !== 'win32' ||
    buf.length < 40 ||
    buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
    Math.max(buf.readUInt32BE(16), buf.readUInt32BE(20)) > 4000
  )
    throw Error('unsupported')
  return new Promise<string>((resolve, reject) => {
    const proc = spawn(
      join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, signal, timeout: 45000 }
    )
    let out = ''
    proc.stdout.setEncoding('utf8').on('data', (v) => {
      out += v
      if (out.length > 8000) proc.kill()
    })
    proc.stderr.resume()
    proc.stdin.on('error', () => {})
    proc.on('error', () => reject(Error('unsupported')))
    proc.on('close', (code) =>
      code === 0 && out.trim()
        ? resolve(out.trim())
        : reject(Error(code === 8 ? 'unsupported' : code ? 'worker' : 'missing'))
    )
    proc.stdin.end(lang + '\n' + image)
  })
}
