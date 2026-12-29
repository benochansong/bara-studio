import { test, expect } from 'vitest'
import { mkdir, writeFile, readFile, appendFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { engine, req } from './fixtures/ai'
import { Ollama } from '../src/main/ai/ollama/provider'
import { blank, document, type Doc } from '../src/shared/script/model'
import { preset, sampleProfiles } from '../src/shared/script/templates'
import { alternatives, plan, fill, type Ask } from '../src/shared/script/generate'
import { duration } from '../src/shared/script/timing'
import { body, complete } from '../src/shared/script/chapters'

export const demos = {
  C: {
    ...sampleProfiles[1],
    topic: '열심히 살아도 제자리라고 느껴질 때 먼저 돌아봐야 할 것들',
    target: 562,
    count: 4,
    items: '내가 쓰는 시간,남과의 비교,작은 변화의 기록,지속 가능한 휴식',
    instructions: '따뜻한 일상어. 오늘 시도할 수 있는 구체적 방법. 가상의 상황은 가정으로 표현.'
  },
  A: {
    ...preset(2),
    topic: '40대 이후 새롭게 준비할 수 있는 기술 분야 5가지',
    age: '40~50대',
    level: '초보자',
    tone: '친근한 전문 해설',
    items: '전기설비,산업안전,공조냉동,에너지관리,배관 및 용접',
    ranking: '무순위 분야별 비교',
    instructions:
      '각 분야의 주요 업무와 준비를 비교. 숫자, 순위, 연봉 수치와 취업률을 포함하지 말 것. 연봉과 응시 조건은 별도 확인 대상으로 둔다.'
  },
  B: {
    ...preset(3),
    topic: '미래 산업을 변화시키는 다섯 가지 기술',
    items: '인공지능,로봇 자동화,반도체,양자컴퓨팅,미래 항공 모빌리티',
    tone: '전문적인 다큐멘터리 해설체',
    audience: '일반 시청자'
  }
}
test.skipIf(!process.env.BARA_LOCAL_TEST)(
  'Writer · Korean local production',
  async () => {
    const { e, j } = await engine()
    e.registry.remove('fixture')
    e.registry.register(new Ollama(() => 11434))
    await e.registry.refresh(j.data.settings, new AbortController().signal)
    const root = resolve('test-output/Script34-production')
    await mkdir(root, { recursive: true })
    for (const [name, s] of Object.entries(demos)) {
      const file = resolve(root, name + '.json')
      let d: Doc = await readFile(file, 'utf8').then(
        (x) => document.parse(JSON.parse(x)),
        (err) => {
          if (err.code !== 'ENOENT') throw err
          return blank(name, s)
        }
      )
      const save = async (v: Doc) => writeFile(file, JSON.stringify(document.parse(v), null, 2))
      let serial = 0
      const ask: Ask = async (q) => {
        const r = req()
        const result = await e.run({
          ...r,
          ...q,
          projectId: name,
          model: { provider: 'ollama', model: process.env.BARA_LOCAL_TEST! },
          policy: 'refresh',
          options: {
            ...r.options,
            language: 'ko',
            seed: 101 + serial++,
            temperature: 0.71,
            timeout: 600,
            maxOutputTokens: 2000
          }
        })
        await appendFile(
          resolve(root, 'jobs.jsonl'),
          JSON.stringify({
            name,
            id: r.id,
            format: q.format,
            status: result.status,
            error: result.error,
            model: result.model,
            usage: result.usage
          }) + '\n'
        )
        if (result.status !== 'completed' || !result.text)
          throw Error(name + ' ' + q.format + ' ' + result.error)
        return result.text
      }
      if (!d.titles.length) {
        d = { ...d, titles: await alternatives(s, 'titles', 5, ask) }
        await save(d)
      }
      if (!d.hooks.length) {
        d = { ...d, hooks: await alternatives(s, 'hooks', 3, ask) }
        await save(d)
      }
      if (!d.chapters.length) {
        d = await plan(d, ask)
        await save(d)
      }
      let retries = 0,
        stop = name === 'B' && !d.chapters[1].paragraphs.length
      while (!complete(d)) {
        let pending = Promise.resolve()
        try {
          d = await fill(
            d,
            async (q) => {
              await pending
              if (stop && d.chapters[1].paragraphs.length) {
                stop = false
                throw Error('pause')
              }
              return ask(q)
            },
            (v) => {
              d = v
              pending = save(d)
            }
          )
          await pending
        } catch (err) {
          await pending
          if ((err as Error).message !== 'pause' && retries++ >= 2) throw err
          d = document.parse(JSON.parse(await readFile(file, 'utf8')))
          console.log(name, 'resume', retries)
        }
      }
      if (name === 'A') {
        const c = d.chapters[2]
        const edit = await fill(
          { ...d, chapters: d.chapters.map((x) => (x === c ? { ...x, paragraphs: [] } : x)) },
          ask,
          () => {},
          c.id
        )
        expect(body(edit.chapters[2])).not.toBe(body(c))
        await writeFile(resolve(root, 'A-rewrite.json'), JSON.stringify(document.parse(edit), null, 2))
      }
      expect(d.chapters.reduce((a, c) => a + c.target, 0)).toBe(s.target)
      console.log(name, d.titles, duration(d).seconds)
    }
  },
  2400000
)
