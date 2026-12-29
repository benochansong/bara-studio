import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { basename } from 'node:path'
const suite = process.argv[2]
const base = 'test-output/Phase50'
mkdirSync(base, { recursive: true })
const run = (args, extra = {}) => {
  const result = spawnSync(process.execPath, args, {
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, BARA_SLOW_UI: '1', ...extra }
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
const vitest = (name, extra) =>
  run(
    ['node_modules/vitest/vitest.mjs', 'run', 'tests/phase50' + name + '.test.ts', '--reporter=verbose'],
    extra
  )
if (suite === 'production') {
  for (const BARA_CASE of ['A', 'B', 'C', 'DataFilm', 'Shorts']) vitest('Render', { BARA_CASE })
  vitest('Delivery', { BARA_CASE: 'Covers' })
} else if (suite === 'smoke' || suite === 'recovery') {
  const folder = mkdtempSync(base + '/' + (suite === 'smoke' ? 'Smoke-' : 'Recovery-'))
  console.log('Output', folder)
  const extra = suite === 'smoke' ? { BARA_SMOKE_RUN: basename(folder) } : {}
  run(['node_modules/electron-vite/bin/electron-vite.js', 'build'])
  run(
    [
      'node_modules/@playwright/test/cli.js',
      'test',
      '--workers=1',
      '--output=.tools/' + basename(folder),
      ...(suite === 'smoke'
        ? ['phase50.spec.ts']
        : [
            'creator.spec.ts',
            'files.spec.ts',
            'rankingRecovery.spec.ts',
            'thumbnail.spec.ts',
            '-g',
            'Batch · pause|Cancel, resume|guard close|interrupted checkpoint|recover autosaved'
          ])
    ],
    extra
  )
  if (suite === 'smoke') vitest('Delivery', extra)
} else throw Error('Choose smoke, production or recovery')
