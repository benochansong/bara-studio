import { resolve, join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { TTSEngine } from '../src/main/tts/engine'
import { concatenate } from '../src/main/tts/audio'
import { type Voice, type Draft, empty, settings, current } from '../src/shared/tts/model'
import { segment, timing, request } from '../src/shared/tts/script'
import type { MediaAsset } from '../src/shared/project'
export const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
export function setup(id: string) {
  const root = resolve('test-output', id),
    out = join(root, 'Exports'),
    reports = join(root, 'Reports'),
    engine = new TTSEngine(resolve('.tools/tts'), ff, join(root, 'Speech'))
  async function init() {
    await Promise.all([out, reports, join(root, 'Media')].map((p) => mkdir(p, { recursive: true })))
    const voices = await engine.voices()
    const ko = voices.find((v) => v.locale === 'ko-KR')!,
      en = voices.find((v) => v.locale === 'en-US')!
    if (!ko || !en) throw Error('voices')
    console.log(voices)
    return { ko, en }
  }
  const assets: MediaAsset[] = []
  async function generate(d: Draft, start = 0, end = d.segments.length, force = false) {
    for (let i = start; i < end; i++) {
      const s = d.segments[i]
      const r = await engine.generate(request(d, s), force)
      assets.push(r.raw, r.audio)
      s.takes.push(r.take)
      s.active = r.take.id
      if (i % 10 === 0) console.log('sentence', i, r.take.ms, r.take.cache, process.memoryUsage().rss)
    }
  }
  async function save(d: Draft, name: string, raw = false) {
    const map = new Map(assets.map((a) => [a.id, a.absolutePath]))
    const items = timing(d, raw).map((t, i) => {
      const v = current(d.segments[i])!
      return { before: t.gap, after: 0, path: map.get(raw ? v.raw : v.asset)! }
    })
    await concatenate(ff, items, join(out, name + '.wav'), new AbortController().signal)
  }
  async function sample(ko: Voice, en: Voice) {
    const d = segment(
      empty(ko),
      `안녕하세요. 바라 스튜디오입니다.
오늘은 미래를 바꾸는 다섯 가지 산업 기술에 대해 알아보겠습니다.
산업안전기사는 산업 현장의 안전을 다루는 자격입니다.
평균 연봉이 1억 2,500만 원이라면 월평균 급여는 얼마일까요?
2027년에는 인공지능과 로봇 기술이 우리 생활에 어떤 변화를 가져올까요?
AI와 CPU, GPU의 차이를 알아보겠습니다.
대한민국의 전기, 기계, 건설, 화학 산업을 소개합니다.
지금부터 TOP 10 순위를 살펴보겠습니다.`
    )
    const e = segment(
      empty(en),
      'Welcome to BARA STUDIO. Today, we explore five technologies that could transform the future. Artificial intelligence and robotics are changing the way we work.'
    )
    e.speakers[0].settings.rate = 1.05
    await generate(d)
    await generate(e)
    e.speakers[0].id = '02'
    e.segments.forEach((s) => (s.speaker = '02'))
    await save(d, 'Korean_Narration')
    await save(e, 'English_Narration')
    await save(d, 'Speaker_01')
    await save(e, 'Speaker_02')
    const all = { ...d, speakers: [...d.speakers, ...e.speakers], segments: [...d.segments, ...e.segments] }
    await save(all, 'Bilingual')
    await writeFile(join(reports, 'Bilingual.json'), JSON.stringify({ timing: timing(all), all }, null, 2))
    console.log('sample', timing(all).at(-1)!.end / 48000, settings.parse(ko), current(d.segments[0]))
  }
  return { engine, root, out, reports, init, generate, save, assets, sample }
}
