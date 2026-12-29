import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const read = (p) => JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''))
const report = (n) => read('reports/' + n + '.json')
const save = (n, v) => writeFileSync('reports/' + n + '.json', JSON.stringify(v, null, 2) + '\n')
const prev = report('performance-before'),
  preview = report('preview-performance'),
  quality = report('quality-comparison')
const rows = [],
  root = 'test-output/Phase51'
const total = (a, f) => a.reduce((t, r, i) => t + f(r, i), 0)
const median = (a) => {
  const b = [...a].sort((x, y) => x - y)
  return a.length ? (b[Math.floor((a.length - 1) / 2)] + b[Math.floor(a.length / 2)]) / 2 : null
}
const delta = (before, after) => ({
  before,
  after,
  reductionPct: (100 * (before - after)) / before,
  speedup: before / after
})
const sources = {
  A: 'BARA_PERFORMANCE_1080P',
  B: 'BARA_PERFORMANCE_4K',
  C: 'BARA_CAREER_TOP10_QA',
  D: 'TechData'
}
const baseline = {}
for (const k of ['A', 'B']) {
  const folder = join(root, sources[k]),
    file = k + '_before'
  baseline[k] = {
    ...read(join(folder, 'Reports', file + '-stats.json')),
    bytes: statSync(join(folder, 'Exports', file + '.mp4')).size
  }
}
save('performance-before', { ...prev, baseline51: baseline })
for (const [name, q] of Object.entries(quality)) {
  const id = name.slice(0, name.lastIndexOf('_'))
  const stats = read(join(q.file, '..', '..', 'Reports', name + '-stats.json'))
  const before = baseline[id] ?? prev.renders.find((x) => x.id === (sources[id] || id))
  if (!before) throw Error('Unknown reference ' + id)
  const ms = before.renderMs ?? before.ms
  rows.push({
    name,
    frames: q.frames,
    encoder: q.encoder,
    qualityPassed: q.pass,
    sameDecodedAudio: q.sameDecodedAudio,
    psnr: q.psnr,
    ssim: q.ssim,
    engineMs: delta(ms, stats.renderMs),
    bytes: [before.bytes, q.bytes],
    renderFps: (q.frames * 1000) / stats.renderMs,
    wallMs: stats.wallMs,
    compareWall: before.wallMs ? delta(before.wallMs, stats.wallMs) : null,
    preflightMs: stats.prepareMs,
    metrics: q.metrics
  })
}
const shorts = rows.filter((r) => r.name.startsWith('Career_') && r.name.endsWith('_amf'))
const batch = {
  count: shorts.length,
  expected: 12,
  frames: total(shorts, (r) => r.frames),
  sumEngineMs: shorts.length
    ? delta(
        total(shorts, (r) => r.engineMs.before),
        total(shorts, (r) => r.engineMs.after)
      )
    : null
}
const rendering = {
  basis:
    'Same timeline per pair. A and B measured pre-change. C,D,E use 50 production. Same PC, concurrent jobs and warmup vary. Encoder settings differ by device. Single-sample observations only. Engine includes final validation, excludes preflight. FFmpeg process time includes piped input: never sum timings. Batch is sum of jobs.',
  rows,
  batch
}
save('rendering-performance', rendering)
const samples = existsSync('.tools/samples51.tmp')
  ? read('.tools/samples51.tmp')
  : existsSync('reports/memory-performance.json')
    ? report('memory-performance').samples
    : []
const badCPU = samples.filter((s) => s.cpu > 100 || s.cpu < 0).length
const max = (k, d = 1) => {
  const a = samples.flatMap((s) =>
    typeof s[k] === 'number' && (k !== 'cpu' || (s[k] >= 0 && s[k] <= 100)) ? [s[k] / d] : []
  )
  return a.length ? Math.max(...a) : null
}
const memory = {
  basis:
    'Windows process group sampled every ~15 seconds. Includes concurrent work, not per task. GPU process counters are partial. Missing counts mean unknown.',
  privatePeakMiB: max('privateMiB'),
  invalidCpuSamplesExcluded: badCPU,
  peakCpu: max('cpu'),
  gpuDedicatedMiB: max('dedicatedBytes', 1048576),
  gpuSharedMiB: max('sharedBytes', 1048576),
  encode: max('encode'),
  decode: max('decode'),
  compute: max('compute'),
  samples
}
save('memory-performance', memory)
const playback = preview.samples.map(({ quality, seek, rows, width, delay }) => {
  const first = rows[0],
    last = rows.at(-1),
    elapsed = last.at - first.at
  return {
    quality,
    width,
    delay,
    seek,
    seekMedian: median(seek),
    frames: rows.length,
    observedFps: ((rows.length - 1) * 1000) / elapsed,
    presentGapMs: elapsed / (rows.length - 1),
    skipped: total(rows.slice(1), (r, i) => Math.max(0, r.n - rows[i].n - 1))
  }
})
const after = {
  environment: report('hardware-session').profile,
  comparison:
    'Different sessions and inputs for preview; no inferred FPS or memory speedup. Setup includes app launch, project creation and media import. Seek includes UI test polling. Skips reflect presented-frame observation only.',
  setupMs: preview.readyMs,
  launchOnlyMs: null,
  openOnlyMs: null,
  importOnlyMs: null,
  timelineOnlyMs: null,
  playback,
  rendering,
  memory: { ...memory, samples: memory.samples.length },
  graphics: report('graphics-stress'),
  audio: 'quality-comparison.json',
  preChange: prev.summary
}
save('performance-after', after)
console.table(
  rows.map((r) => [
    r.name,
    Math.round(r.engineMs.before),
    r.engineMs.after,
    Math.round(r.engineMs.reductionPct),
    r.qualityPassed,
    r.metrics?.hardwareDecodeFrames
  ])
)
console.log(
  batch,
  playback.map((x) => [x.quality, x.width, x.observedFps, x.skipped, x.seekMedian]),
  after.memory
)
