import { test, expect } from 'vitest'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { p as initial, clips } from './unit/historyFixture'
import { balanced, type Result } from '../src/shared/speech/model'
import { recognize } from '../src/shared/speech/transcript'
import { active } from '../src/shared/project'
import { all, preset } from '../src/shared/sync/model'
import { base } from '../src/shared/sync/draft'
import { analyze, build, apply } from '../src/shared/sync/engine'
import { encode, decode } from '../src/main/services/files'
import { record, navigate } from '../src/renderer/src/history/core'
import { defaults, startHistory } from '../src/renderer/src/history/model'

test('Phase 3 synthetic density, real serializer and undo stack', () => {
  const dir = resolve('test-output/Phase3_Stress')
  mkdirSync(dir, { recursive: true })
  const cpu = process.cpuUsage(),
    wall = performance.now(),
    rss = process.memoryUsage().rss
  const p = structuredClone(initial),
    s = active(p)
  const phrase = '일 이 삼 사 오 육 칠 팔 구 십 가 나 다 라 마.'
  const r: Result = {
    parts: Array.from({ length: 2000 }, (_, i) => ({
      start: i * 0.6 + 0.01,
      end: i * 0.6 + 0.59,
      text: phrase,
      silence: null,
      log: null,
      words: phrase
        .split(' ')
        .map((word, j) => ({
          text: ' ' + word,
          start: i * 0.6 + 0.01 + j * 0.038,
          end: i * 0.6 + 0.046 + j * 0.038,
          confidence: 0.95
        }))
    })),
    language: 'ko',
    probability: 1,
    version: 'fixture',
    identity: 'fixture',
    duration: 1200,
    spans: [[0, 1200]],
    metrics: { hits: 0, total: 1, precision: 'int8', device: 'cpu', seconds: 0, load: 0, cpu: 0, peak: 0 }
  }
  p.mediaAssets[0].metadata.hasAudio = false
  for (let i = 0; i < 300; i++)
    clips(p, 'A1').push({
      ...base('A1', 'a' + i, 'synthetic', 120 * i, 120),
      type: 'audio',
      assetId: p.mediaAssets[2].id,
      audio: { gainDb: 0, muted: false, pan: 0 }
    })
  s.transcript = recognize(p, { id: 'A1', kind: 'narration', from: 0, to: 1200, offset: 0 }, balanced, r)
  const config = preset()
  Object.assign(config, {
    group: 'duration',
    interval: 1.2,
    target: 1200,
    transition: 1,
    transitionTime: 0.12,
    markers: false,
    camera: -1,
    duck: false,
    motion: false
  })
  const { blocks } = analyze(p, config)
  expect(blocks.length).toBe(1000)
  config.links = blocks.map(({ scene }, i) => ({ id: scene.id, assets: [p.mediaAssets[i % 2].id] }))
  const q = build({ p, config })
  expect(q.issues.filter((x) => x.level === 'critical').slice(0, 2)).toEqual([])
  const next = apply(p, q)
  const partial = build({ p: next, config, scope: { ...all, mode: 'selected', ids: [q.scenes[501].id] } })
  expect(partial.issues.filter((x) => x.level === 'critical').slice(0, 2)).toEqual([])
  const h = record(startHistory(p), p, next, { type: 'edit', label: 'autoSync' }, defaults)
  const undo = navigate(h, next, 0)!
  expect(active(undo.project).tracks.find((t) => t.id === 'V1')!.clips).toHaveLength(0)
  const final = structuredClone(navigate(undo.history, p, 1)!.project)
  const v = clips(final),
    seq = active(final)
  seq.transitions = seq.transitions!.slice(0, 200)
  const retained = new Set(seq.transitions.map((x) => x.id))
  seq.sync!.owned = seq.sync!.owned.filter((x) => x.kind !== 'transition' || retained.has(x.id))
  for (const [i, c] of v.entries())
    c.animation = {
      version: 1,
      channels: [
        {
          id: 'ch' + i,
          field: 'x',
          enabled: true,
          keys: Array.from({ length: 10 }, (_, j) => ({
            id: i + 'k' + j,
            frame: j * 3,
            value: j,
            mode: 'linear'
          }))
        }
      ]
    }
  const start = performance.now(),
    file = join(dir, 'Density.barastudio'),
    data = encode(final)
  writeFileSync(file, data)
  const saved = performance.now(),
    restored = decode(readFileSync(file, 'utf8')),
    loaded = performance.now()
  const track = clips(restored)
  const counts = [
    track.filter((x) => x.type === 'video').length,
    track.filter((x) => x.type === 'image').length,
    clips(restored, 'A1').length,
    active(restored).captions!.tracks[0].cues.length,
    track.flatMap((c) => c.animation!.channels[0].keys).length,
    active(restored).transcript!.segments.flatMap((x) => x.words).length,
    active(restored).transitions!.length
  ]
  const after = process.cpuUsage(cpu)
  const result = {
    counts,
    ms: performance.now() - wall,
    fullMs: q.elapsed,
    partialMs: partial.elapsed,
    saveMs: saved - start,
    loadMs: loaded - saved,
    bytes: Buffer.byteLength(data),
    rssDelta: process.memoryUsage().rss - rss,
    peakKiB: process.resourceUsage().maxRSS,
    cpuMs: (after.user + after.system) / 1000
  }
  writeFileSync(join(dir, 'Stats.json'), JSON.stringify(result, null, 2))
  expect(counts).toEqual([500, 500, 300, 2000, 10000, 30000, 200])
}, 600000)
