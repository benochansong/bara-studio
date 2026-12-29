import { test, expect } from 'vitest'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { engine, req } from './fixtures/ai'
import { short, long } from './fixtures/phaseScript'
import { Ollama } from '../src/main/ai/ollama/provider'
import { groups, assemble } from '../src/shared/ai/long'
import type { AIRequest } from '../src/shared/ai/tasks'
import { schemas } from '../src/shared/ai/output'
test.skipIf(!process.env.BARA_LOCAL_TEST)(
  'real Korean generation',
  async () => {
    const { e, j, events } = await engine()
    e.registry.remove('fixture')
    e.registry.register(new Ollama(() => 11434))
    await e.registry.refresh(j.data.settings, new AbortController().signal)
    const provider = e.registry.get('ollama').info
    console.log(provider)
    expect(provider.status).toBe('connected')
    const root = resolve('test-output/Ollama32')
    await mkdir(root, { recursive: true })
    const run = async (
      name: string,
      prompt: string,
      format: AIRequest['format'] = 'text',
      task: AIRequest['task'] = 'CHAT',
      maxOutputTokens = 3072
    ) => {
      const r = req()
      const result = await e.run({
        ...r,
        policy: 'refresh',
        task,
        format,
        prompt,
        model: { provider: 'ollama', model: process.env.BARA_LOCAL_TEST! },
        options: { ...r.options, maxOutputTokens, temperature: 0.2, language: 'ko', timeout: 600, seed: 23 }
      })
      const deltas = events.filter((v) => v.id === r.id && v.text).length
      if (result.status === 'completed')
        await writeFile(resolve(root, name + '.json'), JSON.stringify({ prompt, result, deltas }, null, 2))
      console.log(name, result.status, result.error, result.metrics?.tps, deltas)
      expect(result.status).toBe('completed')
      expect(result.text).toMatch(/[가-힣]/)
      expect(result.text).not.toContain('�')
      expect(deltas).toBeGreaterThan(0)
      return result
    }
    await run(
      'A',
      '안녕하세요. 인공지능이 영상 제작에 어떻게 활용되는지 초보자도 이해할 수 있도록 다섯 문장으로 설명해 주세요.'
    )
    await run(
      'Intro',
      '미래 산업에서 활용되는 기술직 5가지. 친절한 한국어 유튜브 도입부 나레이션만 약 30초 분량으로 작성해 주세요. 검증되지 않은 연봉 수치 제외.',
      'text',
      'SCRIPT_GENERATION'
    )
    const plan = await run(
      'B',
      '미래 산업을 변화시키는 다섯 가지 기술. 각 기술 하나씩 순서대로 1 인공지능, 2 로봇 자동화, 3 반도체 산업, 4 양자컴퓨팅, 5 미래 항공 모빌리티. 정확히 다섯 챕터로 한국어 영상 기획 초안을 작성하세요. 각 챕터별 키워드 3개와 간단한 나레이션 한 문장, 자료 영상 유형, 이미지 설명, 표시 시간 초와 사실 확인 여부를 작성하세요.',
      'outline',
      'SCENE_PLANNING',
      2400
    )
    expect(schemas.outline.parse(JSON.parse(plan.text!)).chapters).toHaveLength(5)
    for (const [name, text] of [
      ['3', short],
      ['10', long.slice(0, long.indexOf('\n\n', long.length / 2))],
      ['20', long]
    ]) {
      const sections = groups(text, 3800),
        done = new Map()
      for (const [i, x] of sections.entries()) {
        const result = await run(
          'C' + name + '-' + i,
          '다음 원고에서 한글 핵심 키워드 다섯 개만 추출하세요.\n' + x.text,
          'keywords',
          'KEYWORD_EXTRACTION',
          192
        )
        done.set(x.id, result)
      }
      expect(assemble(sections, done)).toBeTruthy()
      console.log(name, text.length, sections.length)
    }
    const r = req()
    const pending = e.run({ ...r, prompt: '긴 설명을 상세히 작성하세요.' })
    setTimeout(() => e.cancel(r.id), 350)
    expect((await pending).status).toBe('cancelled')
    e.close()
  },
  1800000
)
