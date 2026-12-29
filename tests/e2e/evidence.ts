import { join } from 'node:path'
// Redirect legacy screenshot and measurement destinations during integrated QA.
export const evidencePath = (file: string) =>
  process.env.BARA_BENCH_UI
    ? join('reports', 'screenshots', 'Performance', file)
    : process.env.BARA_QA_REPORT
      ? join('reports', 'screenshots', file)
      : file
