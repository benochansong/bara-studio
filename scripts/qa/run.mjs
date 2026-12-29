import { spawnSync } from 'node:child_process'
import { revision } from './revision.mjs'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { record } from './record.mjs'
const target = process.argv[2]
const dirs = [
  'inventory',
  'unit',
  'integration',
  'e2e',
  'screenshots',
  'visual-comparison',
  'videos',
  'audio',
  'performance',
  'recovery',
  'packaging',
  'logs',
  'reports'
]
for (const d of dirs) mkdirSync(join('qa-results', d), { recursive: true })
const root = 'qa-results/reports/'
const hash = revision()
const npm = (...args) => [process.env.npm_execpath, ...args]
const vitest = (...files) => [
  'node_modules/vitest/vitest.mjs',
  'run',
  ...files,
  '--maxWorkers=2',
  '--testTimeout=180000'
]
const ui = (dir, ...files) => [
  'node_modules/@playwright/test/cli.js',
  'test',
  ...files,
  '--workers=1',
  '--output=qa-results/e2e/' + dir
]
const jobs = {
  inventory: [['scripts/qa/inventory.mjs'], ['scripts/qa/audit59.mjs']],
  typecheck: [npm('run', 'typecheck')],
  lint: [npm('run', 'lint')],
  unit: [
    [...vitest('tests/unit'), '--maxWorkers=3']
      .filter((a) => a !== '--maxWorkers=2')
      .concat('--reporter=json', '--outputFile=qa-results/unit/tests.json')
  ],
  integration: [
    vitest(
      'tests/unit/phase50.test.ts',
      'tests/unit/integration.test.ts',
      'tests/unit/oneclick.test.ts',
      'tests/unit/exchange56.test.ts',
      'tests/unit/scene57.test.ts',
      'tests/persistence59.test.ts'
    )
  ],
  timeline: [npm('run', 'test:timeline', '--', '--testTimeout=180000')],
  audio: [
    vitest(...['audio', 'sync', 'mixer', 'duck', 'pcmWave', 'fx'].map((x) => 'tests/unit/' + x + '.test.ts'))
  ],
  recovery: [vitest('tests/unit/recovery54.test.ts', 'tests/crash54.test.ts')],
  performance: [vitest('tests/stress53.test.ts', 'tests/lookups53.test.ts', 'tests/unit/cache52.test.ts')],
  i18n: [npm('run', 'i18n:check')],
  build: [npm('run', 'build')],
  e2e: [
    ui(
      'regression',
      'editor.spec.ts',
      'timeline.spec.ts',
      'locale55.spec.ts',
      'recovery54.spec.ts',
      'qaTour.spec.ts',
      'home60.spec.ts'
    )
  ],
  export: [vitest('tests/export59.test.ts', 'tests/combinations59.test.ts')],
  visual: [ui('compare', 'visual59.spec.ts')],
  package: [npm('run', 'verify:package'), npm('run', 'verify:installer'), npm('run', 'release:check')]
}
const redact = (s) =>
  s
    .replace(/\x1B\[[0-9;]*m/g, '')
    .replaceAll(process.cwd(), '.')
    .replaceAll(process.cwd().replaceAll('\\', '/'), '.')
    .replace(/[A-Za-z]:[\\/]Users[\\/][^\\/\r\n]+/gi, '<profile>')
function compare(name) {
  const path = root + name + '.json'
  if (!existsSync(path)) return { name, status: 'NOT_RUN' }
  const result = JSON.parse(readFileSync(path, 'utf8'))
  if (result.revision !== hash) return { name, status: 'STALE' }
  return result
}
function execute(name) {
  const path = root + name + '.json'
  const result = { name, revision: hash, started: new Date().toISOString(), status: 'RUNNING', commands: [] }
  const save = () => writeFileSync(path, JSON.stringify(result, null, 2))
  save()
  console.log(name, result.started)
  let log = ''
  for (const args of jobs[name]) {
    const cmd = spawnSync(process.execPath, args, {
      windowsHide: true,
      encoding: 'utf8',
      env: { ...process.env, BARA_SLOW_UI: '1' },
      maxBuffer: 32000000
    })
    const body = redact((cmd.stdout || '') + (cmd.stderr || '') + (cmd.error?.message || ''))
    log += body + '\n'
    result.commands.push({
      args: args[0] === process.env.npm_execpath ? ['npm', ...args.slice(1)] : args,
      exit: cmd.status,
      signal: cmd.signal
    })
    if (cmd.status !== 0) {
      console.error(body.slice(-1500))
      break
    }
  }
  result.ended = new Date().toISOString()
  result.status = result.commands.every((x) => x.exit === 0) ? 'PASS' : 'FAIL'
  if (name === 'unit' && result.status === 'PASS') {
    const parsed = JSON.parse(readFileSync('qa-results/unit/tests.json'))
    result.counts = {
      passed: parsed.numPassedTests,
      failed: parsed.numFailedTests,
      skipped: parsed.numPendingTests,
      total: parsed.numTotalTests
    }
  }
  writeFileSync('qa-results/logs/' + name + '.txt', log)
  console.log(name, result.status, result.ended)
  save()
  return result.status === 'PASS'
}
if (target === 'all' || target === 'report') {
  if (target === 'all') for (const name of Object.keys(jobs)) execute(name)
  const results = Object.keys(jobs).map(compare)
  const valid = results.every((x) => x.status === 'PASS') && revision() === hash
  const report = {
    date: new Date().toISOString(),
    platform: os.platform() + ' ' + os.release() + ' ' + os.arch(),
    node: process.version,
    revision: hash,
    version: JSON.parse(readFileSync('package.json', 'utf8')).version,
    valid,
    results
  }
  writeFileSync(root + 'QA_SUMMARY.json', JSON.stringify(report, null, 2))
  writeFileSync(
    root + 'QA_SUMMARY.md',
    [
      '# Local QA',
      report.date,
      report.platform,
      report.revision,
      '',
      'Automated groups only. Public release approval is separate.',
      '',
      ...results.map(
        (x) => '- ' + x.name + ' · ' + x.status + ' · ' + (x.commands?.map((c) => c.exit).join(', ') ?? '—')
      )
    ].join('\n')
  )
  record()
  if (!valid) process.exitCode = 1
} else if (!Object.hasOwn(jobs, target) || !execute(target)) process.exitCode = 1
