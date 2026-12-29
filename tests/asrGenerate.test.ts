import { test, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { setup, ff } from './ttsRun'
import { empty } from '../src/shared/tts/model'
import { segment } from '../src/shared/tts/script'
import { defaults } from '../src/shared/korean/model'
import { createPronunciationPlan, applyPronunciationPlan } from '../src/shared/korean/plan'
import { applyNarrationPlan, createNarrationPlan } from '../src/shared/tts/plan'
import { active, newProject } from '../src/shared/project'
import { extract } from '../src/main/speech/extract'
import { worker } from '../src/main/speech/runtime'
import { balanced, workerResult } from '../src/shared/speech/model'
import { boardFor } from '../src/shared/mixer/board'
import { mkdtemp } from 'node:fs/promises'
const script = `안녕하세요. 바라 스튜디오입니다.
오늘은 미래 산업을 변화시킬 다섯 가지 기술을 살펴보겠습니다.
첫 번째는 인공지능입니다.
두 번째는 로봇 자동화 기술입니다.
세 번째는 차세대 반도체 기술입니다.
네 번째는 양자컴퓨팅입니다.
다섯 번째는 미래 항공 모빌리티입니다.
이 사업의 예시 투자금은 5,000만 원입니다.
프로젝트의 가상 목표 일정은 2027년 12월입니다.
CPU와 GPU는 서로 다른 연산 특성을 가지고 있습니다.`
test('Real local Heami → A1 → master mixer → Whisper Small', async () => {
  const id = 'BARA_SPEECH_RECOGNITION_DEMO',
    x = setup(id),
    file = join(x.reports, 'Recognized.json')
  if (existsSync(file)) return
  try {
    const { ko } = await x.init(),
      raw = segment(empty(ko), script)
    raw.speakers[0].settings.pause = 480
    const d = applyPronunciationPlan(id, raw, createPronunciationPlan(id, raw, defaults()))
    await x.generate(d)
    const p = newProject(id)
    p.mediaAssets.push(...x.assets)
    const a = applyNarrationPlan(
        p,
        createNarrationPlan(p, d, { origin: 0, strategy: 'A1', captions: 'off', duck: false })
      ),
      s = active(a)
    const items = s.tracks
      .filter((t) => t.kind === 'audio')
      .flatMap(({ clips, ...track }) =>
        clips.map((clip) => ({ track: { ...track, kind: 'audio' as const }, clip }))
      )
    const to = s.narration!.placed!.timing.at(-1)!.end / 48000
    const dir = await mkdtemp(resolve('.tools/speech/demo-')),
      signal = new AbortController().signal
    const source = { kind: 'narration' as const, id: 'A1', from: 0, to, offset: 0 },
      options = {
        ...balanced,
        language: 'ko',
        beam: 5,
        prompt:
          '미래 산업 기술, 바라 스튜디오, 인공지능, 로봇 자동화, 차세대 반도체, 양자컴퓨팅, 항공 모빌리티, CPU와 GPU.'
      }
    const input = await extract(
      {
        items,
        settings: a.settings,
        projectId: p.id,
        revision: '1',
        source,
        board: boardFor(s),
        options,
        force: false
      },
      async (id) => ({ revision: id, path: p.mediaAssets.find((x) => x.id === id)!.absolutePath! }),
      dir,
      ff,
      ff.replace('ffmpeg.exe', 'ffprobe.exe'),
      signal,
      () => {}
    )
    const root = resolve('.tools/speech/models/small'),
      home = resolve('.')
    const { identity } = await worker(home, { op: 'verify', root }, signal)
    const r = await worker(
      home,
      { op: 'run', root, identity, options, cache: dir, input, mapping: source },
      signal
    )
    const result = workerResult.parse(r.result)
    console.log(
      to,
      result.parts.map((x) => x.text),
      result.metrics
    )
    expect(result.parts.length).toBeGreaterThan(2)
    await writeFile(file, JSON.stringify({ d, assets: x.assets, result, source, options }), { flag: 'wx' })
  } finally {
    x.engine.close()
  }
}, 600000)
