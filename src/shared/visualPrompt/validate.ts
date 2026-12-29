import { type Project } from '../project'
import { type Book, type Doc, type Field, current } from './model'
import { type Source, sourceKey } from './direction'
import { adapt } from './adapter'
import { compile } from './compiler'
import { references, describe } from './profiles'
import { styles } from './styles'
export type Issue = {
  shot: string
  field: Field | 'en' | 'ko' | 'negative'
  code: string
  level: 'Blocked' | 'Conflict' | 'Review' | 'Suggestion' | 'Warning'
  detail: string
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s\p{P}]/gu, '')
export function check(book: Book, d: Doc, v: Source, p: Project, offline: string[] = [], prev?: Doc) {
  const a = current(d),
    list: Issue[] = [],
    k = book.config,
    i = d.intent,
    refs = references(book, d)
  const log = (code: string, field: Issue['field'] = 'en', level: Issue['level'] = 'Review', detail = '') => {
    if (!d.link.exception || (level !== 'Suggestion' && level !== 'Warning'))
      list.push({ shot: d.shot, field, code, level, detail })
  }
  if (!a) {
    log('missing')
    return list
  }
  if (a.source !== sourceKey(book, d, v)) log('changed', 'en', 'Blocked')
  if (d.manual.includes('sync')) log('sync', 'ko')
  for (const key of [
    'subject',
    'action',
    'environment',
    'shot',
    'composition',
    'style',
    'light',
    'ratio',
    'margin'
  ] as const)
    if (!i[key]?.every((x) => x.trim())) log('details', key)
  if (!a.en.trim() || !a.ko.trim()) log('details', 'en', 'Blocked')
  if (!/[가-힣]/.test(a.ko) || !/[a-z]/i.test(a.en)) log('language', 'ko')
  if (
    refs.assets.some(
      (id) =>
        offline.includes(id) ||
        !p.mediaAssets.some((m) => m.id === id && m.type === 'image' && m.preview !== 'unsupported')
    )
  )
    log('reference', 'character', 'Blocked')
  if (refs.profiles.length !== refs.ids.length) log('link', 'character', 'Blocked')
  const positions = new Set<string>(),
    cast = new Set<string>(),
    texts = [a.en, a.ko].map(norm)
  for (const actor of d.link.cast) {
    const profile = refs.profiles.find((v) => v.id === actor.id),
      outfit = refs.profiles.find((v) => v.id === (actor.outfit || profile?.outfit))
    if (cast.has(actor.id) || profile?.kind !== 'Character') log('cast', 'character', 'Conflict')
    cast.add(actor.id)
    if (positions.has(actor.position[0]) || !actor.position[0]) log('position', 'position', 'Conflict')
    positions.add(actor.position[0])
    if (profile) {
      for (const [key, pair] of Object.entries(profile.traits)) {
        if (!profile.locks.includes(key) && !describe(profile, k.mode)[0].includes(pair[0])) continue
        if (pair.some((s, j) => s && !texts[j].includes(norm(s))))
          log('appearance', 'character', 'Conflict', key)
      }
      if (k.mode === 'Strict' && profile.outfit && outfit?.id !== profile.outfit && !d.link.elapsed)
        log('costume', 'character', 'Conflict')
      if (
        outfit &&
        (outfit.owner !== actor.id ||
          outfit.kind !== 'Costume' ||
          describe(outfit).some((s, j) => !texts[j].includes(norm(s))))
      )
        log('costume', 'character', 'Conflict')
      const last = prev?.link.cast.find((x) => x.id === actor.id)
      if (last && actor.outfit !== last.outfit && d.link.location === prev?.link.location && !d.link.elapsed)
        log('costume', 'character', 'Warning')
    }
  }
  const actual = a.en.match(/(\d+)\s+featured (?:person|people)/i),
    ko = a.ko.match(/주요 인물\s*(\d+)명/)
  if ((actual && +actual[1] !== cast.size) || (ko && +ko[1] !== cast.size) || (cast.size && (!actual || !ko)))
    log('cast', 'character', 'Conflict')
  for (const x of refs.profiles.filter((x) => x.kind === 'Location' || x.kind === 'Object'))
    if (describe(x).some((s, j) => !texts[j].includes(norm(s))))
      log('place', x.kind === 'Location' ? 'environment' : 'objects', 'Conflict')
  if (prev && d.link.location && prev.link.location === d.link.location && !d.link.elapsed) {
    for (const key of ['weather', 'season', 'time'] as const)
      if (prev.intent[key]?.[0] !== i[key]?.[0]) log('continuity', key, 'Warning')
  }
  if (/night|midnight/i.test(i.time?.[0] ?? '') && /daylight|morning|sunset/i.test(i.light?.[0] ?? ''))
    log('light', 'light', 'Conflict')
  if (/rain|storm/i.test(i.weather?.[0] ?? '') && /sunny|clear sky/i.test(a.en))
    log('weather', 'weather', 'Conflict')
  if (
    (i.shot?.[0] === 'Full' && !/head to toe/i.test(a.en)) ||
    (/close up/i.test(i.shot?.[0] ?? '') && /whole body/i.test(a.en))
  )
    log('framing', 'shot', 'Conflict')
  if (/wide/i.test(i.shot?.[0] ?? '') && parseInt(i.lens?.[0] ?? '') >= 100) log('lens', 'lens', 'Warning')
  if (/lower/i.test(i.position?.[0] ?? '') && /subtitle/i.test(i.margin?.[0] ?? ''))
    log('margin', 'margin', 'Warning')
  const [x, y] = (i.ratio?.[0] ?? '').split(':').map(Number)
  if (!x || !y || Math.abs(x / y - k.params.width / k.params.height) > 0.01) log('ratio', 'ratio', 'Warning')
  if (
    (k.styleLock && i.style?.[0] !== (k.global.style ?? styles[k.style].description)[0]) ||
    (styles[k.style].oil && /photorealistic|photography/i.test(a.en))
  )
    log('style', 'style', 'Conflict')
  for (const key of [
    'character',
    'objects',
    'style',
    'palette',
    'environment',
    'time',
    'shot',
    'ratio',
    'margin'
  ] as const) {
    const pair = i[key]
    if (!pair || !pair.every(Boolean)) continue
    const present = pair.map((v, j) => texts[j].includes(norm(v)))
    if (present[0] !== present[1]) log('language', key, 'Warning')
    if ((key === 'style' || key === 'palette' || d.locks.includes(key)) && !present[0])
      log('missingField', key, 'Conflict')
  }
  const forbidden = a.negative
    .split(/[,;\n]/)
    .map((v) => v.toLowerCase().trim())
    .filter((v) => v.length >= 2 && a.en.toLowerCase().includes(v))
  if (forbidden.length) log('negative', 'negative', 'Conflict', forbidden.join(', '))
  const compiled = compile(book, d, i)
  if (Math.max(a.en.length, a.ko.length) > compiled.cap)
    log('long', 'en', 'Warning', compiled.required.join(', '))
  if (v.technical && (!v.plan.evidence.length || v.plan.requiresSource))
    log('technical', 'technical', 'Warning')
  if (v.s.footage === 'Required') log('original', 'subject', 'Blocked')
  if (!v.eligible) log('alternative', 'subject', 'Warning')
  for (const code of adapt(book, d).notes)
    log(code, 'en', code === 'unsupported' || code === 'limit' ? 'Blocked' : 'Warning')
  return list
}
export function validate(book: Book, rows: Source[], p: Project, offline: string[] = []) {
  const docs = new Map(book.docs.map((v) => [v.shot, v])),
    seen = new Set<string>(),
    issues: Issue[] = []
  let last: Doc | undefined
  for (const v of rows) {
    const d = docs.get(v.h.id)
    if (!d || !current(d)) continue
    issues.push(...check(book, d, v, p, offline, last))
    const keys = [
      current(d)!.en,
      [d.intent.action, d.intent.shot, d.intent.environment, d.intent.position, d.intent.objects]
        .map((x) => x?.[0])
        .join(' ')
    ].map(norm)
    if (!d.link.exception && keys.some((v) => seen.has(v)))
      issues.push({ shot: d.shot, code: 'repeat', level: 'Suggestion', field: 'action', detail: '' })
    keys.forEach((k) => seen.add(k))
    last = d
  }
  return issues
}
