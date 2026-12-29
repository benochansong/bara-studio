import { z } from 'zod'
import type { Loudness } from '../audio/ipc'
export const masteringNames = [
  'YouTube Standard',
  'Narration Focus',
  'Documentary',
  'Podcast',
  'YouTube Shorts',
  'Custom'
] as const
export const masterDefaults = [
  [-14, -1],
  [-16, -1],
  [-16, -1.5],
  [-16, -1],
  [-14, -1],
  [-16, -1]
] as const
export const mastering = z.strictObject({
  v: z.literal(1),
  preset: z.enum(masteringNames),
  target: z.number().min(-36).max(-8),
  ceiling: z.number().min(-12).max(0),
  gain: z.number().min(-60).max(18),
  integrated: z.number().min(-120).max(80),
  truePeak: z.number().min(-120).max(80)
})
export type Mastering = z.infer<typeof mastering>
// Always measure the mix without the automatic stage. Preserve inserts and fader automation.
// Keep a margin for the 0.1 dB measurement resolution and subsequent lossy encoding.
export function propose(
  reading: Loudness,
  index: number,
  target: number = masterDefaults[index]?.[0],
  ceiling: number = masterDefaults[index]?.[1]
): Mastering {
  const { integrated, truePeak } = reading
  if (integrated == null || truePeak == null || integrated <= -70 || !reading.peak) throw Error('silent')
  if (index !== 5) {
    target = masterDefaults[index][0]
    ceiling = masterDefaults[index][1]
  }
  const gain = Math.floor(100 * Math.min(target - integrated, ceiling - 0.4 - truePeak, 18) + 1e-8) / 100
  return mastering.parse({ v: 1, preset: masteringNames[index], target, ceiling, gain, integrated, truePeak })
}
export const constrained = (m: Mastering) => m.integrated + m.gain < m.target - 0.1
