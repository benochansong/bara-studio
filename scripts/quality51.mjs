import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const root = 'test-output/Phase51',
  read = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
const delivery = read('reports/production-results.json').results
const file = 'reports/quality-comparison.json',
  results = existsSync(file) ? read(file) : {}
const hash = async (file) => {
  const h = createHash('sha256')
  for await (const data of createReadStream(file)) h.update(data)
  return h.digest('hex')
}
const stems = [
  'BARA_PERFORMANCE_1080P',
  'BARA_PERFORMANCE_4K',
  'BARA_PERFORMANCE_CAREER',
  'BARA_PERFORMANCE_DOCUMENTARY'
]
const selected = process.argv.slice(2)
const all = readdirSync(root).filter((n) => stems.includes(n) || n.startsWith('Career_'))
let errors = 0,
  checked = 0
function launch(args) {
  const p = spawnSync(ff, ['-nostdin', '-hide_banner', '-nostats', '-xerror', ...args], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 900000,
    maxBuffer: 2 ** 24
  })
  if (p.status !== 0) throw Error(p.stderr?.slice(-500) || p.error?.message)
  return p
}
for (const dir of all) {
  const key = 'ABCD'[stems.indexOf(dir)] || 'E'
  if (selected.length && !selected.includes(key)) continue
  const base = join(root, dir),
    out = join(base, 'Exports')
  if (!existsSync(out)) continue
  const source = key === 'C' ? 'BARA_CAREER_TOP10_QA' : key === 'D' ? 'TechData' : dir
  const ref = 'AB'.includes(key)
    ? join(out, key + '_before.mp4')
    : delivery.find((d) => d.id === source)?.output
  if (!ref || !existsSync(ref)) throw Error('Reference unavailable ' + dir)
  const reference = await hash(ref)
  for (const item of readdirSync(out).filter((n) => n.endsWith('.mp4') && !n.endsWith('_before.mp4'))) {
    const path = join(out, item).replaceAll('\\', '/'),
      digest = await hash(path)
    const label = item.slice(0, -4)
    if (results[label]?.digest === digest && results[label].reference === reference && results[label].pass) {
      checked++
      continue
    }
    console.log('inspect', label)
    const report = read(join(base, 'Reports', label + '.json'))
    const meta = JSON.parse(
      (() => {
        const p = spawnSync(
          ff.replace('ffmpeg.exe', 'ffprobe.exe'),
          ['-v', 'error', '-show_streams', '-of', 'json', path],
          { windowsHide: true, encoding: 'utf8' }
        )
        return p.stdout
      })()
    )
    const video = meta.streams.find((s) => s.codec_type === 'video'),
      audio = meta.streams.find((s) => s.codec_type === 'audio')
    const result = {
      file: path,
      digest,
      reference,
      encoder: report.encoder,
      bytes: statSync(path).size,
      renderMs: report.elapsedMs,
      frames: Number(video.nb_frames),
      resolution: [video.width, video.height],
      rate: video.avg_frame_rate,
      seconds: Number(video.duration),
      audioSeconds: Number(audio.duration),
      samplesHz: Number(audio.sample_rate),
      metrics: report.performance,
      source: ref.replaceAll('\\', '/')
    }
    const exactAudio = (f) =>
      launch([
        '-v',
        'error',
        '-i',
        f,
        '-map',
        '0:a:0',
        '-c:a',
        'pcm_s16le',
        '-f',
        'hash',
        '-hash',
        'sha256',
        '-'
      ]).stdout.trim()
    result.sameDecodedAudio = exactAudio(ref) === exactAudio(path)
    const select =
      "select='not(mod(n,30))+eq(n,101)+eq(n,1647)+eq(n,1655)+eq(n,1662)',setpts=PTS-STARTPTS,split"
    const fx = '[0:v]' + select + '[a][b];[1:v]' + select + '[c][d];[a][c]psnr[p];[b][d]ssim[s]'
    const readMetric = (data, re) => {
      const x = data.match(re)?.[1]
      if (x === 'inf') return 'infinite'
      if (!x) throw Error(data.slice(-600))
      return Number(x)
    }
    const proc = launch([
      '-threads',
      '3',
      '-i',
      ref,
      '-threads',
      '3',
      '-i',
      path,
      '-filter_complex_threads',
      '2',
      '-filter_complex',
      fx,
      '-map',
      '[p]',
      '-map',
      '[s]',
      '-an',
      '-fps_mode',
      'passthrough',
      '-f',
      'null',
      '-'
    ])
    result.psnr = readMetric(proc.stderr, /average:([\d.]+|inf)/)
    result.ssim = readMetric(proc.stderr, /All:([\d.]+)/)
    result.pass =
      result.ssim > 0.94 &&
      result.frames === report.frames &&
      result.rate === '30/1' &&
      result.samplesHz === 48000 &&
      Math.abs(result.seconds - result.audioSeconds) <= 1 / 30 &&
      result.sameDecodedAudio &&
      result.resolution.join('x') === (key === 'B' ? '3840x2160' : key === 'E' ? '1080x1920' : '1920x1080')
    console.log(label, result.ssim, result.psnr, result.sameDecodedAudio, result.pass)
    results[label] = result
    if (!result.pass) errors++
    checked++
    writeFileSync(file, JSON.stringify(results, null, 2))
  }
}
if (!checked || errors) throw Error('Check quality metrics: ' + checked + ' checked, ' + errors + ' flags')
