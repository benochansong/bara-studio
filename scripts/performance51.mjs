import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const args = process.argv.slice(2)
const run = (args, opt = {}) => {
  const r = spawnSync(process.execPath, args, {
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, ...opt }
  })
  if (r.status !== 0) process.exit(r.status || 1)
}
if (args[0] === 'preview') {
  mkdirSync('.tools', { recursive: true })
  run(['node_modules/electron-vite/bin/electron-vite.js', 'build'])
  run(
    [
      'node_modules/@playwright/test/cli.js',
      'test',
      'performance51.spec.ts',
      '--workers=1',
      '--output=' + mkdtempSync(join('.tools', 'play51-'))
    ],
    { BARA_SLOW_UI: '1', BARA_BENCH_UI: '1' }
  )
} else if (args[0] === 'render') {
  const mode = args[1] || 'optimized'
  if (!['optimized', 'hybrid', 'cpu', 'amf', 'qsv', 'nvenc', 'auto'].includes(mode))
    throw Error('Unknown encoder')
  const keys = args[2] || 'A,B'
  const list =
    keys === 'E'
      ? [
          ...Array.from(
            { length: 10 },
            (_, i) => 'Career_Rank_' + String(i + 1).padStart(2, '0') + '_Shorts'
          ),
          'Career_TOP3_Shorts',
          'Career_TOP10_Shorts'
        ]
      : keys.split(',')
  if (keys !== 'E' && list.some((k) => !['A', 'B', 'C', 'D'].includes(k))) throw Error('Invalid input')
  run(['node_modules/vitest/vitest.mjs', 'run', 'tests/benchmark51.test.ts', '--reporter=verbose'], {
    BARA_BENCH: mode,
    BARA_GROUP: list.join(',')
  })
} else throw Error('Choose preview or render')
