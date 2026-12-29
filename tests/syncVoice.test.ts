import { test, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { writeFile, mkdtemp } from 'node:fs/promises'
import { setup } from './ttsRun'
import { empty } from '../src/shared/tts/model'
import { segment, timing } from '../src/shared/tts/script'
import { defaults } from '../src/shared/korean/model'
import { createPronunciationPlan, applyPronunciationPlan } from '../src/shared/korean/plan'
import { worker } from '../src/main/speech/runtime'
import { run } from '../src/main/engine/runner'
import { ff } from './ttsRun'
import { balanced, workerResult } from '../src/shared/speech/model'
const script = `안녕하세요. 바라 스튜디오입니다. 오늘은 미래를 바꾸는 다섯 가지 산업 기술을 살펴봅니다. 작은 부품 하나가 공장을 나와 하늘을 날기까지 어떤 기술이 필요할까요?

첫 번째는 인공지능입니다. 카메라가 부품의 표면을 촬영하면 화면에 작은 흠집이 보입니다. 같은 무늬처럼 보여도 빛이 비치는 방향에 따라 색과 그림자가 달라집니다. 다양한 조건에서 모은 사진을 학습한 모델은 검사할 위치를 찾아 표시합니다. 작업자는 표시된 부분을 확대하고 실제로 손상된 곳인지 확인합니다.

두 번째는 로봇 자동화입니다. 검사를 마친 부품을 로봇 팔이 집어 올립니다. 가벼운 종이 상자와 무거운 금속 부품을 옮길 때는 잡는 힘이 달라야 합니다. 센서가 물체의 위치와 힘의 변화를 기록하면 제어기는 이동 경로를 조절합니다. 같은 작업을 반복하는 동안에도 주변 상황에 맞춰 움직이는 과정입니다.

세 번째는 차세대 반도체입니다. 로봇에 달린 카메라가 보낸 영상은 어디서 처리할까요? 반도체 안에서는 작은 스위치가 켜지고 꺼지면서 계산이 이루어집니다. 설계자는 계산에 필요한 데이터를 가까이 두거나 여러 연산을 동시에 처리할 방법을 찾습니다. 전력 소비와 열을 줄이는 일도 중요한 과제입니다.

네 번째는 양자컴퓨팅입니다. 새로운 소재를 연구할 때는 원자와 전자가 어떻게 상호작용하는지 알아야 합니다. 양자컴퓨터로 이런 현상을 모사하려는 연구가 진행되고 있습니다. 계산 과정에서 생기는 오류를 줄이고 결과를 검증하는 기술이 필요합니다. 연구자는 기존 컴퓨터의 계산 결과와 실험 자료를 함께 비교합니다.

다섯 번째는 미래 항공 모빌리티입니다. 이제 완성된 부품이 전기로 움직이는 항공기에 들어간다고 상상해 보세요. 날개와 추진 장치의 설계에 따라 비행에 필요한 에너지가 달라집니다. 배터리의 무게와 운항 거리도 서로 연결되어 있습니다. 조용한 이착륙과 안전한 운항을 위해 여러 분야의 기술자가 함께 일합니다.

작은 부품에서 출발해 하늘까지 왔습니다. 오늘 살펴본 기술 중 여러분이 더 알고 싶은 분야는 무엇인가요? 지금까지 바라 스튜디오였습니다.`
test('Generate seven chapters with system Korean voice and transcribe real WAV', async () => {
  const id = 'BARA_AUTO_SYNC_PRODUCTION_DEMO',
    x = setup(id),
    report = join(x.reports, 'Voice.json')
  if (existsSync(report)) return
  try {
    const { ko } = await x.init(),
      raw = segment(empty(ko), script)
    Object.assign(raw.speakers[0].settings, { rate: 0.87, profile: 'Natural', pause: 360, paragraph: 720 })
    const d = applyPronunciationPlan(id, raw, createPronunciationPlan(id, raw, defaults()))
    expect(new Set(d.segments.map((s) => s.chapter)).size).toBe(7)
    await x.generate(d)
    const stamps = timing(d)
    await writeFile(join(x.reports, 'Takes.json'), JSON.stringify({ d, assets: x.assets, stamps }))
    if (!existsSync(join(x.out, 'Narration.wav'))) await x.save(d, 'Narration')
    const cache = await mkdtemp(resolve('.tools/speech/sync-')),
      input = join(cache, 'input.wav'),
      signal = new AbortController().signal
    await run(ff, [
      '-v',
      'error',
      '-nostdin',
      '-i',
      join(x.out, 'Narration.wav'),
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
      prompt: '바라 스튜디오. 인공지능, 로봇 자동화, 차세대 반도체, 양자컴퓨팅, 미래 항공 모빌리티.'
    }
    const result = workerResult.parse(
      (
        await worker(
          home,
          { op: 'run', root, identity, options, input, cache, mapping: 'production' },
          signal
        )
      ).result
    )
    expect(result.parts.length).toBeGreaterThan(5)
    await writeFile(report, JSON.stringify({ d, assets: x.assets, stamps, result, options }), { flag: 'wx' })
  } finally {
    x.engine.close()
  }
}, 1800000)
