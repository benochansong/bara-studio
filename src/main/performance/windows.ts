import { execFile } from 'node:child_process'
import { join, isAbsolute } from 'node:path'
import type { GpuCounters } from '../../shared/performance/profile'
// No IPC parameters, paths or project data are interpolated. Only aggregate system counters leave this helper.
const counters = `
$ErrorActionPreference='Stop'
$m=Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory
$r=Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine
$g=@($r | Group-Object -Property {$_.Name -replace '^pid_[0-9]+_', ''} | ForEach-Object {
 [pscustomobject]@{name=$_.Name; use=($_.Group|Measure-Object -Property UtilizationPercentage -Sum).Sum}
})
function Get-BaraPeak([string]$match) {($g|Where-Object {$_.name -match $match}|Measure-Object -Property use -Maximum).Maximum}
$dedicated=$null
$shared=$null
if ($m) {
 $dedicated=($m|Measure-Object -Property DedicatedUsage -Sum).Sum
 $shared=($m|Measure-Object -Property SharedUsage -Sum).Sum
}
@{
 gpu=Get-BaraPeak 'engtype_'
 encode=Get-BaraPeak 'engtype_VideoEncode'
 decode=Get-BaraPeak 'engtype_VideoDecode'
 compute=Get-BaraPeak 'engtype_Compute'
 dedicated=$dedicated
 shared=$shared
}|ConvertTo-Json -Compress`
export function parseCounters(json: string): GpuCounters {
  const o = JSON.parse(json)
  function value(k: string, memory = false) {
    const v = o[k]
    return typeof v === 'number' && Number.isFinite(v) && v >= 0
      ? memory
        ? Math.round(v / 1048576)
        : Math.min(100, v)
      : null
  }
  return {
    gpu: value('gpu'),
    videoEncode: value('encode'),
    videoDecode: value('decode'),
    compute: value('compute'),
    vramMiB: value('dedicated', true),
    sharedMiB: value('shared', true),
    sampledAt: Date.now()
  }
}
export class WindowsCounters {
  private last?: GpuCounters
  private next = 0
  private pending = false
  read(request: boolean) {
    const root = process.env.SystemRoot,
      now = Date.now()
    if (
      request &&
      !this.pending &&
      now >= this.next &&
      process.platform === 'win32' &&
      root &&
      isAbsolute(root)
    ) {
      this.pending = true
      execFile(
        join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        ['-NoLogo', '-NonInteractive', '-NoProfile', '-Command', counters],
        { windowsHide: true, timeout: 15000, maxBuffer: 16384, encoding: 'utf8' },
        (err, out) => {
          this.pending = false
          this.next = Date.now() + 12000
          try {
            this.last = err ? undefined : parseCounters(out)
          } catch {
            this.last = undefined
          }
          if (!this.last) this.next = Date.now() + 120000
        }
      )
    }
    return this.last && now - this.last.sampledAt < 30000 ? this.last : undefined
  }
}
