import { app } from 'electron'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'

// Count only this app's process IDs, reporting the busiest hardware engine.
export function busiest(csv: string, pids: number[]) {
  const rows = csv
    .trim()
    .split(/\r?\n/)
    .filter((s) => s.startsWith('"'))
    .map((s) => s.slice(1, -1).split('","'))
  if (rows.length < 2) return null
  const engines = new Map<string, number>()
  rows[0].forEach((col, i) => {
    const key = /pid_(\d+)_(.+?)_engtype_/i.exec(col),
      n = Number(rows.at(-1)![i]?.replace(',', '.'))
    if (!key || !pids.includes(Number(key[1])) || !Number.isFinite(n) || n < 0) return
    engines.set(key[2], (engines.get(key[2]) ?? 0) + n)
  })
  return engines.size ? Math.min(100, Math.max(...engines.values())) : null
}
async function measure() {
  const list = app.getAppMetrics()
  let gpu: number | null = null
  if (process.platform === 'win32' && process.env.SystemRoot)
    try {
      const { stdout } = await promisify(execFile)(
        join(process.env.SystemRoot, 'System32', 'typeperf.exe'),
        ['\\GPU Engine(*)\\Utilization Percentage', '-sc', '1'],
        { windowsHide: true, timeout: 5500, maxBuffer: 8 * 1024 * 1024 }
      )
      gpu = busiest(
        stdout,
        list.map((a) => a.pid)
      )
    } catch {
      /* localized or inaccessible counters */
    }
  const sum = (fn: (item: Electron.ProcessMetric) => number) => list.reduce((a, b) => a + fn(b), 0)
  return { cpu: sum((a) => a.cpu.percentCPUUsage), gpu, memory: sum((a) => a.memory.workingSetSize) / 1024 }
}
let busy: ReturnType<typeof measure> | undefined
export function diagnostics() {
  return (busy ??= measure().finally(() => {
    busy = undefined
  }))
}
