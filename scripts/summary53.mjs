import { existsSync, readFileSync, writeFileSync } from 'node:fs'
function read(key) {
  return JSON.parse(readFileSync('reports/' + key + '.json', 'utf8'))
}
function save(key, data) {
  writeFileSync('reports/' + key + '.json', JSON.stringify(data, null, 2))
}
const stages = ['before', 'after', 'before-repeat', 'repeat']
const files = stages
  .filter((s) => existsSync('reports/large-project-' + s + '.json'))
  .map((s) => ({ stage: s, results: read('large-project-' + s) }))
for (const [key, fields] of Object.entries({
  loading: ['create', 'load'],
  saving: ['save', 'bytes', 'error'],
  memory: ['rssStart', 'rssEnd', 'peak']
})) {
  save(
    'project-' + key,
    files.map(({ stage, results }) => ({
      stage,
      measurements: results.map((x) => Object.fromEntries(['spec', ...fields].map((f) => [f, x[f]])))
    }))
  )
}
const saved = existsSync('reports/timeline-initial-rounds.json')
  ? read('timeline-initial-rounds').screens.filter((row) => row.stage.endsWith('-repeat'))
  : []
const runs = [
  'before',
  'after',
  ...(!saved.length ? ['before-repeat', 'after-repeat'] : []),
  'after-idle1',
  'before-idle1',
  'before-idle2',
  'after-idle2'
]
const screens = runs
  .filter((stage) => existsSync('reports/timeline-' + stage + '.json'))
  .map((stage) => {
    const { open, samples, initial, final, errors } = read('timeline-' + stage)
    const sorted = [...samples].sort((a, b) => a - b),
      n = sorted.length,
      mean = samples.reduce((a, b) => a + b, 0) / n
    return {
      stage,
      open,
      samples: n,
      initial,
      final,
      mean,
      median: (sorted[n / 2 - 1] + sorted[n / 2]) / 2,
      p95: sorted[Math.ceil(0.95 * n) - 1],
      max: sorted.at(-1),
      errors
    }
  })
screens.push(...saved)
const interactions = [
  'before-equal1',
  'before-equal2',
  'after-equal1',
  'after-equal2',
  'isolated1',
  'isolated2',
  'worker1',
  'worker2'
].filter((id) => existsSync('reports/interaction-' + id + '.json'))
if (!interactions.length && existsSync('reports/interaction-after.json')) interactions.push('after')
const comparison = interactions.map((id) => {
  const { open, mounted, rafPerSecond, snapshots, ...metrics } = read('interaction-' + id)
  const memory = snapshots.map((list) => list.reduce((sum, item) => sum + item.workingSetKiB, 0) / 1024)
  const rows = Object.fromEntries(
    ['scroll', 'click', 'zoomIn', 'zoomOut'].map((k) => {
      const { samples, ...stats } = metrics[k]
      return [k, { n: samples.length, ...stats }]
    })
  )
  return {
    id,
    open,
    mounted,
    rafPerSecond,
    ...rows,
    meanSampleMiB: memory.reduce((a, b) => a + b, 0) / memory.length,
    maxSampleMiB: Math.max(...memory)
  }
})
save('timeline-virtualization', {
  size: [1920, 1080],
  method: '32 scroll steps, two animation frame intervals per step in ms, not presented FPS',
  screens,
  comparisonMethod:
    '60 consecutive scroll rAF intervals, wheel and pointer wall times in ms, sum of app process working sets sampled four times (may double-count shared pages). before-equal = 52, after-equal = 53 prior to engine worker, isolated = prior build separate directory, worker = final build.',
  comparison
})
console.log(screens)
