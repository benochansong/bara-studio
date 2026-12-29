import { synth, waveFile } from '../../shared/library/generator'
import type { Recipe } from '../../shared/library/model'
import { setImmediate } from 'node:timers/promises'
export async function createSound(r: Recipe, signal: AbortSignal, progress?: (f: number) => void) {
  const it = synth(r)
  for (;;) {
    signal.throwIfAborted()
    const chunk = it.next()
    if (chunk.done) return waveFile(chunk.value)
    progress?.(chunk.value)
    await setImmediate()
  }
}
