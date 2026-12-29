import { expect, test } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createNarrationPlan, applyNarrationPlan } from '../src/shared/tts/plan'
import { decode, encode } from '../src/main/services/files'
import { newProject, active } from '../src/shared/project'
import { document, newBook, uid } from '../src/shared/script/model'
import { paragraph, complete, body } from '../src/shared/script/chapters'
import { checkpoint, diff } from '../src/shared/script/revise'
import { duration } from '../src/shared/script/timing'
import { extensions, serialize, deserialize, narrate, exportSettings } from '../src/shared/script/files'
import { facts, review, scenePlan } from '../src/shared/script/review'
import { narration } from '../src/shared/tts/model'
import { editorialA } from './fixtures/editorialA'
import { editorialB } from './fixtures/editorialB'
import { growth } from './fixtures/growthEdited'
const topics = {
  A: [
    '채용 공고의 업무란',
    '식품 공장 전경',
    '포장 설비 이력과 도면',
    '출입구 동선도',
    '보관 창고 온도 기록',
    '설비별 사용량 비교',
    '배관 도면과 실습 교육장',
    '업무 비교표',
    '교육 상담 질문지'
  ],
  B: [
    '공장 안의 작은 상자',
    '섬과 공장을 잇는 가상 지도',
    '포장 검수 영상과 분류 결과',
    '운반 로봇의 이동 경로',
    '이미지 센서와 회로 모식도',
    '간섭을 이해하기 위한 물결 비유',
    '가상 화물 운송 경로',
    '상자의 여정 요약',
    '섬의 관측소에 도착한 상자'
  ],
  C: [
    '잠들기 전의 방',
    '메모가 놓인 테이블',
    '하루를 반으로 나눈 기록',
    '동료와 대화하는 장면',
    '회의 전 질문 메모',
    '퇴근 전 내일 할 일',
    '손으로 만든 달력',
    '조용한 저녁 책상'
  ]
}
const english = {
  A: 'careers|factory|electrical maintenance|workplace safety|cold storage|energy management|pipe welding|comparison|training',
  B: 'parcel|map|computer vision|robot arm|semiconductor|wave interference|air cargo|journey|observatory',
  C: 'evening|notebook|time diary|colleagues|meeting notes|leaving work|calendar|desk'
}
for (const key of ['A', 'B', 'C'] as const)
  test.skipIf(!process.env.BARA_LOCAL_TEST)(
    'Demo ' + key,
    async () => {
      const dir = resolve('test-output/Script34-production')
      const load = async (name: string) => JSON.parse(await readFile(join(dir, name + '.json'), 'utf8'))
      const initial = document.parse(await load(key))
      const p = newProject(
        'BARA STUDIO — ' +
          { A: 'Career Guide Script Demo', B: 'Technology Documentary Demo', C: 'Balanced Growth Demo' }[key]
      )
      p.metadata.description =
        '검토용 편집본 · 버전에 로컬 모델 미검증 원문 포함. 기술·안전·자격·수치의 사실 관계는 별도 확인하세요.'
      initial.projectId = p.id
      initial.settings.model = { provider: 'ollama', model: 'qwen3:4b' }
      let b = checkpoint({ ...newBook(p.id), draft: initial }, 'Qwen · 검토 전 초안', 'AI')
      if (key === 'A') {
        const v = document.parse(await load('A-rewrite'))
        v.projectId = p.id
        v.settings.model = initial.settings.model
        expect(diff(initial, v).length).toBeGreaterThan(0)
        expect(v.chapters.slice(3).map(body)).toEqual(initial.chapters.slice(3).map(body))
        b = checkpoint({ ...b, draft: v }, 'Qwen · 전기설비 챕터 재생성 · 미검증', 'AI')
      }
      const d = document.parse(initial)
      d.revision++
      d.updated = Date.now()
      d.title = key === 'A' ? d.settings.topic : key === 'B' ? d.titles[1] : d.titles[1]
      d.message =
        key === 'A'
          ? '직무와 근무 환경을 기준으로 관심 분야 찾기'
          : key === 'B'
            ? '가상의 상자 하나를 따라 기술 사이의 연결을 살펴본다.'
            : '하루를 돌아보며 나에게 맞는 작은 변화를 찾는다.'
      const text = { A: editorialA, B: editorialB, C: growth }[key]
      const blocks = text.split('\n\n')
      expect(blocks).toHaveLength(d.chapters.length)
      d.settings.speed = key === 'A' ? 4.25 : key === 'B' ? 4.35 : 4.8
      d.chapters.forEach((c, i) => {
        const visual = topics[key][i]
        c.visual = visual
        c.purpose = c.title
        c.message = visual
        c.keywords = visual
        c.check =
          key === 'A'
            ? '업무 범위, 안전 요건, 연봉 조건 및 자격시험 기준일 확인'
            : key === 'B'
              ? '기술 원리와 가상 활용 시나리오 구분, 공식 기술 자료 확인'
              : '가정한 예시와 일상 제안 검토'
        c.paragraphs = blocks[i].split('\n').map((line) => {
          const p = paragraph(line, d.settings)
          p.direction = {
            ...p.direction,
            visual,
            search: visual,
            english: english[key].split('|')[i],
            real: false,
            type: key === 'B' ? 'Infographic' : 'Stock'
          }
          return p
        })
        c.parts = c.paragraphs.length
      })
      expect(complete(d)).toBe(true)
      if (key === 'C') {
        const { plan, assets, result } = await load('Reports/Voice-edited')
        const prior = await load('Reports/Voice')
        const voice = narration.parse(plan)
        expect(voice.original).toBe(narrate(d))
        active(p).narration = voice
        p.mediaAssets = assets
        expect(duration(d, voice).measured).toBeCloseTo(result.measured, 4)
        expect(Math.abs(result.measured - 562)).toBeLessThan(28.1)
        const id = uid()
        d.settings.profile = id
        b.profiles.push({
          id,
          name: '균형잡힌 성장',
          settings: d.settings,
          created: d.created,
          updated: d.updated,
          kind: 'channel'
        })
        console.log('Measured', prior.result, result)
      }
      b = checkpoint({ ...b, draft: d }, '편집본 · 출처 검토 필요', 'mixed')
      p.ai = { v: 1, versions: [], routes: [], writer: b }
      if (key === 'C') {
        const plan = createNarrationPlan(p, active(p).narration!, {
          origin: 0,
          strategy: 'new',
          captions: 'original',
          duck: false
        })
        const trial = {
          ...p,
          ai: { ...p.ai, writer: { ...b, draft: { ...d, status: 'approved' as const } } }
        }
        const placed = applyNarrationPlan(trial, plan)
        const paragraphs = placed.ai!.writer!.draft.chapters.flatMap((c) => c.paragraphs)
        expect(paragraphs.flatMap((x) => x.clips)).toHaveLength(90)
        expect(paragraphs.flatMap((x) => x.cues)).toHaveLength(90)
        expect(d.chapters[0].paragraphs[0].clips).toHaveLength(0)
      }
      const project = join(dir, key + '.barastudio')
      await writeFile(project, encode(p))
      const opened = decode(await readFile(project, 'utf8'))
      expect(opened.ai?.writer?.draft).toEqual(d)
      expect(opened.ai?.writer?.versions.length).toEqual(b.versions.length)
      const report = (v: typeof d) => ({
        estimate: duration(v).estimate,
        target: v.settings.target,
        allocation: v.chapters.reduce((n, c) => n + c.target, 0),
        stats: review(v).stats,
        duplicates: review(v).findings.filter((x) => x.code === 'duplicate').length,
        facts: facts(v).length,
        scenes: scenePlan(v).length
      })
      await writeFile(
        join(dir, 'Reports', key + '.json'),
        JSON.stringify({ original: report(initial), edited: report(d) }, null, 2)
      )
      const t = duration(d, active(p).narration)
      for (const format of extensions.options) {
        const file = join(dir, 'Exports', key + '.' + format)
        const data = serialize(d, exportSettings.parse({ format }), t)
        await writeFile(file, data)
        const raw = await readFile(file, 'utf8')
        expect(raw).toEqual(data)
        const restored = deserialize(p.id, format, raw)
        if (format !== 'txt') expect(narrate(restored)).toBe(narrate(d))
      }
      await writeFile(
        join(dir, 'Exports', key + '-narration.txt'),
        serialize(d, exportSettings.parse({ kind: 'narration' }))
      )
    },
    60000
  )
