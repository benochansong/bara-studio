import { test, expect } from 'vitest'
import { p as fixture, cmd, src, clips } from './historyFixture'
import { active, projectSchema, newProject } from '../../src/shared/project'
import { context } from '../../src/shared/director/context'
import { defaults } from '../../src/shared/director/presets'
import { plan, save, changed, validate } from '../../src/shared/director/plan'
import { tune, exportPlan, quality, note, refresh } from '../../src/shared/director/review'
import { restore } from '../../src/shared/director/restore'
import { compile, archive } from '../../src/shared/director/compiler'
import { decision, directorExport, insight, styles, version } from '../../src/shared/director/model'
import { record, navigate } from '../../src/renderer/src/history/core'
import { startHistory, defaults as history } from '../../src/renderer/src/history/model'
import { encode, decode } from '../../src/main/services/files'
import { cloneSequence } from '../../src/renderer/src/timeline/commands'
const raw = structuredClone(fixture)
Object.assign(raw.mediaAssets[1].metadata, { width: 1920, height: 1080 })
let project = raw
for (let i = 0; i < 8; i++)
  project = cmd(project, { type: 'place', input: { ...src(1, i * 150), seconds: 5 } })
const p = projectSchema.parse(project),
  x = context(p),
  v = save(x, defaults(), 'Balanced'),
  d = plan(x, v),
  camera = d.actions.filter((q) => q.method === 'camera'),
  ids = camera.map((q) => q.id),
  approved = { ...v, approved: ids }
function script() {
  const p = newProject('Why robot sensors matter')
  p.scriptScenes = [
    'Why this problem?',
    'A robot example',
    '2026년 연봉 2000만원',
    '다시 시작하는 희망',
    '마지막 결론'
  ].map((script, i) => ({ id: 'sc' + i, script, durationFrames: 150 }))
  return context(p)
}
test('timeline context, stable revisions and checked schema', () => {
  expect(x.rows).toHaveLength(8)
  expect(x.frames).toBe(1200)
  expect(context(structuredClone(p)).revision).toBe(x.revision)
  expect(validate(x, v)).toHaveLength(d.actions.length)
  expect(save(x, defaults(), 'Alias').id).toBe(v.id)
  expect(plan(x, save(x, defaults(), 'Alias')).actions.map((a) => a.id)).toEqual(d.actions.map((a) => a.id))
  expect(directorExport.parse({ op: 'directorExport', data: exportPlan(d) }).data.scenes).toHaveLength(8)
  expect(version.safeParse({ ...v, command: 'run' }).success).toBe(false)
  expect(decision.safeParse({ ...camera[0], method: 'shell' }).success).toBe(false)
  expect(insight.safeParse({ emotion: 'Hope', important: true, strength: 90, action: 'run' }).success).toBe(
    false
  )
})
test.each(styles)('style data round trip %s', (style) => {
  const q = defaults(style),
    a = plan(x, save(x, q, style))
  expect(a.version.config.style).toBe(style)
  expect(a.scenes.every((s) => s.analysis.target > 0)).toBe(true)
})
test('preset-specific timing and controls, no inferred demographic preferences', () => {
  const y = script(),
    doc = defaults(styles[1]),
    fast = defaults(styles[9])
  const rules = (audience: string) => plan(y, save(y, { ...doc, audience, purpose: 'Compare' }, 'test'))
  expect(rules('beginner').purpose).toBe('Compare')
  expect(rules('beginner').scenes[0].analysis.target).toBeGreaterThan(
    rules('expert').scenes[0].analysis.target
  )
  expect(rules('40대').scenes[0].analysis.target).toBe(rules('').scenes[0].analysis.target)
  expect(plan(y, save(y, fast, 'test')).scenes[0].analysis.target).toBeLessThan(
    rules('').scenes[0].analysis.target
  )
  expect(new Set(styles.map((k) => JSON.stringify(defaults(k).levels))).size).toBe(12)
})
test('narrative, importance, source blocking, actual rhythm and emotion override', () => {
  const y = script(),
    cfg = tune(defaults(), 'sc1', { emotion: 'Relief', strength: 91 })
  const r = plan(y, save(y, cfg, 'test'))
  expect(r.opening).toHaveLength(3)
  expect(r.scenes[0].analysis).toMatchObject({ role: 'Hook', importance: 'Critical' })
  expect(r.scenes[1].analysis).toMatchObject({ emotion: 'Relief', intensity: 91 })
  expect(r.scenes[2].analysis).toMatchObject({ blocked: true, keyword: '' })
  expect(r.scenes[2].analysis.numbers.length).toBeGreaterThan(0)
  expect(r.scenes[2].actions.some((q) => q.method === 'graphic')).toBe(false)
  expect(r.scenes.at(-1)?.analysis.role).toBe('Outro')
  expect(d.mean).toBe(5)
  expect(d.cutRate).toBe(10.5)
  expect(d.averageShot).toBe(5)
  expect(quality(x, d)).toHaveLength(20)
  expect(d.scenes[1].warnings).toEqual(expect.arrayContaining(['music', 'repeatImage']))
})
test('manual keyframes, track locks, scene locks, disabled controls and unsafe crops', () => {
  const q = structuredClone(p)
  clips(q)[0].keyframes = [{ frame: 0, property: 'x', value: 1 }]
  const y = context(q),
    r = plan(y, save(y, tune(defaults(), x.rows[1].id, { lock: true }), 'guard'))
  expect(r.scenes[0].cameras[0].manual).toBe(true)
  expect(
    r.scenes
      .slice(0, 2)
      .flatMap((r) => r.actions)
      .every((a) => a.method === 'review')
  ).toBe(true)
  active(q).tracks.find((t) => t.id === 'V1')!.locked = true
  const z = context(q)
  expect(plan(z, save(z, defaults(), 'locked')).actions.every((q) => q.method === 'review')).toBe(true)
  const a = defaults()
  a.levels.camera = 0
  expect(plan(x, save(x, a, 'zero')).actions.some((a) => a.method === 'camera')).toBe(false)
  q.mediaAssets[1].metadata.width = 600
  const crop = context(q)
  expect(plan(crop, save(crop, a, 'crop')).scenes[0].warnings).toContain('crop')
})
test('previews are ephemeral, approvals explicit, selected actions publish atomically', () => {
  expect(camera.length).toBeGreaterThan(2)
  const before = encode(p)
  const preview = compile(p, v, ids, { preview: true })
  expect(preview.ai?.director).toBeUndefined()
  expect(() => compile(p, v, ids)).toThrow('approval')
  const one = compile(p, approved, ids.slice(0, 1))
  expect(clips(one).filter((c) => c.camera)).toHaveLength(1)
  expect(() => compile(one, approved, ids)).toThrow('stale')
  expect(() => compile(p, approved, [...ids, ids[0]])).toThrow()
  expect(() => compile(p, approved, [...ids, 'bogus'])).toThrow()
  expect(() =>
    compile(p, approved, ids, {
      duplicate: () => {
        throw Error('mid-transaction')
      }
    })
  ).toThrow('mid-transaction')
  expect(encode(p)).toEqual(before)
  const after = compile(p, approved, ids)
  expect(active(after)).toEqual(active(preview))
  const recovered = restore(decode(encode(after)), after.ai!.director!.versions[0], cloneSequence)
  expect(
    clips(recovered, active(recovered).tracks.find((t) => t.clips.length)!.id).some((c) => c.camera)
  ).toBe(false)
  expect(recovered.sequences[0]).toEqual(active(after))
  expect(() => restore(p, after.ai!.director!.versions[0], cloneSequence)).toThrow('stale')
  expect(decode(encode(after)).ai?.director?.versions[0].receipt?.length).toEqual(ids.length)
  const h = record(startHistory(p), p, after, { type: 'ai', label: 'aiScript' }, history)
  const undo = navigate(h, after, 0)!
  expect(undo.project).toEqual(p)
  expect(navigate(undo.history, p, 1)!.project).toEqual(after)
  const copy = compile(p, approved, ids, { duplicate: cloneSequence })
  expect(copy.sequences[0]).toEqual(active(p))
  expect(active(copy).id).not.toEqual(active(p).id)
})
test('approvals cannot authorize offline, rejected, untrusted or cross-project requests', () => {
  expect(() => compile(p, { ...approved, project: 'other' }, ids)).toThrow('stale')
  expect(() => compile(p, { ...approved, sequence: 'other' }, ids)).toThrow('stale')
  expect(() => compile(p, { ...approved, rejected: ids }, ids)).toThrow('conflict')
  expect(() => compile(p, approved, ids, { offline: [p.mediaAssets[1].id] })).toThrow('stale')
  expect(() => compile(p, { ...approved, config: { ...approved.config, style: styles[1] } }, ids)).toThrow(
    'stale'
  )
  const advisory = save(x, { ...v.config, mode: 'Advisor' }, 'advisor')
  expect(() => compile(p, { ...advisory, approved: ids }, ids)).toThrow('approval')
})
test('selective rebuild tracks replaced media and script edits, keeping other reviews', () => {
  const q = structuredClone(p)
  clips(q)[3].name = 'edited'
  const y = context(q)
  expect(changed(y, v)).toEqual([x.rows[3].id])
  expect(() => refresh(y, v, [])).toThrow('stale')
  expect(refresh(y, approved, [x.rows[3].id]).revision).toBe(y.revision)
  q.mediaAssets[1].modifiedAt += 1
  expect(changed(context(q), v)).toHaveLength(8)
  const a = script(),
    before = save(a, defaults(), '1')
  a.p.scriptScenes[1].script = 'a changed sentence'
  expect(changed(context(a.p), before)).toEqual(['sc1'])
})
test('scoped director notes, unsupported instructions and saved alternatives', () => {
  const y = script(),
    r = y.rows[0]
  expect(note(y, defaults(), '도입부를 더 역동적으로', r).scope).toHaveLength(2)
  expect(note(y, defaults(), '카메라 움직임을 조금 줄여줘', r).config.levels.camera).toBeLessThan(
    defaults().levels.camera
  )
  expect(note(y, defaults(), '마지막 장면을 희망적으로', r).config.tune.sc4.emotion).toBe('Hope')
  expect(() => note(y, tune(defaults(), r.id, { lock: true }), '다큐멘터리', r)).toThrow('locked')
  expect(() => note(y, defaults(), 'unknown operation', r)).toThrow('unknown')
  const q = archive(archive(p, v), save(x, defaults(styles[9]), 'Shorts'))
  expect(q.ai!.director!.versions).toHaveLength(2)
  expect(plan(context(q), q.ai!.director!.versions[1])).toEqual(d)
})
test('additive effects require an explicitly selected short owned asset and a clear track', () => {
  const q = structuredClone(p),
    sound = q.mediaAssets[2],
    fx = active(q).tracks.find((t) => t.id === 'A3')!
  fx.role = 'soundEffects'
  sound.metadata.duration = 1
  sound.license = 'Owned'
  const y = context(q),
    cfg = tune(defaults(), y.rows[0].id, { accent: sound.id }),
    v = save(y, cfg, 'accent'),
    list = plan(y, v)
      .actions.filter((a) => a.method === 'sfx')
      .map((a) => a.id)
  expect(list).toHaveLength(1)
  const done = compile(q, { ...v, approved: list }, list),
    z = context(done)
  expect(clips(done, fx.id)[0].assetId).toBe(sound.id)
  expect(plan(z, save(z, cfg, 'again')).actions.filter((a) => a.method === 'sfx')).toHaveLength(0)
  fx.locked = true
  const locked = context(q)
  expect(plan(locked, save(locked, cfg, 'locked')).actions.some((a) => a.method === 'sfx')).toBe(false)
})
test('manual replacement is opt-in and may not silently combine with camera changes', () => {
  const q = structuredClone(p),
    asset = { ...q.mediaAssets[1], id: 'owned-still', license: 'Owned' }
  q.mediaAssets.push(asset)
  const y = context(q),
    cfg = tune(defaults(), x.rows[0].id, { media: asset.id })
  expect(plan(y, save(y, cfg, 'no')).actions.some((q) => q.method === 'media')).toBe(false)
  cfg.enabled.replace = true
  const v = save(y, cfg, 'replace'),
    row = plan(y, v).scenes[0],
    pick = row.actions.find((q) => q.method === 'media')!
  expect(pick.dependencies).toContain(asset.id)
  const result = compile(q, { ...v, approved: [pick.id] }, [pick.id])
  expect(clips(result)[0].assetId).toBe(asset.id)
  const clash = [pick.id, row.actions.find((q) => q.method === 'camera')!.id]
  expect(() => compile(q, { ...v, approved: clash }, clash)).toThrow('conflict')
})
test('director transitions preserve the full range and both sides of protected boundaries', () => {
  const cfg = defaults(styles[9]),
    v = save(x, cfg, 'fast'),
    cuts = plan(x, v).actions.filter((q) => q.method === 'transition')
  expect(cuts.length).toBeGreaterThan(0)
  const ids = cuts.map((c) => c.id),
    output = compile(p, { ...v, approved: ids }, ids),
    next = context(output)
  expect(next.frames).toBe(x.frames)
  expect(next.transitions.size).toBe(ids.length)
  expect(plan(next, save(next, cfg, 'again')).actions.some((q) => q.method === 'transition')).toBe(false)
  const first = x.rows.findIndex((r) => r.id === cuts[0].scene),
    locked = tune(cfg, x.rows[first - 1].id, { lock: true })
  expect(
    plan(x, save(x, locked, 'locked')).scenes[first].actions.some((a) => a.method === 'transition')
  ).toBe(false)
})
test('inspector cache skips untouched scenes and cannot introduce commands into compiler', () => {
  const cache = new Map(),
    q = plan(x, v, cache),
    r = x.rows[2],
    custom = save(x, tune(v.config, r.id, { strength: 98 }), 'Custom')
  const after = plan(x, custom, cache)
  expect(q.scenes[0].analysis).toBe(after.scenes[0].analysis)
  expect(after.scenes[2].analysis.intensity).toBe(98)
  expect(after).toEqual(plan(x, custom))
  q.actions[0].after = 'invalid'
  expect(() => compile(p, approved, ids)).not.toThrow()
})
