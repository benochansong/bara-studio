import { app, type BrowserWindow, dialog } from 'electron'
import { cpus, totalmem, freemem, release } from 'node:os'
import { statfs, writeFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { pressure } from '../../shared/performance/policy'
import type { HardwareProfile, PerformanceSample } from '../../shared/performance/profile'
import type { EngineState } from '../../shared/engine'

import { WindowsCounters } from './windows'
const MiB = 1048576
function ticks() {
  let total = 0,
    idle = 0
  for (const c of cpus()) {
    total += Object.values(c.times).reduce((x, y) => x + y, 0)
    idle += c.times.idle
  }
  return { total, idle }
}
export class HardwareMonitor {
  private windows = new WindowsCounters()
  private prior = ticks()
  private hardware?: HardwareProfile
  async detect() {
    const info = (await app.getGPUInfo('basic').catch(() => ({}))) as {
      gpuDevice?: Record<string, unknown>[]
    }
    const features = Object.fromEntries(Object.entries(app.getGPUFeatureStatus()))
    const processors = cpus()
    this.hardware = {
      platform: process.platform,
      osVersion: release(),
      architecture: process.arch,
      cpuModel: processors[0]?.model.trim() ?? '',
      logicalProcessors: processors.length,
      totalMiB: Math.round(totalmem() / MiB),
      detectedAt: Date.now(),
      graphics: Object.fromEntries(
        ['gpu_compositing', 'webgl', 'webgl2', 'webgpu', 'vulkan', 'video_decode', 'video_encode'].map(
          (k) => [k, features[k] ?? 'unknown']
        )
      ),
      adapters: (info.gpuDevice ?? []).map((a, i) => ({
        id: [a.vendorId, a.deviceId, i].join('-'),
        name: String(a.deviceString || a.vendorString || a.deviceId || 'unknown'),
        driver: String(a.driverVersion || 'unknown'),
        active: a.active === true,
        dedicatedMiB: null,
        sharedMiB: null
      }))
    }
    return this.hardware
  }
  async sample(folder: string, refresh = false, advanced = false): Promise<PerformanceSample> {
    const profile = (!refresh && this.hardware) || (await this.detect())
    const d = await statfs(folder).catch(() => statfs(dirname(folder)).catch(() => null))
    const next = ticks(),
      dt = next.total - this.prior.total,
      idle = next.idle - this.prior.idle
    this.prior = next
    const counters = this.windows.read(advanced || refresh)
    const free = Math.round(freemem() / MiB)
    return {
      profile,
      time: Date.now(),
      freeMiB: free,
      pressure: pressure(free, profile.totalMiB),
      diskMiB: d ? Math.round((d.bavail * d.bsize) / MiB) : null,
      cpu: dt > 0 ? Math.max(0, Math.min(100, Math.round(100 * (1 - idle / dt)))) : null,
      appMiB: Math.round(app.getAppMetrics().reduce((n, r) => n + r.memory.workingSetSize / 1024, 0)),
      gpu: counters?.gpu ?? null,
      vramMiB: counters?.vramMiB ?? null,
      counters
    }
  }
  async save(win: BrowserWindow, s: EngineState) {
    const pick = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
    if (pick.canceled || !pick.filePaths[0]) return false
    const value = {
      ...(await this.sample(s.temp)),
      ffmpeg: s.caps.ffmpeg?.version ?? null,
      runtime: s.caps.runtime,
      tests: s.caps.tests,
      prefs: s.prefs,
      jobs: s.jobs.map((j) => ({
        kind: j.kind,
        status: j.status,
        frames: j.frames,
        encoder: j.encoder,
        decoder: j.decoder,
        metrics: j.performance,
        bytes: j.bytes
      }))
    }
    await writeFile(
      join(pick.filePaths[0], 'BARA-performance-' + Date.now() + '.json'),
      JSON.stringify(value, null, 2),
      { flag: 'wx' }
    )
    return true
  }
}
