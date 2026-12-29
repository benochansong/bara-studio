import { useEffect, useRef, useState } from 'react'
import { listen } from '../mixer/session'
import { program } from '../preview/transport'
import { bell } from '../../../shared/fx/model'
import { FilterBank, coefficients } from '../../../shared/fx/filters'
import { amp } from '../../../shared/fx/dynamics'
import type { Effect, Lane } from '../../../shared/mixer/schema'
import type { audition } from '../../../shared/fx/engine'
import type { Analysis } from '../../../shared/fx/voice'

export type AudioData = { pcm: Float32Array; hz: number; at: number }
export type Result = ReturnType<typeof audition> & {
  analysis: Analysis
  after: Analysis
  inputLUFS: number | null
  outputLUFS: number | null
}
export function useComparison(source: AudioData | undefined, effects: Effect[], lanes: Lane[]) {
  const [value, show] = useState<Result>(),
    [error, fail] = useState(false)
  const recent = useRef(new Map<string, Result>())
  useEffect(() => {
    recent.current.clear()
  }, [source])
  useEffect(() => {
    if (!source) {
      show(undefined)
      return
    }
    // Hold at most two rendered comparisons of the same input. Avoid serializing large impulses.
    const key = effects.some((f) => f.ir) ? '' : JSON.stringify([effects, lanes])
    const hit = key ? recent.current.get(key) : undefined
    if (hit) {
      show(hit)
      fail(false)
      return
    }
    if (value && value.data.length !== source.pcm.length) show(undefined)
    let worker: Worker | undefined
    const timer = setTimeout(() => {
      worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e) => {
        if (key) {
          const cache = recent.current
          if (cache.size >= 2) cache.delete(cache.keys().next().value!)
          cache.set(key, e.data)
        }
        show(e.data)
        fail(false)
        worker?.terminate()
      }
      worker.onerror = () => {
        fail(true)
        worker?.terminate()
      }
      worker.postMessage({ ...source, effects, lanes })
    }, 100)
    return () => {
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [source, effects, lanes])
  return { value, error }
}
export function useAudition() {
  const context = useRef<AudioContext | null>(null),
    epoch = useRef(0),
    end = useRef<(() => void) | undefined>(undefined)
  const [mode, select] = useState('')
  function stop() {
    end.current?.()
    end.current = undefined
    select('')
  }
  useEffect(
    () => () => {
      end.current?.()
      void context.current?.close()
      context.current = null
    },
    []
  )
  function play(key: string, source: AudioData, result: Result, f?: Effect, refresh = false) {
    if (mode === key && !refresh) {
      stop()
      return
    }
    const continuing = !!end.current
    stop()
    program.pause()
    const { pcm, hz } = source
    const ctx = (context.current ??= new AudioContext({ sampleRate: hz }))
    void ctx.resume()
    const node = ctx.createBufferSource(),
      gain = ctx.createGain(),
      buffer = ctx.createBuffer(2, pcm.length / 2, hz)
    const data =
      key === 'A'
        ? pcm
        : key === 'Diff'
          ? pcm.map((v, i) => v - result.data[i])
          : key === 'Band'
            ? pcm.slice()
            : result.data
    if (key === 'Band' && f?.params)
      new FilterBank().process(data, coefficients(bell(f.params.frequency, 0, f.params.q, 'bandPass'), hz))
    const scale =
      key === 'Match'
        ? amp(
            Math.max(
              -24,
              Math.min(
                24,
                result.inputLUFS !== null && result.outputLUFS !== null
                  ? result.inputLUFS - result.outputLUFS
                  : result.analysis.rms - result.after.rms
              )
            )
          )
        : 1
    for (let c = 0; c < 2; c++) {
      const dst = buffer.getChannelData(c)
      for (let j = 0; j < dst.length; j++) dst[j] = data[j * 2 + c] * scale
    }
    node.buffer = buffer
    node.loop = true
    node.connect(gain)
    const off = listen(ctx, gain)
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(1, now + 0.009)
    if (!continuing) epoch.current = now
    node.start(now, (now - epoch.current) % buffer.duration)
    select(key)
    node.onended = () => {
      node.disconnect()
      gain.disconnect()
      off()
    }
    end.current = () => {
      const t = ctx.currentTime
      gain.gain.cancelAndHoldAtTime(t)
      gain.gain.linearRampToValueAtTime(0, t + 0.009)
      node.stop(t + 0.012)
    }
  }
  return { mode, play, stop }
}
