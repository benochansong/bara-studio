import { expect, test } from 'vitest'
import { uid, newBook } from '../../src/shared/script/model'
import { sentence } from '../../src/shared/script/chapters'
import { compare, numbers, safety } from '../../src/shared/research/numbers'
import { createStudy, addSource, asset, library, parsed, citation } from '../../src/shared/research/model'
import { credit, refs, report, publicUrl } from '../../src/shared/research/publish'
import { chunks, index, semantic, duplicate, valid, age } from '../../src/shared/research/retrieve'
import { csv, parseText, graphic } from '../../src/shared/research/documents'
import {
  compose,
  points,
  splitClaims,
  updateDoc,
  link,
  evaluate,
  researchRequest
} from '../../src/shared/research/evidence'
import { html } from '../../src/shared/research/html'
import { plan, directory, urlKey } from '../../src/shared/research/directory'
import { search } from '../../src/shared/research/ipc'
import { searchWeb, registry } from '../../src/main/research/providers'
import { webUrl, publicIP } from '../../src/main/research/network'
import { detect } from '../../src/main/research/storage'
import { decode, encode } from '../../src/main/services/files'
import { newProject } from '../../src/shared/project'
import { narrate } from '../../src/shared/script/files'
const p = newProject(),
  s = createStudy(p.id, '기술 분야'),
  data = '가상 통계\n2026년 평균 연봉 5,000만 원\n미확인'
const file = asset.parse({ key: uid(), hash: 'a'.repeat(64), format: 'txt', name: '연봉', at: Date.now() })
const doc = parseText(file, data),
  a = addSource(file, { title: '가상 통계', reference: '2026' })
s.sources.push(a)
const lib = new Map([[a.asset.key, doc]])
const hits = chunks(s, lib),
  h = hits[1]
test('01–05 project, Korean and English suggestions', () => {
  expect(library.parse({ v: 1, studies: [s] }).studies[0].topic).toBe(s.topic)
  expect(plan(s)).toMatch(/임금/)
  expect(plan(s)).toMatch(/HVAC/)
  expect(directory.length).toBeGreaterThan(30)
})
const q = search.parse({
  term: '기술',
  provider: 'Custom',
  language: 'ko',
  depth: 'Standard',
  limit: 5,
  endpoint: 'https://www.data.go.kr/',
  from: '',
  to: '',
  exclude: '',
  domains: '',
  omit: '',
  country: ''
})
test('06–07,51,53 provider normalization, local gate and abort', async () => {
  expect(Object.keys(registry).length).toBe(6)
  let calls = 0
  const mock = async (url: string, signal: AbortSignal) => {
    signal.throwIfAborted()
    calls++
    return {
      url,
      type: 'application/json',
      data: Buffer.from(JSON.stringify({ results: [{ title: '<b>기술</b>', url }] }))
    }
  }
  await expect(searchWeb({ ...q, depth: 'Local' }, new AbortController().signal, mock)).rejects.toThrow(
    'privacy'
  )
  expect(calls).toBe(0)
  expect((await searchWeb(q, new AbortController().signal, mock))[0].title).toBe('기술')
  await expect(searchWeb(q, AbortSignal.abort(), mock)).rejects.toThrow()
})
test('08–10,18,28,29 web source, URL and shared original', () => {
  const v = html(
    '<html><title>제목</title><main><script>danger()</script>내용<table><caption>가상</caption><tr><td>단위 원</td></tr></table></main></html>'
  )
  expect(v.pages[0].text).not.toContain('danger')
  expect(v.meta.title).toBe('제목')
  expect(v.tables[0].meta.title).toBe('가상')
  expect(urlKey(q.endpoint + '?utm_source=test')).toBe(urlKey(q.endpoint))
  expect(duplicate(a, a)).toBe('exact')
  expect(
    duplicate(
      { ...a, origin: q.endpoint },
      { ...a, asset: { ...file, hash: 'b'.repeat(64) }, origin: q.endpoint }
    )
  ).toBe('syndicated')
})
test('11–15,30–32,50,55 physical pages with labels, scan and invalid binary', () => {
  const parsedDoc = parsed.parse({
    ...doc,
    pages: [
      { text: '', scan: true },
      { text: '가상 연구', label: 'iv' }
    ]
  })
  const rows = chunks(s, new Map([[file.key, parsedDoc]]))
  expect(rows[0].page).toBe(1)
  expect(parsedDoc.pages[0].scan).toBeTruthy()
  expect(index(rows)('가상 연구', true)).toHaveLength(1)
  expect(() => detect(Buffer.from('wrong'), 'pdf')).toThrow()
  expect(valid(h, s, lib)).toBe(true)
  expect(valid({ ...h, start: 14 }, s, lib)).toBe(false)
})
test('16–18,22,46 CSV / JSON and approval boundary', () => {
  const grid = parseText({ ...file, format: 'csv' }, '제품,가격\r\n사과,"5,000"\r\n배,').tables[0]
  expect(grid.rows[2][1]).toBe('')
  expect(() => csv('name,value\nx,"oops')).toThrow()
  expect(parseText({ ...file, format: 'json' }, '[{"가격":null}]').tables[0].rows[1][0]).toBe('')
  const table = {
    ...grid,
    approved: false,
    meta: { ...grid.meta, unit: '원', population: '가상', period: '2025' }
  }
  expect(() => graphic(table, 'Bar', a)).toThrow()
  expect(graphic({ ...table, approved: true }, 'Line', a).values[1][1]).toBeNull()
})
test.each([
  ['1,000', 1000],
  ['3.5', 3.5],
  ['−10,000', -10000],
  ['5천만 원', 5e7],
  ['1억 2천만 원', 1.2e8],
  ['1억 2,500만 원', 125000000],
  ['3조 원', 3e12],
  ['USD 4 million', 4e6],
  ['5 billion', 5e9],
  ['1 trillion', 1e12],
  ['0원', 0]
] as const)('19 normalize %s', (t, n) => expect(numbers(t)[0].value).toBe(n))
test('20–21 percent and percentage points', () => {
  expect(numbers('12.5%')[0].ratio).toBe(0.125)
  expect(compare('10%', '10%p')).toContain('unit')
})
test.each([
  ['평균 연봉 4,500만 원', '중앙값 4,800만 원', 'statistic'],
  ['2026년 12%', '2025년 12%', 'period'],
  ['세전 월급', '세후 연봉', 'basis'],
  ['평균 연봉 5,000만 원', '평균 연봉 4,200만 원', 'amount'],
  ['실적', '전망', 'forecast']
])('23–24,40–42 %s vs %s', (x, y, issue) => expect(compare(x, y)).toContain(issue))
test('25–27 changed bytes invalidate source, preserve versions', () => {
  const next = addSource({ ...file, key: uid(), hash: 'b'.repeat(64) }, { title: '수정' }, a)
  expect(next.previous[0]).toEqual(file)
  expect(age({ ...a, reference: '2001' })).toBe('outdated')
  expect(valid(h, { ...s, sources: [next] }, lib)).toBe(false)
})
test('33–37 semantic fixture, same model, no invented citations', () => {
  expect(
    semantic(
      [
        [0, 1],
        [1, 0],
        [-1, 0]
      ],
      [1, 0],
      hits,
      'a',
      'a'
    )[0]
  ).toBe(h)
  expect(() => semantic([], [], [], 'a', 'b')).toThrow()
  expect(() => researchRequest([], '')).toThrow()
  expect(safety('2026년 평균 연봉 7천만 원', h.quote)).toContain('unsupported')
  expect(() => points('{"lines":[{"ref":2,"sentence":"test"}]}', [h], 'x', 'm')).toThrow()
  expect(() => points('{"lines":[{"ref":1,"sentence":"https://www.bls.gov/"}]}', [h], 'x', 'm')).toThrow()
})
test('38–39,43–45,47–49,54,56 end-to-end sourced script', () => {
  expect(splitClaims(sentence('평균 연봉 5천만 원이며 취업률은 80%입니다.'))).toHaveLength(2)
  expect(compare('평균 연봉 5,000만 원', '평균 연봉 50,000,000원')).toEqual([])
  const draft = points(
    JSON.stringify({ lines: [{ ref: 1, sentence: h.quote + '입니다.' }] }),
    [h],
    'test',
    'fixture'
  )
  const { book, study } = compose(s, newBook(p.id), draft, lib, true)
  const d = book.draft,
    v = d.chapters[0].paragraphs[0].sentences[0]
  expect(evaluate(study, d, v)).toBe('linked')
  expect(narrate(d)).not.toContain(a.id)
  expect(() => link(s, d, v, { ...h, quote: 'fake' }, lib)).toThrow()
  const edit = updateDoc(study, d, v.id, '2026년 평균 연봉 4,500만 원입니다.')
  expect(evaluate(study, edit, edit.chapters[0].paragraphs[0].sentences[0])).toBe('stale')
  expect(refs(study, d, 'Used', [], true)).toBe('')
  study.sources = [{ ...a, public: true }]
  expect(refs(study, d, 'Used', [], true)).toContain('가상 통계')
  expect(publicUrl('https://www.q-net.or.kr/?access_token=abc')).toBe('')
  expect(report(study, d, lib, 'md')).toContain(h.quote)
  expect(credit(citation.parse({}), '자료', 30).design.box.x).toBeLessThan(0.5)
  const restored = decode(
    encode({
      ...p,
      ai: { v: 1, versions: [], routes: [], writer: book, research: { v: 1, studies: [study] } }
    })
  )
  expect(restored.ai?.research?.studies[0].evidence[0].quote).toBe(h.quote)
})
test.each([
  '127.0.0.1',
  '10.1.1.1',
  '100.65.3.1',
  '172.16.1.5',
  '169.254.169.254',
  '192.168.0.1',
  '::1',
  '203.0.113.1'
])('51 block %s', (ip) => expect(publicIP(ip)).toBe(false))
test.each([
  'ftp://host',
  'file:///folder',
  'http://www.bls.gov',
  'https://a.local',
  'https://127.0.0.1/',
  'https://[::1]/',
  'https://u:p@www.bls.gov'
])('validate %s', (url) => expect(() => webUrl(url)).toThrow())
test('60 synthetic scale: 500 web, 100 PDF records, 10000 rows, claims and links', () => {
  const initial = process.memoryUsage().heapUsed,
    t = performance.now()
  const sources = Array.from({ length: 600 }, (_, i) =>
    addSource({ ...file, key: uid(), format: i < 500 ? 'html' : 'pdf' }, { title: '문서' + i })
  )
  const docs = new Map(
    sources.map((x) => [
      x.asset.key,
      {
        ...doc,
        pages: [
          {
            ...doc.pages[0],
            text: Array.from({ length: 20 }, (_, i) => '가상 실험 ' + i + ' ' + x.title).join('\n')
          }
        ]
      }
    ])
  )
  const g = parseText(
    { ...file, format: 'csv' },
    '항목,단위\n' + Array.from({ length: 10000 }, (_, i) => '가상,' + i).join('\n')
  )
  expect(g.tables[0].rows.length).toBe(10001)
  const rows = chunks({ ...s, sources }, docs)
  const find = index(rows)
  const t1 = performance.now()
  expect(find('가상 실험 13 문서470', true)).toHaveLength(1)
  const t2 = performance.now()
  const links = Array.from({ length: 1000 }, (_, i) => {
    const v = sentence('평균 연봉 ' + i + '만 원')
    return splitClaims(v).flatMap(() => [
      valid(rows[i], { ...s, sources }, docs),
      valid(rows[i + 1], { ...s, sources }, docs)
    ])
  })
  expect(links.flat().filter(Boolean)).toHaveLength(2000)
  console.log(
    JSON.stringify({
      chunks: rows.length,
      setup: t1 - t,
      find: t2 - t1,
      ms: performance.now() - t,
      heapDelta: process.memoryUsage().heapUsed - initial
    })
  )
}, 30000)
