export type GPUAdapter = {
  id: string
  name: string
  driver: string
  active: boolean
  dedicatedMiB: number | null
  sharedMiB: number | null
}
export type HardwareProfile = {
  platform: string
  osVersion: string
  architecture: string
  cpuModel: string
  logicalProcessors: number
  totalMiB: number
  detectedAt: number
  graphics: Record<string, string>
  adapters: GPUAdapter[]
}
export type GpuCounters = {
  gpu: number | null
  vramMiB: number | null
  videoEncode: number | null
  videoDecode: number | null
  compute: number | null
  sharedMiB: number | null
  sampledAt: number
}
export type PerformanceSample = {
  profile: HardwareProfile
  time: number
  freeMiB: number
  pressure: string
  diskMiB: number | null
  cpu: number | null
  appMiB: number
  counters?: GpuCounters
  gpu: number | null
  vramMiB: number | null
}
