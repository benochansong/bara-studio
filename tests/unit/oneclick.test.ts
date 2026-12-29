import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { strToU8, zipSync } from 'fflate'
import { slides } from '../../src/main/production/document'
import { outputCheck } from '../../src/main/production/package47'
import { newProject, active, contentLength, projectSchema } from '../../src/shared/project'
import { encode, decode, atomic } from '../../src/main/services/files'
import {
  request,
  buildRequest,
  frames,
  order,
  rational,
  estimate,
  type Request
} from '../../src/shared/oneclick/model'
import { action, library } from '../../src/shared/oneclick/ipc'
import { createJob, identity, progress, restore, pending, changed } from '../../src/shared/oneclick/queue'
import { parents } from '../../src/shared/production/model'
import { outputKey, assess, snapshot } from '../../src/shared/production/pipeline'
import { gate } from '../../src/shared/oneclick/gate'
import { outline, planShots, ready, table, schedule } from '../../src/shared/oneclick/plan'
import { templates, settingsOnly } from '../../src/shared/oneclick/templates'
import { materials, shorts } from '../../src/shared/oneclick/report'
import { produce } from '../../src/renderer/src/oneclick/produce'
import { inspectMedia } from '../../src/main/media/analysis'
const p = newProject('테스트')
const r = buildRequest({
  topic: '시작하는 방법',
  script: '문을 열어 봅니다.\n오늘의 첫 걸음입니다.\n산책을 마치고 돌아왔습니다.',
  targetDuration: 30,
  approved: true,
  inputType: 'Script'
})
const create = (k: Partial<Request> = {}) => produce(p, { ...r, ...k }, { offline: [] })
describe('one click', () => {
  it('restricts provider credentials, action and output', () => {
    for (const patch of [
      { topic: ' ' },
      { budget: -1 },
      { localOnly: false },
      { apiKey: 'no' },
      { outputDirectory: 'C:/' },
      { frameRate: '29' },
      { width: 601 }
    ])
      expect(request.safeParse({ ...r, ...patch }).success).toBe(false)
    expect(action.safeParse({ op: 'recover', id: '../project' }).success).toBe(false)
    expect(
      action.safeParse({ op: 'store', value: { v: 1, jobs: [], profiles: [], password: 'test' } }).success
    ).toBe(false)
  })
  it('tracks dependencies and cycles', () => {
    expect(order(parents)).toHaveLength(20)
    expect(() => order([[2], [1]])).toThrow('dependency')
    expect(() => order([[3]])).toThrow()
  })
  it.each(['23.976', '24', '25', '29.97', '30', '50', '59.94', '60'] as const)(
    'integer clock %s',
    (frameRate) => {
      const input = { ...r, frameRate },
        q = planShots(p, input)
      expect(q.every((x) => Number.isInteger(x.start) && Number.isInteger(x.frames))).toBe(true)
      const { num, den } = rational(frameRate)
      expect(q.at(-1)!.start + q.at(-1)!.frames).toBe(Math.round((30 * num) / den))
      expect(estimate(input)).toBeGreaterThan(0)
    }
  )
  it('retains the approved draft, skips optional stages and round trips', async () => {
    const q = await create(),
      a = active(q)
    expect(q.ai?.writer?.draft.chapters.length).toBeGreaterThan(0)
    expect(q.ai?.storyboard?.scenes.length).toBeGreaterThan(0)
    expect(a.tracks.flatMap((t) => t.clips).filter((c) => c.type === 'text')).toHaveLength(3)
    expect(a.captions!.tracks[0].cues).toHaveLength(3)
    expect(contentLength(a)).toBe(900)
    expect(gate(q).blocked).toBe(false)
    expect(assess(q).pending).toEqual([20])
    expect(assess(q).skipped.has(7)).toBe(true)
    expect(q.ai!.production!.checkpoints.length).toBeGreaterThan(5)
    const restored = decode(encode(q))
    expect(outputKey(restored)).toBe(outputKey(q))
    expect(assess(restored).pending).toEqual([20])
    expect(shorts(q).scenes.length).toBe(3)
    const assets = materials(q, 'test.mp4', {})
    expect(assets['04_Subtitles/Subtitles_KO.srt']).toContain('산책')
    expect(assets['04_Subtitles/Subtitles_KO.vtt']).toContain('WEBVTT')
    expect(assets['04_Subtitles/Subtitles_EN.srt']).toBeUndefined()
    expect(assets['YouTube_Chapters.txt']).toContain('00:00')
    expect(projectSchema.parse(p).ai).toBeUndefined()
  })
  it('review gate prevents missing approval, stale changes, bad timings and source omission', async () => {
    const q = await create({ approved: false })
    await expect(outputCheck(q, tmpdir())).rejects.toThrow('review')
    expect(assess(q).pending).toContain(19)
    const a = active(q)
    a.captions!.tracks[0].cues[0].text = '2010'
    expect(gate(q).blocked).toBe(true)
    expect(assess(snapshot(q, [])).pending).toContain(16)
    const x = await create({ script: '금액은 30만 원입니다.' })
    expect(gate(x).findings.some((f) => f.code === 'source')).toBe(true)
    const b = await create()
    active(b).tracks.find((t) => t.id === 'V4')!.clips = []
    expect(gate(b).blocked).toBe(true)
    await expect(outputCheck(b, tmpdir())).rejects.toThrow()
  })
  it('no unwanted rewrites and no paid fallback', async () => {
    expect(outline(r)).toContain(r.topic)
    expect(ready({ ...r, script: '' }, p)).toContain('script')
    await expect(create({ narration: 'Local', voice: 'missing', rights: true })).rejects.toThrow('voice')
    await expect(create({ narration: 'Recorded' })).rejects.toThrow('recording')
    await expect(create({ inputType: 'Existing' })).rejects.toThrow('empty')
    await expect(create({ inputType: 'Ranking' })).rejects.toThrow('ranking')
    await expect(create({ productionMode: 'Planning' })).rejects.toThrow('plan')
  })
  it('handles images and estimates speech without clipping', async () => {
    const src = newProject('Images')
    const path = join(await mkdtemp(join(tmpdir(), 'Bara-')), 'scene.png')
    const canvas = createCanvas(1280, 720)
    canvas.getContext('2d').fillRect(0, 0, 1280, 720)
    await writeFile(path, canvas.toBuffer('image/png'))
    const a = await inspectMedia(path)
    src.mediaAssets.push(a)
    const input = { ...r, assets: [a.id], rights: true }
    expect(ready({ ...input, rights: false }, src)).toContain('rights')
    expect(ready(input, src, [a.id])).toContain('missing')
    const q = await produce(src, input, { offline: [] })
    expect(
      active(q)
        .tracks.find((t) => t.id === 'V1')!
        .clips.filter((c) => c.camera).length
    ).toBe(3)
    expect(gate(q, [a.id]).blocked).toBe(true)
    q.mediaAssets.push({ ...a, id: 'unused' })
    expect(shorts(q).mediaPermissions.map((m) => m.approved)).toEqual([true, false])
    const scenes = planShots(src, input)
    scenes[0].voice = 'speech'
    expect(
      schedule(scenes, input, [
        { ...a, id: 'speech', type: 'audio', metadata: { ...a.metadata, duration: 31 } }
      ])
    ).toBeGreaterThan(frames(input))
  })
  it('creates data charts and rejects missing values', async () => {
    const data = '분류,점수\n갑,100\n을,90\n병,80'
    expect(table(data).rows.length).toBe(3)
    expect(() => table('분류,값\n값,')).toThrow()
    const q = await create({ data, sample: true, inputType: 'Data' })
    expect(
      active(q)
        .tracks.flatMap((t) => t.clips)
        .some((c) => c.type === 'text' && c.text.motionGraphic?.visualization)
    ).toBe(true)
    const rank = await create({
      topic: 'TOP 3',
      data,
      sample: true,
      inputType: 'Ranking',
      targetDuration: 180,
      rights: true
    })
    expect(active(rank).ranking?.snapshot.map((x) => x.title)).toEqual(['갑', '을', '병'])
    expect(gate(rank).blocked).toBe(false)
  })
  it('queue IDs, priority, dedup and restart', () => {
    const jobs = Array.from({ length: 5 }, () => createJob(r, outputKey(p)))
    expect(new Set(jobs.map((j) => j.request.projectId)).size).toBe(5)
    expect(identity(jobs[1].request)).toBe(identity(r))
    jobs[0].state = 'Failed'
    jobs[1].state = 'Rendering'
    jobs[4].priority = 4
    expect(restore(jobs[1]).state).toBe('Paused')
    expect(pending(jobs).map((j) => j.id)).toEqual([jobs[4].id, jobs[2].id, jobs[3].id])
    expect(library.parse({ v: 1, jobs, profiles: [] }).jobs).toHaveLength(5)
    expect(progress(1, 2)).toBeLessThan(progress(2, 2))
    expect(progress(0, 0, 1)).toBeLessThan(1)
    expect(changed(r, { ...r, music: 'x' })).toContain('Mix')
    expect(changed(r, { ...r, script: 'x' })).not.toContain('Media')
    expect(changed(r, { ...r, data: 'x' })).toContain('Ranking')
  })
  it('selects 40 templates without leaking content', () => {
    expect(new Set(templates.map((t) => JSON.stringify({ ...t.settings, template: 0 }))).size).toBe(40)
    for (const t of templates) expect(request.parse({ ...r, ...t.settings }).template).toBe(t.id)
    expect(settingsOnly(r).script).toBe('')
    expect(settingsOnly(r).approved).toBe(false)
  })
  it('rejects external XML and retains ordered text with slide notes', () => {
    const xml = strToU8('<p><t>가</t></p>')
    const pages = slides(
      zipSync({
        'ppt/slides/slide2.xml': xml,
        'ppt/slides/slide1.xml': xml,
        'ppt/notesSlides/notesSlide1.xml': xml
      })
    )
    expect(JSON.parse(pages)[0][1]).toContain('가')
    expect(() => slides(zipSync({ 'ppt/slides/slide1.xml': strToU8('<!ENTITY a>') }))).toThrow('invalid')
  })
  it('atomic checkpoint leaves original intact', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'BARA 한글 폴더 ')),
      file = join(dir, '긴 이름 '.repeat(8) + '제작.barastudio')
    await writeFile(file, encode(p))
    await expect(atomic(file, 'damaged', decode, true)).rejects.toThrow()
    await expect(atomic(file, encode(await create()), decode, false)).rejects.toThrow()
    expect(decode(await readFile(file, 'utf8')).id).toBe(p.id)
  }, 90000)
})

describe('creator recovery boundaries', () => {
  it('rejects low storage, folder denial and stale source without touching the project', async () => {
    const q = await create(),
      old = encode(q)
    await expect(outputCheck(q, tmpdir(), async () => ({ bavail: 0, bsize: 1 }))).rejects.toThrow('disk')
    await expect(
      outputCheck(q, tmpdir(), async () => {
        throw Error('EACCES')
      })
    ).rejects.toThrow('EACCES')
    await expect(produce(q, { ...r, sourceId: 'other' }, { offline: [] })).rejects.toThrow('stale')
    expect(encode(q)).toEqual(old)
  })
  it('preserves the caller project on cancellation, then rebuilds independently', async () => {
    const old = encode(p)
    await expect(
      produce(p, r, {
        offline: [],
        tick: async () => {
          throw Error('cancelled')
        }
      })
    ).rejects.toThrow('cancelled')
    expect(encode(p)).toEqual(old)
    expect(gate(await create()).blocked).toBe(false)
  })
  it('does not retry or switch providers after a speech timeout', async () => {
    let calls = 0
    await expect(
      produce(
        p,
        { ...r, narration: 'Local', voice: 'local', rights: true },
        {
          offline: [],
          voice: {
            voice: 'local',
            provider: 'windows',
            model: 'local',
            locale: 'ko-KR',
            sampleRate: 24000,
            age: 'Adult',
            gender: 'Female'
          },
          speak: async () => {
            calls++
            throw Error('timeout')
          }
        }
      )
    ).rejects.toThrow('timeout')
    expect(calls).toBe(1)
  })
  it('loads the document and keeps qualifiers in both script and captions', async () => {
    const script = '제공된 자료는 가상 자료입니다.\n출처와 한계를 함께 확인해 주세요.'
    const q = await create({ inputType: 'Document', original: script, script, source: '자료.txt' })
    expect(q.ai?.production?.creator?.request.original).toBe(script)
    expect(
      active(q)
        .captions?.tracks[0].cues.map((c) => c.text)
        .join('\n')
    ).toBe(script)
    expect(materials(q, 'test.mp4', {})['07_References/Research_Data.json']).toContain('자료.txt')
  })
  it('denies unapproved data imports and does not silently change row counts', async () => {
    expect(ready({ ...r, inputType: 'Data', data: 'A,B\nX,3' }, p)).toContain('source')
    expect(() => table('Year,Item,Value\n2020,A,4\n2020,A,5')).toThrow('data')
    expect(() => table('a,b\na,b,c')).toThrow('data')
  })
})
