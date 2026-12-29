import { execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync,
  statSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  constants
} from 'node:fs'
import { join, resolve, relative } from 'node:path'
import { createHash } from 'node:crypto'
import { loadImage } from '@napi-rs/canvas'
import assert from 'node:assert/strict'
const root = 'test-output/Phase50',
  bin = 'resources/ffmpeg/win32-x64'
const ff = resolve(bin, 'ffmpeg.exe'),
  fp = resolve(bin, 'ffprobe.exe')
const opts = { windowsHide: true, maxBuffer: 64 * 1024 ** 2 }
const rel = (p) => relative('.', p).replaceAll('\\', '/')
const check = process.argv.includes('--available')
const smoke =
  readdirSync(root)
    .filter(
      (n) =>
        /^Smoke-[a-zA-Z0-9]+$/.test(n) &&
        existsSync(join(root, n, 'preview-comparison.json')) &&
        existsSync(join(root, n, 'Offline/Images/Quality.json'))
    )
    .sort((a, b) => statSync(join(root, b)).mtimeMs - statSync(join(root, a)).mtimeMs)[0] || 'Smoke'
const rows = [
  [smoke + '/Offline', 'BARA STUDIO OFFLINE PRODUCTION TEST', 1800],
  ...['01', '02'].map((n) => [smoke + '/Offline_Shorts_' + n, 'Offline_Shorts_' + n, 900]),
  ...Array.from({ length: 10 }, (_, i) => {
    const id = 'Career_Rank_' + String(i + 1).padStart(2, '0') + '_Shorts'
    return [id, id, i === 0 ? 1800 : 1350]
  }),
  ...['3', '10'].map((k) => ['Career_TOP' + k + '_Shorts', 'Career_TOP' + k + '_Shorts', 1800]),
  ['BARA_CAREER_TOP10_QA', 'BARA_Career_TOP10_15min', 27000],
  ['BARA_BALANCED_GROWTH_QA', 'BARA_Balanced_Growth_09m22s', 16860],
  ['TechData', 'BARA_Tech_Documentary_20min', 36000]
]
const control = 'BARA_TECH_DOCUMENTARY_QA'
if (existsSync(join(root, control, 'Exports', 'BARA_Tech_Documentary_20min.mp4')))
  rows.push([control, 'BARA_Tech_Documentary_20min', 36000])
const index = [],
  unavailable = [],
  cache = '.tools/phase50-probes'
mkdirSync(cache, { recursive: true })
mkdirSync('reports', { recursive: true })
function audio(file) {
  const a = spawnSync(
    ff,
    [
      '-nostdin',
      '-hide_banner',
      '-nostats',
      '-loglevel',
      'info',
      '-xerror',
      '-i',
      file,
      '-vn',
      '-af',
      'ebur128=peak=true:framelog=verbose,astats=metadata=0:measure_perchannel=none:measure_overall=Peak_level+Number_of_samples',
      '-f',
      'null',
      '-'
    ],
    { ...opts, encoding: 'utf8' }
  )
  if (a.status !== 0) throw Error(a.stderr?.slice(-350))
  const num = (r) => {
    const v = Number(a.stderr.match(r)?.[1])
    return Number.isFinite(v) ? v : null
  }
  return {
    integratedLUFS: num(/I:\s+(-?[\d.]+) LUFS/),
    truePeakDbTP: num(/Peak:\s+(-?[\d.]+) dBFS/),
    peakDb: num(/Peak level dB:\s+(-?[\d.]+)/),
    decodedSamples: num(/Number of samples:\s+(\d+)/)
  }
}
function pulses(file) {
  const pcm = execFileSync(
    ff,
    ['-v', 'error', '-xerror', '-i', file, '-vn', '-ar', '48000', '-ac', '1', '-f', 's16le', '-'],
    opts
  )
  const y = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2)
  return [0.5, 30.5, 59.5].map((t) => {
    const wanted = t * 48000
    let i = wanted - 12000
    while (i < wanted + 12000 && Math.abs(y[i]) < 400) i++
    return { wanted, firstAbove400: i, deltaSamples: i - wanted, deltaFrames: (i - wanted) / 1600 }
  })
}
function inspect(file, n, vertical) {
  const bytes = statSync(file).size
  const digest = createHash('sha256').update(readFileSync(file)).digest('hex')
  const meta = join(cache, digest + '.json')
  let m
  if (existsSync(meta)) m = JSON.parse(readFileSync(meta, 'utf8'))
  else {
    console.log('decode', rel(file))
    const data = JSON.parse(
      execFileSync(
        fp,
        ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file],
        opts
      )
    )
    const v = data.streams.find((s) => s.codec_type === 'video'),
      a = data.streams.find((s) => s.codec_type === 'audio')
    const seconds = Number(data.format.duration)
    m = {
      sha256: digest,
      bytes,
      seconds,
      frames: v ? Number(v.nb_read_frames) : null,
      width: v?.width,
      height: v?.height,
      fps: v?.avg_frame_rate,
      codec: v?.codec_name,
      videoStart: v && Number(v.start_time),
      videoSeconds: v && Number(v.duration),
      audio: a.codec_name,
      rate: Number(a.sample_rate),
      channels: a.channels,
      audioStart: Number(a.start_time || 0),
      audioSeconds: Number(a.duration),
      ...audio(file)
    }
    if (n === 1800 && !vertical) m.sync = pulses(file)
    writeFileSync(meta, JSON.stringify(m, null, 2))
  }
  const errors = []
  if (
    n &&
    (m.frames !== n ||
      m.width !== (vertical ? 1080 : 1920) ||
      m.height !== (vertical ? 1920 : 1080) ||
      m.fps !== '30/1' ||
      m.codec !== 'h264' ||
      m.audio !== 'aac' ||
      Math.abs(m.seconds - n / 30) > 1 / 30 ||
      Math.abs(m.videoSeconds - m.audioSeconds) > 1 / 30 ||
      Math.abs(m.videoStart - m.audioStart) > 1 / 30)
  )
    errors.push('format/time')
  if (m.rate !== 48000 || m.channels !== 2 || m.peakDb === null || m.peakDb >= 0) errors.push('audio')
  if (m.sync?.some((t) => Math.abs(t.deltaFrames) > 1)) errors.push('sync')
  index.push({ file: rel(file), ...m, expectedFrames: n, errors })
  console.log(rel(file), m.frames, m.peakDb, m.integratedLUFS, errors)
}
for (const [id, name, n] of rows) {
  const dir = join(root, id),
    file = join(dir, id === smoke + '/Offline' ? '02_Video' : 'Exports', name + '.mp4')
  if (!existsSync(file)) {
    unavailable.push(id)
    continue
  }
  const vertical = id.includes('Shorts')
  inspect(file, n, vertical)
  const folder = join(dir, 'Images')
  const images = existsSync(folder) ? readdirSync(folder).filter((x) => /\.(?:jpg|png)$/.test(x)) : []
  if (id !== control && images.length !== (vertical ? 1 : 3)) unavailable.push(id + ' / artwork')
  for (const f of images) {
    const file = join(folder, f),
      bytes = readFileSync(file),
      i = await loadImage(bytes)
    const format =
      bytes.readUInt16BE(0) === 0xffd8 ? 'jpg' : bytes.readUInt32BE(0) === 0x89504e47 ? 'png' : 'unknown'
    const valid =
      f.endsWith('.' + format) &&
      i.width > 0 &&
      i.height > 0 &&
      (vertical ? i.width * 16 === i.height * 9 : i.height * 16 === i.width * 9)
    index.push({
      file: rel(file),
      bytes: bytes.length,
      format,
      width: i.width,
      height: i.height,
      errors: valid ? [] : ['image']
    })
  }
  const project = join(dir, id.split('/').at(-1) + '.barastudio')
  if (!existsSync(project)) unavailable.push(id + ' / project')
  else {
    const p = JSON.parse(readFileSync(project, 'utf8')).project
    const missing = p.mediaAssets.filter(
      (a) => !existsSync(a.absolutePath) || statSync(a.absolutePath).size !== a.bytes
    )
    index.push({
      file: rel(project),
      bytes: statSync(project).size,
      media: p.mediaAssets.length,
      errors: missing.length ? ['missing media'] : []
    })
  }
}
const folder = join(root, 'Mixer')
mkdirSync(folder, { recursive: true })
for (const name of ['Narration', 'Background_Music', 'Sound_Effects', 'Ambient_Sound', 'Master_Mix']) {
  const source = join('test-output/BARA_AUDIO_MIXER_DEMO/Exports', name + '.wav')
  const file = join(folder, ({ Ambient_Sound: 'Ambience', Master_Mix: 'Final_Mix' }[name] || name) + '.wav')
  if (!existsSync(file)) copyFileSync(source, file, constants.COPYFILE_EXCL)
  assert(readFileSync(file).equals(readFileSync(source)))
  inspect(file, null, false)
  index.at(-1).source = rel(source)
}
const other = []
if (!check) {
  const directories = rows.map(([id]) => id).concat([smoke + '/Input'])
  const known = new Set(index.map((v) => v.file))
  for (const d of directories)
    for (const f of readdirSync(join(root, d), { recursive: true })) {
      const file = join(root, d, f),
        s = statSync(file)
      if (s.isFile() && !known.has(rel(file))) other.push({ file: rel(file), bytes: s.size })
    }
}
const result = { smoke, control, checked: new Date().toISOString(), unavailable, index, other }
const failed = index.filter((x) => x.errors.length)
writeFileSync(
  check ? '.tools/manifest50.tmp.json' : 'reports/output-manifest.json',
  JSON.stringify(result, null, 2)
)
console.log(
  'checked',
  index.length,
  'failed',
  failed.map((v) => v.file),
  'not found',
  unavailable
)
if (!check) assert.equal(failed.length + unavailable.length, 0)
