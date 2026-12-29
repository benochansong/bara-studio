import { test, expect } from 'vitest'
import { existsSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { analyzePCM, pcm } from '../src/main/tts/audio'
import { example } from './examplePipeline'
import { cards } from './fixtures/koCards'
import { active, contentLength, projectSchema } from '../src/shared/project'
import { decode, encode, rebase } from '../src/main/services/files'
import { applyNarrationPlan, createNarrationPlan } from '../src/shared/tts/plan'
import { current } from '../src/shared/tts/model'
import { preset } from '../src/shared/sync/model'
import { apply, analyze, build } from '../src/shared/sync/engine'
import { isSound } from '../src/shared/audio/model'
import { bounds } from '../src/shared/audio/clock'
import { checkLinks } from '../src/shared/transitions/timing'
const source = 'BARA_KOREAN_LONGFORM_TEST',
  input = resolve('test-output', source, source + '.barastudio')
test.runIf(existsSync(input))(
  '20 minutes of local Korean speech, five real renders, 3s longer take, ripple and conflict guards',
  async () => {
    const id = 'BARA_AUTO_SYNC_LONGFORM',
      root = resolve('test-output', id),
      dir = join(root, 'Media'),
      speech = join(root, 'Speech'),
      reports = join(root, 'Reports')
    for (const path of [dir, reports, speech, join(root, 'Exports')]) mkdirSync(path, { recursive: true })
    if (!existsSync(join(dir, 'Card0.png'))) cards(dir)
    const file = join(root, id + '.barastudio'),
      report = join(reports, 'Sync.json')
    const frames = [0, 9000, 18000, 27000, 35970]
    await example(
      id,
      () => {},
      frames.map((f) => ['Window' + f, { width: 1920, height: 1080, fps: '30' }, f + 30, [], f]),
      false,
      (p) => {
        const src = decode(readFileSync(input, 'utf8')),
          d = active(src).narration!
        d.segments = d.segments.slice(0, d.placed!.timing.filter((x) => x.end <= 57600000).length)
        d.placed = undefined
        d.original = d.segments.map((a) => a.text).join(' ')
        const assets = new Set(d.segments.flatMap((a) => a.takes.flatMap((t) => [t.raw, t.asset])))
        for (const m of src.mediaAssets.filter((m) => assets.has(m.id))) {
          const path = join(speech, basename(m.absolutePath))
          if (!existsSync(path)) copyFileSync(m.absolutePath, path)
          p.mediaAssets.push({ ...m, absolutePath: path })
        }
        const q = createNarrationPlan(p, d, { origin: 0, strategy: 'A1', captions: 'off', duck: false })
        const last = q.timing.at(-1)!,
          extra = 57600000 - last.end
        expect(extra).toBeGreaterThanOrEqual(0)
        last.gap += extra
        last.start += extra
        last.end += extra
        const a = projectSchema.parse(applyNarrationPlan(p, q))
        const c = preset(4)
        Object.assign(c, {
          target: 1200,
          camera: -1,
          motion: false,
          music: false,
          transition: 1,
          transitionTime: 0.2
        })
        const images = p.mediaAssets.filter((m) => m.type === 'image')
        const { blocks } = analyze(a, c)
        c.links = blocks.map(({ scene, lines }, i) => ({
          id: scene.id,
          assets: [images[(lines[0].paragraph + i) % images.length].id]
        }))
        const rss = process.memoryUsage().rss,
          plan = build({ p: a, config: c })
        expect(plan.issues.filter((v) => v.level === 'critical').slice(0, 2)).toEqual([])
        expect(plan.missing).toBe(0)
        expect(plan.end).toBe(36000)
        writeFileSync(
          report,
          JSON.stringify({ fullMs: plan.elapsed, rssDelta: process.memoryUsage().rss - rss, pause: extra })
        )
        return apply(a, plan)
      }
    )
    if (process.env.BARA_SYNC_LONG_MP4 === '1')
      await example(id, () => {}, [[id, { width: 1920, height: 1080, fps: '30', crf: 20 }, 36000]])
    const p = decode(readFileSync(file, 'utf8')),
      s = active(p),
      u = s.sync!,
      timing = s.narration!.placed!.timing
    const voice = s.tracks.find((t) => t.id === 'A1')!.clips.filter(isSound),
      v = s.tracks.find((t) => t.id === 'V1')!.clips,
      cues = s.captions!.tracks[0].cues
    expect(contentLength(s)).toBe(36000)
    expect(checkLinks(p)).toBe(true)
    expect(v.length).toBe(timing.length)
    expect(cues.length).toBe(timing.length)
    const audioError = voice.map((a, i) => Math.abs(bounds(a, p.settings).start - timing[i].start))
    expect(Math.max(...audioError)).toBe(0)
    const captionError = cues.map((a, i) =>
      Math.abs(
        a.startFrame -
          Math.max(
            0,
            (timing[i].start + current(s.narration!.segments[i])!.quality.leading) / 1600 -
              u.config.lead * 0.03
          )
      )
    )
    expect(Math.max(...captionError)).toBeLessThanOrEqual(1)
    for (const [i, a] of v.entries())
      expect(a.startFrame).toBe(i ? v[i - 1].startFrame + v[i - 1].durationFrames : 0)
    const check = frames.map((f) => ({
      f,
      scene: v.findIndex((a) => a.startFrame <= f && a.startFrame + a.durationFrames > f),
      nearest: timing.findLastIndex((t) => t.start <= 1600 * f)
    }))
    const j = check[2].scene,
      change = structuredClone(p),
      seq = active(change),
      d = seq.narration!,
      a1 = seq.tracks.find((t) => t.id === 'A1')!.clips.filter(isSound)
    const take = current(d.segments[j])!,
      m = change.mediaAssets.find((x) => x.id === take.asset)!,
      out = join(speech, 'Extended24-' + take.id + '.wav')
    const samples = take.quality.samples,
      more = samples + 144000
    if (!existsSync(out))
      execFileSync(
        resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
        [
          '-v',
          'error',
          '-n',
          '-i',
          m.absolutePath,
          '-af',
          'atempo=' + samples / more + ',apad,atrim=end_sample=' + more,
          '-ar',
          '48000',
          '-c:a',
          'pcm_s24le',
          out
        ],
        { windowsHide: true }
      )
    m.absolutePath = out
    m.name = basename(out)
    m.bytes = statSync(out).size
    m.modifiedAt = statSync(out).mtime.toISOString()
    m.metadata.duration = more / 48000
    take.quality = analyzePCM(pcm(readFileSync(out)))
    expect(take.quality.samples).toBe(more)
    const clip = a1[j]
    clip.durationFrames += 90
    clip.sourceOutFrame += 90
    clip.sourceSeconds!.end += 3
    d.placed!.timing[j].end += 144000
    for (let k = j + 1; k < a1.length; k++) {
      a1[k].startFrame += 90
      d.placed!.timing[k].start += 144000
      d.placed!.timing[k].end += 144000
      expect(bounds(a1[k], p.settings).start - timing[k].start).toBe(144000)
    }
    const req = {
      p: change,
      config: u.config,
      scope: { mode: 'ripple' as const, ids: [u.scenes[j].id], exclude: [] }
    }
    const partial = build(req)
    expect(partial.issues.filter((a) => a.level === 'critical').slice(0, 3)).toEqual([])
    const next = apply(change, partial),
      after = active(next)
    expect(contentLength(after)).toBe(36090)
    for (let k = j + 1; k < a1.length; k++) {
      expect(after.captions!.tracks[0].cues[k].startFrame - cues[k].startFrame).toBe(90)
      expect(after.tracks.find((t) => t.id === 'V1')!.clips[k].startFrame - v[k].startFrame).toBe(90)
    }
    expect(after.captions!.tracks[0].cues.slice(0, j)).toEqual(cues.slice(0, j))
    const revised = join(root, id + '-Ripple-90f.barastudio')
    if (!existsSync(revised)) writeFileSync(revised, encode(rebase(next, revised)), { flag: 'wx' })
    const restored = decode(readFileSync(revised, 'utf8'))
    expect(contentLength(active(restored))).toBe(36090)
    for (const asset of restored.mediaAssets) {
      const f = statSync(asset.absolutePath)
      expect(f.mtime.toISOString()).toBe(asset.modifiedAt)
      expect(f.size).toBe(asset.bytes)
    }
    const pinned = build({ ...req, config: { ...u.config, pins: [v[j + 1].startFrame] } })
    expect(pinned.issues.some((x) => x.code === 'pin' && x.level === 'critical')).toBe(true)
    expect(() => apply(change, pinned)).toThrow()
    seq.tracks.find((t) => t.id === 'V1')!.locked = true
    const locked = build(req)
    expect(locked.issues.some((x) => x.code === 'locked' && x.level === 'critical')).toBe(true)
    expect(() => apply(change, locked)).toThrow()
    const stats = {
      ...JSON.parse(readFileSync(report, 'utf8')),
      count: v.length,
      transitions: s.transitions?.length,
      frames: check,
      j,
      after: v.length - j - 1,
      partialMs: partial.elapsed,
      peakRSSkb: process.resourceUsage().maxRSS,
      audioError: Math.max(...audioError),
      captionError: Math.max(...captionError),
      locked: true,
      pinned: true
    }
    writeFileSync(report, JSON.stringify(stats, null, 2))
    console.log(stats)
  },
  7200000
)
