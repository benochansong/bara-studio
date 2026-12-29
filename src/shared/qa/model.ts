import { z } from 'zod'
export const action = z.enum(['environment', 'detect', 'hardware', 'models', 'import', 'render', 'save'])
export const query = z.strictObject({ op: action, ko: z.boolean() })
export type Action = z.infer<typeof action>
export type Check = 'ready' | 'limited' | 'setup' | 'unavailable' | 'error' | 'unknown'
export type Snapshot = {
  at: string
  version: string
  mode: 'dev' | 'built' | 'packaged'
  platform: string
  cpu: string
  gpu: string
  ram: number
  free: number | null
  fonts: string[]
  probe: string
  ff: string
  engine: Check
  codecs: string[]
  hardware: Record<string, string>
  providers: { name: string; state: string; models: string[] }[]
  media: Check
  audio: Check
  render: Check
  pipeline: Check
  lastTest?: { action: Action; state: Check; at: string }
  lastExport?: { at: string; state: Check }
}
export type Answer = { snapshot?: Snapshot; saved?: boolean; error?: 'busy' | 'failed' | 'invalid' }
