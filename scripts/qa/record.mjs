import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
const read = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : undefined)
const q = 'qa-results'
const reports = join(q, 'reports')
const load = (file) => read(join(reports, file + '.json'))
const base = 'release/reports'
function times(series) {
  const mb = series.map((r) => (r.memory ?? r.metrics).reduce((n, m) => m.kb + n, 0) / 1024)
  const median = (a) => a.toSorted((a, b) => a - b)[Math.floor(a.length / 2)]
  const quarter = Math.max(1, Math.floor(mb.length / 4))
  const end = series.at(-1)
  return {
    seconds: end.seconds,
    cycles: end.i,
    frame: end.frame,
    count: series.length,
    errors: end.errors,
    firstMiB: mb[0],
    lastMiB: mb.at(-1),
    peakMiB: Math.max(...mb),
    medianEarly: median(mb.slice(0, quarter)),
    medianLate: median(mb.slice(-quarter)),
    firstHeap: series[0].heap,
    lastHeap: end.heap
  }
}
function newest(root, match) {
  const files = existsSync(root)
    ? readdirSync(root, { recursive: true })
        .filter((f) => match(f.replaceAll('\\', '/')))
        .map((f) => join(root, f))
    : []
  return files.map((f) => ({ f, t: statSync(f).mtimeMs })).sort((a, b) => b.t - a.t)[0]?.f
}
export function record() {
  mkdirSync(reports, { recursive: true })
  const summary = load('QA_SUMMARY')
  const meta = [
    'BARA STUDIO ' + summary.version + ' · ' + summary.date + ' · ' + summary.platform,
    '',
    'Source SHA-256 ' + summary.revision,
    '',
    'Command and log details in QA_SUMMARY.json and ../logs. Supplementary evidence has independent dates.'
  ].join('\n')
  const save = (name, lines) =>
    writeFileSync(
      join(reports, name + '.md'),
      ['# ' + name.replaceAll('_', ' '), meta, '', ...lines].join('\n') + '\n'
    )
  const status = (name) => summary.results.find((x) => x.name === name)?.status ?? 'NOT_RUN'
  const rows = summary.results.map(
    (x) =>
      '- ' +
      x.name +
      ' · ' +
      x.status +
      ' · ' +
      (x.started ?? '—') +
      ' → ' +
      (x.ended ?? '—') +
      ' · ' +
      (x.commands?.map((c) => c.exit ?? c.signal).join(', ') ?? '—')
  )
  const unit = summary.results.find((x) => x.name === 'unit')
  save('REGRESSION_REPORT', [
    ...rows,
    '',
    JSON.stringify(unit?.counts ?? {}),
    '',
    'Expected zero exits from each command on the same revision. Missing, stale and failed groups block approval.'
  ])
  const matrix = read('docs/qa/FEATURE_TRACEABILITY_MATRIX.json')
  if (matrix)
    save('FEATURE_MATRIX', [
      JSON.stringify(matrix.summary),
      '',
      '[01–58](../../docs/qa/FEATURE_TRACEABILITY_MATRIX.md) · [Evidence](../../docs/qa/FEATURE_TRACEABILITY_MATRIX.json)',
      'Counts refer to historical feature samples. This run is recorded separately.'
    ])
  const perf = join(q, 'performance')
  const metrics = []
  for (const key of ['monitor', 'editing']) {
    const path = newest(perf, (s) => s.endsWith('/' + key + '.jsonl'))
    if (!path) continue
    const data = readFileSync(path, 'utf8')
      .trim()
      .split('\n')
      .filter((line) => line.trim().endsWith('}'))
      .map((line) => JSON.parse(line))
    if (data.length)
      metrics.push({ key, path: relative(q, path), recorded: statSync(path).mtime, ...times(data) })
  }
  writeFileSync(join(reports, 'MEMORY_REPORT.json'), JSON.stringify(metrics, null, 2))
  save('MEMORY_REPORT', [
    'Actual elapsed time only. A process working set includes shared pages and is not dedicated GPU memory. These samples do not prove absence of leaks.',
    '',
    ...metrics.map(
      (x) =>
        '- ' +
        x.key +
        ' · ' +
        x.seconds +
        's · ' +
        (x.cycles ?? x.frame) +
        ' · ' +
        x.count +
        ' samples · total working set from ' +
        x.firstMiB.toFixed(1) +
        ' to ' +
        x.lastMiB.toFixed(1) +
        ' MiB, peak ' +
        x.peakMiB.toFixed(1) +
        ' MiB · ' +
        x.errors +
        ' errors · ' +
        x.path
    )
  ])
  const video = join(q, 'videos')
  const movies = []
  for (const name of [
    'Edit',
    'Shorts',
    'UHD',
    'Kinetic',
    'Sync',
    'Newssue',
    'Growth',
    'Kido',
    'Career',
    'Mechanics'
  ]) {
    const path = newest(video, (s) => s.endsWith('/' + name + '/validation.json'))
    if (!path) continue
    const data = read(path)
    const file = join(path, '..', 'Exports', name + '.mp4')
    if (!existsSync(file)) continue
    movies.push({ ...data, file: relative(q, file), date: statSync(file).mtime, size: statSync(file).size })
  }
  writeFileSync(join(reports, 'RENDER_VALIDATION.json'), JSON.stringify(movies, null, 2))
  const delta = read(join(q, 'visual-comparison/measurements.json')) ?? []
  save('RENDER_VALIDATION', [
    'Export ' +
      status('export') +
      ' · monitor ' +
      status('visual') +
      ' · visual references in ../visual-comparison',
    'RGB MAE limit 8, lower third 12. Frames ' +
      delta.length +
      (delta.length
        ? ' · max ' +
          Math.max(...delta.map((r) => r.mae)).toFixed(3) +
          ' / ' +
          Math.max(...delta.map((r) => r.bottom)).toFixed(3)
        : ''),
    '',
    ...movies.map(
      ({ streams: [v], file, elapsedMs, date }) =>
        '- ' +
        file +
        ' · ' +
        v.width +
        '×' +
        v.height +
        ' · ' +
        v.avg_frame_rate +
        ' · ' +
        v.nb_read_frames +
        ' frames · ' +
        v.duration +
        's · ' +
        elapsedMs +
        ' ms · ' +
        date.toISOString()
    )
  ])
  const sync = newest(video, (s) => s.endsWith('/sync.json'))
  const stems = newest(video, (s) => s.endsWith('/Stems/checked.json'))
  save('AUDIO_VALIDATION', [
    'Audio ' +
      status('audio') +
      ' · export ' +
      status('export') +
      '. Signals should be within one frame at 30 fps. Post-pan WAV stems should have 192000 sample pairs each.',
    '',
    ...((sync && read(sync)) || []).map(
      (x) => '- ' + x.seconds + 's · ' + x.ms.toFixed(3) + ' ms · visual onset ' + x.onset
    ),
    '',
    ...((stems && read(stems)) || []).map(
      (x) => '- ' + x.track + ' · ' + x.samples + ' · peak ' + x.peak.toFixed(5)
    )
  ])
  const levels = newest(join(q, 'integration'), (s) => s.endsWith('/levels.json'))
  save('PERFORMANCE_REPORT', [
    'Performance ' +
      status('performance') +
      '. File parsing excludes UI startup. Structural tests are not full-length renders.',
    '',
    ...((levels && read(levels)) || []).map(
      (r) =>
        '- ' +
        r.n +
        ' clips · ' +
        r.keys +
        ' keys · ' +
        r.bytes +
        ' bytes · save ' +
        r.saveMs.toFixed(1) +
        ' ms · read ' +
        r.openMs.toFixed(1) +
        ' ms · select/edit ' +
        r.selectAndEditMs.toFixed(1) +
        ' ms'
    )
  ])
  save('RECOVERY_VALIDATION', [
    'Recovery ' + status('recovery') + ' · GUI ' + status('e2e'),
    '',
    'Partial writes, sync and commit interruptions in disposable profiles. Original preservation and separate restoration required. No physical power failure simulated.',
    '[Recovery](../logs/recovery.txt) · [GUI](../logs/e2e.txt)'
  ])
  const life = read(join(base, 'LIFECYCLE.json')),
    manifest = read(join(base, 'BUILD_MANIFEST.json')),
    app = read(join(base, 'PACKAGED_TEST.json'))
  save('INSTALLER_VALIDATION', [
    'Package ' + status('package'),
    '',
    'Current ASAR ' + (manifest?.asar ?? 'unknown'),
    '',
    'Packaged output matches ASAR · ' +
      Boolean(app?.asar && manifest?.asar === app.asar) +
      ' · ' +
      (app?.frames ?? 0) +
      ' frames.',
    '',
    'Latest isolated lifecycle (independent of current revision unless checked by release report)',
    '',
    ...(life?.steps ?? []).map((x) => '- ' + x.mode + ' · ' + x.ms + ' ms')
  ])
}
