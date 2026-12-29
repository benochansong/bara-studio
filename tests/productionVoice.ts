import { expect } from 'vitest'
import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { mkdtemp } from 'node:fs/promises'
import { setup, ff } from './ttsRun'
import { empty, current } from '../src/shared/tts/model'
import { segment, timing } from '../src/shared/tts/script'
import { defaults } from '../src/shared/korean/model'
import { createPronunciationPlan, applyPronunciationPlan } from '../src/shared/korean/plan'
import { worker } from '../src/main/speech/runtime'
import { run } from '../src/main/engine/runner'
import { balanced, workerResult } from '../src/shared/speech/model'
import { concatenate } from '../src/main/tts/audio'
export async function produceVoice(id: string, script: string, durations: number[], rate: number, min = 0) {
  const x = setup(id),
    report = join(x.reports, 'Voice.json')
  if (existsSync(report)) return
  try {
    const { ko } = await x.init()
    const raw = segment(empty(ko), script)
    Object.assign(raw.speakers[0].settings, {
      rate: rate,
      profile: 'Natural',
      pause: 180,
      paragraph: 300,
      chapter: 300
    })
    const d = applyPronunciationPlan(id, raw, createPronunciationPlan(id, raw, defaults()))
    expect(new Set(d.segments.map((s) => s.chapter)).size).toBe(durations.length)
    if (min) expect(d.segments.length).toBeGreaterThanOrEqual(min)
    const wall = performance.now()
    await x.generate(d)
    const stamps = timing(d)
    let start = 0
    for (const [index, seconds] of durations.entries()) {
      const items = stamps.filter((_, i) => d.segments[i].chapter === index)
      const extra = seconds * 48000 - items.reduce((n, s) => n + s.end - s.start, 0)
      console.log('spacing', index, extra / items.length / 48000)
      expect(extra).toBeGreaterThan(0)
      let prev = 0
      for (const [j, s] of items.entries()) {
        const size = s.end - s.start
        const at = Math.round((extra * (j + (index ? 0.5 : 0))) / (items.length - 0.25 + (index ? 0.5 : 0)))
        s.gap = at - prev
        s.start = start + s.gap
        s.end = s.start + size
        start = s.end
        prev = at
      }
      const trailing = extra - prev
      const k = stamps.indexOf(items.at(-1)!)
      if (k + 1 < stamps.length) {
        // Allocate the remaining pause before the next chapter's first sample.
        stamps[k + 1].gap = trailing
      }
      start += trailing
    }
    let last = 0
    const pieces = d.segments.map((s, i) => {
      const a = stamps[i]
      a.gap = a.start - last
      last = a.end
      return {
        path: x.assets.find((m) => m.id === current(s)!.asset)!.absolutePath,
        before: a.gap,
        after: i === stamps.length - 1 ? start - last : 0
      }
    })
    expect(start).toBe(durations.reduce((a, b) => a + b) * 48000)
    const inputWav = join(x.out, 'Voice_Source-' + d.segments[0].id + '.wav')
    const signal = new AbortController().signal
    await concatenate(ff, pieces, inputWav, signal)
    const voiceMs = performance.now() - wall
    const cache = await mkdtemp(resolve('.tools/speech/p30-')),
      input = join(cache, 'input.wav')
    await run(ff, [
      '-v',
      'error',
      '-nostdin',
      '-i',
      inputWav,
      '-ar',
      '16000',
      '-ac',
      '1',
      '-c:a',
      'pcm_s16le',
      input
    ])
    const root = resolve('.tools/speech/models/small'),
      home = resolve('.')
    const { identity } = await worker(home, { op: 'verify', root }, signal)
    const options = {
      ...balanced,
      language: 'ko',
      prompt: '바라 스튜디오. 인공지능, 로봇 자동화, 반도체, 기술직, 양자컴퓨팅, 모빌리티.'
    }
    const result = workerResult.parse(
      (await worker(home, { op: 'run', root, identity, options, input, cache, mapping: id }, signal)).result
    )
    expect(result.parts.length).toBeGreaterThan(5)
    console.log(id, result.metrics)
    writeFileSync(report, JSON.stringify({ d, assets: x.assets, stamps, result, options, voiceMs }), {
      flag: 'wx'
    })
  } finally {
    x.engine.close()
  }
}
