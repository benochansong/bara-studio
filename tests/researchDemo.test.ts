import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test, expect } from 'vitest'
import { newProject, active } from '../src/shared/project'
import { newBook, blank, uid } from '../src/shared/script/model'
import { chapter, paragraph } from '../src/shared/script/chapters'
import { encode, decode } from '../src/main/services/files'
import { createStudy, addSource, type Library, type Point } from '../src/shared/research/model'
import { chunks, index, type Hit } from '../src/shared/research/retrieve'
import { link, compose, points, researchRequest } from '../src/shared/research/evidence'
import { compare } from '../src/shared/research/numbers'
import { plan } from '../src/shared/research/directory'
import { Archive } from '../src/main/research/storage'
import { parseText } from '../src/shared/research/documents'
import { credit, refs, report } from '../src/shared/research/publish'
import { engine, req } from './fixtures/ai'
import { Ollama } from '../src/main/ai/ollama/provider'
import { titleClip } from '../src/shared/titles/plan'
import { example } from './examplePipeline'
import { citation } from '../src/shared/research/model'
const root = 'test-output/Research35',
  dir = join(root, 'Public')
const run = test.skipIf(!process.env.BARA_LOCAL_TEST)
for (const name of ['A', 'B', 'C'])
  run(
    name,
    async () => {
      const p = newProject(
        'BARA STUDIO — ' +
          {
            A: 'Career Research Demo',
            B: 'Quantum Computing Research Demo',
            C: 'Fictional · 가상 통계 검토'
          }[name]
      )
      const archive = new Archive(join(root, 'Library'))
      let s = createStudy(
        p.id,
        {
          A: '40대 이후 준비할 수 있는 기술 분야 5가지',
          B: '양자컴퓨팅 산업의 발전과 미래 가능성',
          C: '가상의 직업별 임금 보고서 · 시험 전용'
        }[name]
      )
      s.queries = plan(s)
      s.description =
        name === 'A'
          ? '자격 종목과 시행기관 확인. 업무, 응시 조건, 교육, 취업, 근무 환경, 안전 및 임금은 별도 자료 필요'
          : name === 'B'
            ? '정부 과학 해설과 기업 자체 발표를 구분한다. 실적과 전망은 미확인이다.'
            : '시험용 가상 수치. 실제 직업 통계로 사용하지 마세요.'
      const lib: Library = new Map()
      let book = newBook(p.id)
      if (name === 'C') {
        const folder = join(root, 'Fictional')
        await mkdir(folder, { recursive: true })
        book.draft = blank(p.id, { topic: s.topic })
        const c = chapter('가상 시험')
        const v = paragraph('2026년 평균 연봉은 4,500만 원입니다.', book.draft.settings)
        c.paragraphs.push(v)
        book.draft.chapters.push(c)
        for (const [i, text] of [
          '2025년 평균 연봉 4,500만 원',
          '2026년 평균 연봉 5,000만 원',
          '2026년 중앙값 4,800만 원'
        ].entries()) {
          const file = join(folder, 'Fixture-' + i + '.txt')
          await writeFile(file, '가상 보고서 · 테스트 전용\n' + text)
          const a = await archive.import(file),
            doc = parseText(a, (await archive.read(a)).toString())
          lib.set(a.key, doc)
          const src = addSource(a, { title: '가상 자료 ' + (i + 1), reference: text.slice(0, 4) })
          s.sources.push(src)
          const hit = index(chunks(s, lib))(text, true)[0]
          const flags = compare(v.sentences[0].text, hit.quote)
          expect(flags).toContain(['period', 'amount', 'statistic'][i])
          s.evidence.push({
            ...link(s, book.draft, v.sentences[0], hit, lib, 'Contradicts'),
            notes: flags.join(', ')
          })
          v.sentences[0].sources.push(src.id)
        }
        v.sentences[0].review = 'conflicting'
      } else {
        const hits: Hit[] = []
        for (const label of name === 'A'
          ? ['7780', '1431', '6320', '7761', '6213', '6223']
          : ['NIST', 'IBM']) {
          const info = JSON.parse(await readFile(join(dir, label + '.json'), 'utf8'))
          const a = await archive.import(join(dir, label + '.html')),
            data = parseText(a, (await archive.read(a)).toString(), info.final)
          lib.set(a.key, data)
          const issuer = name === 'A' ? '한국산업인력공단' : label
          const src = addSource(a, {
            ...data.meta,
            title:
              name === 'A'
                ? data.pages[0].text.split('\n').find((x) => /기능사|산업안전기사/.test(x)) || label
                : info.title,
            publisher: issuer,
            url: info.url,
            final: info.final,
            role: label === 'NIST' ? 'Secondary' : 'Primary',
            kind: name === 'A' ? 'Government' : label === 'IBM' ? 'Announcement' : 'Technical',
            description: label === 'IBM' ? '기업 자체 발표' : '',
            extraction: 'partial'
          })
          src.public = true
          s.sources.push(src)
          const t = data.pages[0].text
          const start =
            label === 'NIST'
              ? t.indexOf('But instead of regular classical bits')
              : name === 'A'
                ? 0
                : Math.max(
                    0,
                    t.lastIndexOf('\n', t.toLowerCase().indexOf(label === 'IBM' ? 'stage c' : 'qubit')) + 1
                  )
          if (name === 'A') expect(t).toContain('시행기관')
          const quote =
            name === 'A'
              ? t
              : t
                  .slice(start, start + 340)
                  .split('\n')[0]
                  .split('. ')[0] + (label === 'NIST' ? '.' : '')
          expect(start).toBeGreaterThanOrEqual(0)
          hits.push({ source: src.id, key: a.key, page: 0, start, end: start + quote.length, quote })
        }
        let list: Point[] = []
        if (name === 'A')
          list = hits.map((h, i) => ({
            ...h,
            id: uid(),
            value: s.sources[i].title + ' 종목의 시행기관은 한국산업인력공단입니다.',
            at: Date.now(),
            kind: '검토용 구성안',
            warnings: [],
            model: 'editor'
          }))
        else {
          const { e, j } = await engine()
          e.registry.remove('fixture')
          e.registry.register(new Ollama(() => 11434))
          await e.registry.refresh(j.data.settings, new AbortController().signal)
          for (const h of hits) {
            const r = req()
            const output = await e.run({
              ...r,
              ...researchRequest(
                [h],
                '이 발췌에 명시된 핵심을 한국어 한 문장으로만 요약. 숫자와 URL 생략. ref는 1. 계획은 계획으로 설명.'
              ),
              model: { provider: 'ollama', model: 'qwen3:4b' },
              policy: 'refresh',
              options: { ...r.options, temperature: 0.1, language: 'ko', timeout: 360 }
            })
            expect(output.status, output.error).toBe('completed')
            list.push(...points(output.text!, [h], '영문 발췌 요약 · 미검증', 'qwen3:4b').slice(0, 1))
          }
          e.close()
        }
        s.answers = list
        if (name === 'B') {
          list = list.map((x, i) => ({
            ...x,
            id: uid(),
            model: 'editor',
            kind: '원문 대조 교정',
            value:
              i === 0
                ? '미국 국립표준기술연구소는 양자 컴퓨터가 정보를 다룰 때 큐비트를 사용한다고 설명합니다.'
                : 'IBM은 자사 발표에서 미국 국방고등연구계획국의 양자 평가 사업 중 독립 시험과 평가 단계로 진입했다고 밝혔습니다.'
          }))
          s.answers = [...list, ...s.answers]
        }
        const output = compose(s, book, list, lib, true, name === 'A' ? 900 : 60)
        s = output.study
        book = output.book
        expect(book.draft.chapters.reduce((a, c) => a + c.target, 0)).toBe(name === 'A' ? 900 : 60)
      }
      p.ai = { v: 1, routes: [], versions: [], writer: book, research: { v: 1, studies: [s] } }
      const file = join(root, name + '.barastudio')
      await writeFile(file, encode(p))
      expect(decode(await readFile(file, 'utf8')).ai?.research?.studies[0].evidence.length).toBe(
        s.evidence.length
      )
      await writeFile(join(root, name + '.md'), report(s, book.draft, lib, 'md'))
      await writeFile(join(root, name + '-sources.txt'), refs(s, book.draft, 'Used', [], true))
      await writeFile(join(root, name + '-library.json'), JSON.stringify(s.sources.map((a) => a.asset)))
      await writeFile(join(root, 'Library', name + '.json'), JSON.stringify(s.sources.map((a) => a.asset)))
    },
    600000
  )
run(
  'render citation',
  async () => {
    await mkdir('test-output/BARA_CITATION_35/Media', { recursive: true })
    await example(
      'BARA_CITATION_35',
      () => {},
      [['Source35', { width: 1280, height: 720 }, 120]],
      false,
      (p) => {
        const v = active(p).tracks.find((t) => t.id === 'V5')!
        v.clips.push(
          titleClip(credit(citation.parse({ length: 4 }), '한국산업인력공단 · Q-Net', 30), v.id, 0, 120)
        )
        return p
      }
    )
  },
  300000
)
