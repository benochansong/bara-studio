import { test, expect } from 'vitest'
import { added, clips, cmd, cut, p, src } from './historyFixture'
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync, mkdirSync } from 'node:fs'
import { active, contentLength } from '../../src/shared/project'
import { standard, registry } from '../../src/shared/transitions/registry'
import { styles } from '../../src/shared/transitions/model'
import {
  place,
  measure,
  spans,
  handles,
  progress,
  length,
  cuts,
  replace,
  checkLinks,
  byClip,
  reconcile
} from '../../src/shared/transitions/timing'
import { paint } from '../../src/shared/transitions/painter'
import {
  profile,
  createTransitionPlan,
  applyTransitionPlan,
  cancelTransitionPlan,
  previewTransitionPlan,
  regenerateTransitionPlan,
  serializeTransitionPlan
} from '../../src/shared/transitions/plan'
import { decode, encode } from '../../src/main/services/files'
function batch(n: number) {
  const q = cmd(p, { type: 'place', input: src(1) }),
    list = clips(q),
    first = list[0]
  list.splice(
    0,
    list.length,
    ...Array.from({ length: n }, (_, i) => ({
      ...first,
      id: 'still' + i,
      startFrame: i * 150,
      durationFrames: 150,
      sourceOutFrame: 150
    }))
  )
  return q
}
const q = batch(4),
  [a, b] = cuts(active(q)),
  r = standard(1, 30),
  t = place(q, a, r)
test('Half-open duration and asymmetric alignment at the cut', () => {
  expect(length(15, 'center')).toEqual({ before: 7, after: 8 })
  expect(measure(q, a, { ...r, alignment: 'end' }).endFrame).toBe(150)
  expect(measure(q, a, { ...r, alignment: 'start' }).endFrame).toBe(165)
  expect(progress(t, 143)).toBe(0)
  expect(progress(t, 150)).toBe(0.5)
  expect(progress(t, 157)).toBe(1)
  expect(measure(q, b, { ...r, durationFrames: 400 }, [t]).duration).toBe(285)
})
test('Handles, rate, head and tail swap, no implicit frozen frame', () => {
  const v = cmd(added, cut(added, 75)),
    [c] = cuts(active(v))
  expect(handles(v, c.into!)).toEqual({ head: 75, tail: 0 })
  expect(handles(v, c.out!, true).head).toBe(75)
  expect(handles(v, { ...c.into!, playbackRate: 2 }).head).toBe(37)
  const full = cmd(added, { type: 'place', input: src(0, 150) }),
    [d] = cuts(active(full))
  expect(measure(full, d, r).duration).toBe(0)
  expect(() => place(full, d, r)).toThrow()
  const h = place(full, d, { ...r, hold: true })
  const list = byClip(active(replace(full, [h])))
  const s = spans(full, d.into!, list.get(d.into!.id)!)
  expect(s[0].clip.holdSeconds).toBe(0)
  expect(s[0].end - s[0].start).toBe(7)
})
test('Split, detach and persistence with invalid record isolation', () => {
  const before = replace(q, [t]),
    after = cmd(before, cut(before, 74))
  expect(active(after).transitions?.[0].outgoingClipId).toBe(clips(after)[1].id)
  expect(checkLinks(after)).toBe(true)
  const doc = JSON.parse(encode(before))
  doc.project.sequences[0].transitions.push({ ...t, id: 'bad', presetId: 61 })
  const decoded = active(decode(JSON.stringify(doc)))
  expect(decoded.transitions?.[0]).toEqual(t)
  expect(decoded.rejectedTransitions).toHaveLength(1)
  clips(after).splice(2, 1)
  expect(active(reconcile(after)).transitions).toHaveLength(0)
})
const make = (w: number, h: number) => createCanvas(w, h) as unknown as HTMLCanvasElement
const render = (id: number, u: number, alpha = 1) => {
  const one = make(160, 90),
    two = make(160, 90),
    out = make(160, 90).getContext('2d')!
  for (const surface of [one, two]) {
    const ctx = surface.getContext('2d')!
    ctx.globalAlpha = alpha
    ctx.fillStyle = surface === one ? '#fa1234' : '#2a8cfd'
    ctx.fillRect(0, 0, 160, 90)
    ctx.fillStyle = '#9fd730'
    ctx.fillRect(surface === one ? 5 : 70, 20, 40, 40)
  }
  paint(
    out,
    one,
    two,
    {
      ...t,
      ...standard(id, 30),
      outgoingClipId: id === 9 ? null : 'a',
      incomingClipId: id === 10 ? null : 'b'
    },
    u,
    false,
    make
  )
  return Buffer.from(out.getImageData(0, 0, 160, 90).data)
}
test('Premultiplied half-alpha coverage survives dissolve', () => {
  expect(render(1, 0.5, 0.5)[3]).toBeCloseTo(128, -1)
})
test.each(registry)('Preset $id $name renders reproducibly with endpoints', ({ id }) => {
  const pos = id === 7 ? 0.65 : 0.36
  const mid = render(id, pos)
  expect(mid.equals(render(id, pos))).toBe(true)
  expect(mid.equals(render(id, 0))).toBe(false)
  expect(mid.equals(render(id, 1))).toBe(false)
})
test.each(styles)('Seed, lock, cancel, exclusion, revision and duration %s', (style) => {
  const base = batch(30),
    cs = cuts(active(base)),
    manual = place(base, cs[0], r)
  const before = replace(base, [manual, { ...place(base, cs[1], r), locked: true }], [cs[2].key])
  const plan = createTransitionPlan(before, 8, cs, profile(style))
  expect(serializeTransitionPlan(regenerateTransitionPlan(before, 8, plan))).toEqual(
    serializeTransitionPlan(plan)
  )
  expect(plan.generatedTransitions.every((t) => t.cutFrame > 450 && t.presetId !== 46)).toBe(true)
  expect(plan.preservedTransitions).toHaveLength(2)
  expect(() => applyTransitionPlan(before, 9, plan)).toThrow()
  expect(() => previewTransitionPlan(before, 8, cancelTransitionPlan(plan))).toThrow()
  expect(contentLength(active(applyTransitionPlan(before, 8, plan)))).toBe(4500)
})
test('100 and 500 clip planning, application and memory snapshots', () => {
  const stats = [100, 500].map((n) => {
    const base = batch(n),
      start = process.memoryUsage(),
      now = performance.now()
    const plan = createTransitionPlan(base, 9, cuts(active(base)), profile('cinematic'))
    const planned = performance.now(),
      after = applyTransitionPlan(base, 9, plan),
      elapsed = performance.now() - planned,
      mem = process.memoryUsage()
    expect(checkLinks(after)).toBe(true)
    expect(contentLength(active(after))).toBe(150 * n)
    const rows = plan.generatedTransitions
    expect(
      rows.some(
        (v, i) => i > 0 && rows[i - 1].presetId === v.presetId && rows[i - 1].cutFrame + 150 === v.cutFrame
      )
    ).toBe(false)
    return {
      n,
      generated: rows.length,
      planning: planned - now,
      application: elapsed,
      rss: mem.rss,
      heapChange: mem.heapUsed - start.heapUsed,
      bytes: Buffer.byteLength(serializeTransitionPlan(plan))
    }
  })
  mkdirSync('verification/transitions', { recursive: true })
  writeFileSync('verification/transitions/stats.json', JSON.stringify(stats, null, 2))
})

test('Duplicating tracks and sequences preserves transitions with distinct clip references', () => {
  const before = replace(q, [t], [b.key])
  const duplicate = cmd(before, { type: 'duplicate' })
  expect(active(duplicate).transitions?.[0].id).not.toBe(t.id)
  expect(active(duplicate).transitions?.[0].outgoingClipId).toBe(cuts(active(duplicate))[0].out!.id)
  expect(active(duplicate).excludedCuts).toEqual([cuts(active(duplicate))[1].key])
  const second = cmd(before, { type: 'duplicateTrack', id: 'V1' })
  expect(active(second).transitions).toHaveLength(2)
  expect(active(second).excludedCuts).toHaveLength(2)
  expect(checkLinks(second)).toBe(true)
})
test('Trimming reduces adjacent effects to the remaining space', () => {
  const p = batch(3),
    [first, second] = cuts(active(p))
  const next = replace(p, [place(p, first, r), place(p, second, r)])
  const list = clips(next)
  list[1].durationFrames = 11
  list[2].startFrame = 161
  const fixed = active(reconcile(next)).transitions!
  expect(fixed[0].endFrame).toBeLessThanOrEqual(fixed[1].startFrame)
  expect(fixed[1].durationFrames).toBe(7)
})

test('Repeat 500 clip previews, apply and discard using varying seeds', () => {
  const base = batch(500),
    list = cuts(active(base)),
    runs = []
  for (let n = 0; n < 30; n++) {
    const now = performance.now()
    const plan = createTransitionPlan(base, n, list, profile('dynamic', 456 + n))
    const after = applyTransitionPlan(base, n, plan)
    expect(active(after).transitions).toEqual(active(previewTransitionPlan(base, n, plan)).transitions)
    expect(active(base).transitions ?? []).toHaveLength(0)
    const { rss, heapUsed } = process.memoryUsage()
    runs.push({ n, ms: performance.now() - now, rss, heapUsed })
  }
  writeFileSync('verification/transitions/stress.json', JSON.stringify(runs, null, 2))
}, 30000)

test('Disabled clips do not blend an absent image into their neighbor', () => {
  const next = batch(2),
    [c] = cuts(active(next))
  const v = place(next, c, r)
  c.into!.enabled = false
  expect(byClip(active(replace(next, [v]))).size).toBe(0)
})
