import { test, expect } from 'vitest'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { active, type Project } from '../src/shared/project'
import { configure, prepare } from '../src/shared/production/prepare'
import { reports } from '../src/shared/production/reports'
import { groups } from '../src/shared/production/ipc'
import { assess, snapshot, outputKey } from '../src/shared/production/pipeline'
import { defaults } from '../src/shared/production/model'
import { timingPlan } from '../src/shared/production/timing'
import { createNarrationPlan, applyNarrationPlan } from '../src/shared/tts/plan'
import { narration } from '../src/shared/tts/model'
import { encode, decode, rebase } from '../src/main/services/files'
import { base } from '../src/shared/sync/draft'
import { preset } from '../src/shared/camera/presets'
import { template } from '../src/shared/titles/templates'
import { titleClip } from '../src/shared/titles/plan'
import { probe } from '../src/main/engine/probe'

const load = (f: string) => decode(readFileSync(resolve('test-output', f + '.barastudio'), 'utf8'))
const save = (file: string, data: string) => {
  if (!existsSync(file)) writeFileSync(file, data, { flag: 'wx' })
}
function pack(p: Project, id: string, dir: string) {
  const out = join(dir, 'Exports')
  mkdirSync(out, { recursive: true })
  for (const [name, value] of reports(p, [...groups])) {
    const f = basename(name)
    const target = f.startsWith('Track_1.') ? id + f.substring(7) : id + '_' + f
    save(join(out, target), value)
  }
  const a = assess(p)
  console.log(
    id,
    JSON.stringify({
      approved: a.q.approved,
      done: a.done,
      issues: a.q.findings.map((x) => [x.code, x.count]),
      bytes: Buffer.byteLength(encode(p))
    })
  )
}
for (const [i, id] of ['Balanced_Growth_Production', 'Career_Guide_Production'].entries())
  test(
    'plan ' + id,
    async () => {
      const dir = resolve('test-output', id),
        file = join(dir, id + '.barastudio')
      mkdirSync(dir, { recursive: true })
      const source = load('BARA_IMAGE_38/' + (i ? 'Industrial' : 'GrowthReference'))
      source.name = 'BARA STUDIO — ' + (i ? 'Career Guide Production' : 'Balanced Growth Production')
      const k = defaults(
        i ? 2 : 4,
        i
          ? '40대 이후 준비할 수 있는 기술 분야 5가지'
          : '열심히 살아도 제자리라고 느껴질 때 먼저 돌아봐야 할 것들'
      )
      if (!i) Object.assign(k, { target: 562, channel: '균형잡힌 성장' })
      const p = configure(source, k)
      const book = p.ai.writer!
      if (!i) book.draft.settings.channel = k.channel
      let voice = active(p).narration!
      if (i) {
        const report = JSON.parse(readFileSync(join(dir, 'Reports/CareerVoice.json'), 'utf8'))
        voice = narration.parse(report.d)
        p.mediaAssets.push(...report.assets)
        expect(p.ai.research!.studies.flatMap((x) => x.sources)).toHaveLength(6)
      }
      const plan = createNarrationPlan(p, voice, {
        origin: 0,
        strategy: 'A1',
        captions: 'original',
        duck: false
      })
      const q = applyNarrationPlan(p, plan)
      const measured = plan.seconds
      const diff = k.target - measured
      console.log(
        id,
        'seconds',
        measured,
        'target difference',
        diff,
        'captions',
        active(q).captions?.tracks[0].cues.length
      )
      save(
        join(dir, 'Timing.json'),
        JSON.stringify(
          {
            target: k.target,
            measured,
            difference: diff,
            action: diff < 0 ? 'extend sequence or review wording' : 'review pauses and outro hold',
            edits: 0
          },
          null,
          2
        )
      )
      const old = q.ai!.storyboard!
      const timing = timingPlan(q, old)
      expect(timing.conflicts).toEqual([])
      const board = timing.board
      q.ai!.storyboard = board
      if (!i) {
        const s = active(q),
          result = q.ai!.images!.results.find((x) => x.status === 'Approved')!,
          scene = board.scenes.find((s) => s.shots.some((h) => h.asset === result.media))!
        const shot = scene.shots.find((x) => x.asset === result.media)!
        const c = {
          ...base('V1', crypto.randomUUID(), 'Approved portrait', scene.start, shot.frames),
          assetId: result.media,
          type: 'image' as const,
          camera: preset(0, shot.frames, q.settings, 30, crypto.randomUUID(), 'subtle')
        }
        s.tracks.find((x) => x.id === 'V1')!.clips.push(c)
        expect(board.total).toBe(16860)
      } else {
        const list = book.draft.chapters.slice(1, 6).map((x) => x.title)
        const titles = active(q).tracks.find((x) => x.id === 'V4')!
        for (const [j, name] of list.entries()) {
          const scene = board.scenes.find((x) => x.chapter === book.draft.chapters[j + 1].id)!
          const title = template(1, '0' + (j + 1) + '    ' + name + '    /    Q-Net')
          title.size = 45
          Object.assign(title.design.box, { x: 0.5, y: 0.18, w: 0.82 })
          titles.clips.push(titleClip(title, 'V4', scene.start, 120))
        }
        const table = template(1, list.join('   ·   '))
        table.size = 33
        Object.assign(table.design.box, { x: 0.5, y: 0.24, w: 0.9 })
        titles.clips.push(titleClip(table, 'V4', board.scenes.at(-2)!.start, 100))
      }
      const ready = snapshot(await prepare(q, [13], []), [], 'case')
      expect(ready.ai.stock?.plan?.rows.length).toBeGreaterThan(50)
      const target = i ? file : join(dir, 'Reviewed.barastudio')
      save(target, encode(rebase(ready, target)))
      const reopened = decode(readFileSync(target, 'utf8'))
      expect(reopened.ai!.production!.config.topic).toBe(k.topic)
      expect(reopened.ai!.storyboard!.scenes.map((s) => s.id)).toEqual(old.scenes.map((s) => s.id))
      expect(active(reopened).narration!.original).toBe(voice.original)
      pack(reopened, id, i ? dir : join(dir, 'Reviewed'))
    },
    180000
  )
for (const [i, id] of ['Production_Demo_03M', 'Full_Production_20M', 'AI_Shorts_60'].entries())
  test(
    'pack ' + id,
    async () => {
      const dir = resolve('test-output', i ? '' : 'Phase4', id)
      const file = join(dir, id + '.barastudio'),
        p = decode(readFileSync(file, 'utf8'))
      const out = join(dir, 'Exports', id + '.mp4')
      const r = await probe(resolve('resources/ffmpeg/win32-x64/ffprobe.exe'), out)
      const frames = r.streams.find((x) => x.type === 'video')!.frames!
      expect(frames).toBe([5400, 36000, 1800][i])
      const report = JSON.parse(readFileSync(join(dir, 'Reports/Render_Report.json'), 'utf8'))
      expect(report.validation).toBe('full')
      p.ai!.production!.exported = { file: basename(out), frames, revision: outputKey(p), at: report.ended }
      const q = snapshot(p, [], 'verified')
      const dest = join(dir, 'Exports', id + '.barastudio')
      save(dest, encode(rebase(q, dest)))
      const copy = decode(readFileSync(dest, 'utf8'))
      expect(copy.ai?.production?.exported?.frames).toBe(frames)
      pack(copy, id, dir)
    },
    120000
  )
