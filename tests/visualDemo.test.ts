import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { test, expect } from 'vitest'
import { newProject, type Project } from '../src/shared/project'
import { encode, decode } from '../src/main/services/files'
import { analyze } from '../src/shared/storyboard/source'
import { generate } from '../src/shared/storyboard/generate'
import { defaults, board, type Settings, type Board } from '../src/shared/storyboard/model'
import { start, current, draft, duo, type Book } from '../src/shared/visualPrompt/model'
import { lighting, pairs, colors, shotTypes, times, weather } from '../src/shared/visualPrompt/presets'
import { create, actor, update, impact } from '../src/shared/visualPrompt/profiles'
import { sources } from '../src/shared/visualPrompt/direction'
import { batch } from '../src/shared/visualPrompt/batch'
import { validate } from '../src/shared/visualPrompt/validate'
import { job } from '../src/shared/visualPrompt/adapter'
import { options, exportFile, read } from '../src/shared/visualPrompt/files'
import { engine, req } from './fixtures/ai'
import { Ollama } from '../src/main/ai/ollama/provider'
const dir = 'test-output/Visual37/'
const readBoard = async (id: string) =>
  decode(await readFile('test-output/Storyboard36/' + id + '.barastudio', 'utf8'))
function hero() {
  const h = create('Character', duo('a 48-year-old Korean man', '48세 한국인 남성'), {
    hair: duo('short black hair with silver at the temples', '관자놀이에 새치가 약간 있는 짧은 검은 머리'),
    features: duo('black-framed glasses', '검은색 테 안경'),
    face: duo('natural facial lines', '자연스러운 얼굴 주름'),
    build: duo('an average build', '평범한 체형')
  })
  h.locks = ['name', 'hair', 'features', 'face', 'build']
  return h
}
const actions = pairs(
  'studying a map|waiting for a shuttle|comparing two samples|carrying a parcel|making a sketch|opening a notebook|looking across the plaza|stepping out of a tram|offering directions|taking a photograph|adjusting a strap|stopping beside a bench|following a light trail|watching a delivery|greeting a neighbor',
  '지도를 살펴보는 모습|셔틀을 기다리는 모습|표본 둘을 비교하는 모습|소포를 운반하는 모습|스케치하는 모습|수첩을 여는 모습|광장을 바라보는 모습|트램에서 내리는 모습|길을 알려 주는 모습|사진을 찍는 모습|가방 끈을 조이는 모습|벤치 옆에서 멈추는 모습|불빛을 따라가는 모습|배송을 지켜보는 모습|이웃에게 인사하는 모습'
)
const city = pairs(
  'solar plaza|hanging garden|sky port|waterfront laboratory|indoor orchard|canal market|glass arcade|tram station|night school|roof promenade',
  '태양광 광장|공중 정원|항공 터미널|수변 연구실|실내 과수원|수로 시장|유리 아케이드|트램역|야간 학교|옥상 산책로'
)
const items = pairs(
  'silver bicycle|transit pass|paper map|glass flask|canvas bag|wooden seat|commuter tram|delivery pod|sketchpad|reusable cup|folding umbrella|camera|tablet|small planter|tool case',
  '은색 자전거|교통 카드|종이 지도|유리 플라스크|천 가방|나무 의자|통근 트램|배송 차량|스케치북|다회용 컵|접이식 우산|카메라|태블릿|작은 화분|공구 상자'
)
function setup(name: string, p: Project) {
  p.name =
    'BARA STUDIO — ' +
    (name === 'A'
      ? 'Balanced Growth Visual Demo'
      : name === 'B'
        ? 'Industrial Visual Demo'
        : '150 Scene Prompt Batch Test')
  let b: Board
  if (name === 'C') {
    const k: Settings = { ...defaults('Custom', 1200, 'ko'), input: 'Direct', mode: 'Sentence' }
    const raw = city
      .map(
        (loc, n) =>
          '# ' +
          loc[1] +
          '\n' +
          actions
            .map(
              (a, j) =>
                '미래 도시의 ' +
                loc[1] +
                '에서 ' +
                items[(j + n) % 15][1] +
                ' 옆으로 ' +
                a[1] +
                '이 보입니다.'
            )
            .join(' ')
      )
      .join('\n')
    b = generate(p, k, analyze(p, k, raw))
    b.title = '가상의 미래 도시에서 변화하는 일상생활'
  } else if (name === 'A') {
    const k = defaults('Growth', 562, 'ko')
    k.mode = 'Sentence'
    b = generate(p, k)
  } else b = structuredClone(p.ai!.storyboard!)
  const book = start(b),
    h = hero(),
    coat = create(
      'Costume',
      duo('office outfit', '사무용 복장'),
      { upper: duo('slate jacket', '회색 재킷'), lower: duo('navy trousers', '남색 바지') },
      h.id
    ),
    home = create(
      'Costume',
      duo('home outfit', '실내복'),
      { upper: duo('navy sweater', '남색 스웨터'), lower: duo('beige cotton trousers', '베이지색 면바지') },
      h.id
    )
  h.outfit = coat.id
  const lead =
    name === 'C'
      ? [
          create('Character', duo('a courier with a red scarf', '빨간 목도리를 맨 배달원')),
          create('Character', duo('a botanist with a silver bob', '은빛 단발머리 식물학자')),
          create('Character', duo('an architect with round glasses', '둥근 안경을 쓴 건축가'))
        ]
      : name === 'A'
        ? [h]
        : [
            create('Character', duo('a trained industrial worker', '산업 현장 작업자'), {
              accessories: duo(
                'site-specific protective equipment and workwear',
                '현장에 맞는 보호구와 작업복'
              )
            })
          ]
  const places = (
    name === 'C'
      ? city
      : name === 'B'
        ? pairs(
            'electrical room|training center|mechanical room|energy plant|pipe workshop',
            '전기실|교육장|기계실|에너지 시설|배관 작업장'
          )
        : pairs(
            'office|evening commute|bus stop|apartment living room|study desk|park|library|walking trail',
            '사무실|퇴근길|버스 정류장|아파트 거실|공부하는 책상|공원|도서관|산책로'
          )
  ).map((x) => create('Location', x))
  const objects = name === 'C' ? items.map((v) => create('Object', v)) : []
  book.profiles = [...lead, ...places, ...objects, ...(name === 'A' ? [coat, home] : [])]
  Object.assign(book.config, {
    style: name === 'A' ? 60 : name === 'B' ? 4 : 49,
    palette: colors[name === 'A' ? 0 : name === 'C' ? 7 : 10],
    styleLock: true
  })
  if (name === 'C') book.config.global.light = lighting[16]
  if (name !== 'B')
    for (const s of b.scenes) {
      s.shots[0].visual = 'AI Image'
      s.shots[0].disclosure = 'AI Generated'
    }
  const list = sources(b).filter(
    (v) =>
      !v.shotIndex && (name !== 'B' || ['Still Image', 'Technical Diagram', 'AI Image'].includes(v.h.visual))
  )
  book.docs = list.map((v, j) => {
    const d = draft(b, v.s.id, v.h.id),
      n =
        name === 'C'
          ? Math.floor(j / 15)
          : name === 'B'
            ? Math.max(0, b.chapters.findIndex((c) => c.id === v.s.chapter) - 1) % 5
            : /집|잠들|제자리|일찍 일어/.test(v.body)
              ? 3
              : /정류장/.test(v.body)
                ? 2
                : /공부|기록|메모/.test(v.body)
                  ? 4
                  : /사무|직장/.test(v.body)
                    ? 0
                    : Math.floor(j / 4) % 8
    const a = actor(lead[j % lead.length].id)
    if (name === 'A') {
      d.intent.time = times[n < 3 ? 4 : 6]
      d.intent.light = lighting[n === 3 || n === 4 ? 19 : 1]
    }
    if (name === 'B') {
      d.intent.technical = duo(
        'conceptual industrial illustration, no wiring diagram or invented specifications',
        '산업 설명용 이미지, 배선도와 미검증 수치 제외'
      )
      d.intent.action = duo(
        'reviewing the equipment from the marked observation zone',
        '표시된 관찰 구역에서 장비를 살피는 모습'
      )
      d.intent.light = lighting[18]
    }
    if (name === 'A') a.outfit = n < 3 ? coat.id : home.id
    d.link.cast = [a]
    d.link.location = places[n].id
    d.link.elapsed = !j || list[j - 1].name !== v.name || (name === 'A' && j % 4 === 0)
    if (name === 'C') {
      d.link.objects = [objects[(j + n) % 15].id]
      d.intent = { time: times[n % 9], weather: weather[n % 9], action: actions[j % 15] }
    }
    d.intent.shot = shotTypes[[1, 3, 4, 5, 6, 8, 10, 11, 12][j % 9]]
    d.manual = Object.keys(d.intent)
    return d
  })
  p.ai = { ...(p.ai ?? { v: 1, versions: [], routes: [] }), storyboard: b }
  return { book, b, list }
}
async function write(name: string, p: Project, b: Board, book: Book) {
  const list = sources(b),
    issues = validate(book, list, p)
  p.ai!.visualPrompts = book
  const data = encode(p)
  expect(decode(data).ai?.visualPrompts).toEqual(book)
  const json = exportFile(book, b, list).text
  expect(read(json, b)).toEqual(book)
  const plan = book.docs.map((d, i) =>
    job(
      book,
      d,
      list.find((v) => v.h.id === d.shot)!,
      issues,
      true,
      i
    )
  )
  console.log(
    name,
    JSON.stringify({
      scenes: b.scenes.length,
      shots: list.length,
      docs: book.docs.length,
      size: Buffer.byteLength(data),
      warnings: [...new Set(issues.map((v) => v.code))],
      plan: plan.length,
      original: b.scenes.filter((s) => s.footage === 'Required').length
    })
  )
  await writeFile(dir + name + '.barastudio', data)
  await writeFile(dir + name + '.json', json)
  await writeFile(dir + name + '-plan.json', JSON.stringify(plan, null, 2))
  await writeFile(dir + name + '.txt', exportFile(book, b, list, { ...options, format: 'TXT' }).text)
}
for (const name of ['A', 'B', 'C'])
  test(
    'visual ' + name,
    async () => {
      await mkdir(dir, { recursive: true })
      const p = name === 'C' ? newProject() : await readBoard(name === 'A' ? 'C' : 'A')
      const { book, b, list } = setup(name, p)
      board.parse(b)
      let n = 0
      let q = await batch(b, book, list, { stop: () => name === 'C' && n === 37, step: (j) => (n = j) })
      if (name === 'C') {
        expect(q.book.pending.length).toBe(113)
        q = await batch(b, q.book, list.slice(37))
        const before = q.book
        q = await batch(b, before, list.slice(0, 10))
        expect(q.book.docs[10]).toEqual(before.docs[10])
        expect(q.book.docs.filter((d) => d.revision === 2)).toHaveLength(10)
        expect(q.book.docs).toHaveLength(150)
      } else if (name === 'A') {
        expect(b.scenes.length).toBeLessThanOrEqual(90)
        expect(b.scenes.length).toBeGreaterThanOrEqual(70)
        for (const d of q.book.docs) {
          expect(current(d)?.en).toContain('48-year-old Korean man')
          expect(current(d)?.ko).toContain('검은색 테 안경')
          expect(current(d)?.en).toContain('Oil Painting')
          expect(current(d)?.ko).toContain('자막')
        }
        const h = book.profiles[0],
          change = update(q.book, { ...h, traits: { ...h.traits, role: duo('office worker', '사무직') } })
        expect(impact(change).get(h.id)?.size).toBe(list.length)
        const result = await batch(b, change, list.slice(0, 4))
        expect(result.count).toBe(4)
        expect(result.book.docs[4]).toBe(change.docs[4])
      }
      expect(q.failed).toBe(0)
      expect(q.book.docs.every((d) => !!current(d))).toBe(true)
      await write(name, p, b, q.book)
    },
    60000
  )
test.runIf(process.env.BARA_LOCAL_TEST)(
  'Ollama visual generation',
  async () => {
    await mkdir(dir, { recursive: true })
    const p = await readBoard('C'),
      { book, b, list } = setup('A', p),
      { e, j } = await engine()
    try {
      e.registry.remove('fixture')
      e.registry.register(new Ollama(() => 11434))
      await e.registry.refresh(j.data.settings, new AbortController().signal)
      const out = await batch(b, book, list.slice(0, 3), {
        model: 'ollama/qwen3:4b',
        infer: async (q) => {
          const r = req(),
            result = await e.run({
              ...r,
              ...q,
              model: { provider: 'ollama', model: 'qwen3:4b' },
              policy: 'refresh',
              options: { ...r.options, temperature: 0.2, language: 'auto', stream: false, timeout: 360 }
            })
          if (result.status !== 'completed') throw Error(result.error ?? result.status)
          return result.text!
        }
      })
      console.log('REAL', out.count, out.requests, out.reason)
      expect(out.count).toBe(3)
      await writeFile(
        dir + 'Ollama.json',
        JSON.stringify(
          out.book.docs.slice(0, 3).map((d) => current(d)),
          null,
          2
        )
      )
    } finally {
      e.close()
    }
  },
  500000
)
