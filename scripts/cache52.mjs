import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
mkdirSync('reports', { recursive: true })
const out = 'reports/cache-safety-report.json'
execFileSync(
  process.execPath,
  [
    'node_modules/vitest/vitest.mjs',
    'run',
    'tests/unit/cache52.test.ts',
    '--testTimeout=90000',
    '--reporter=json',
    '--outputFile=' + out
  ],
  { stdio: 'inherit', windowsHide: true }
)
const detail = JSON.parse(readFileSync(out, 'utf8'))
const results = detail.testResults
  .flatMap((x) => x.assertionResults)
  .filter((x) => /invalidation|corruption|identity/.test(x.title))
if (!results.length || !detail.success) throw Error('Invalid report')
writeFileSync(
  'reports/cache-invalidation-report.json',
  JSON.stringify({ startTime: detail.startTime, results }, null, 2)
)
console.log(detail.numPassedTests, 'passed', detail.numPendingTests, 'pending')
