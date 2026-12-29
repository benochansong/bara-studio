import { type Source, type Study, type Citation, type Library, dataset } from './model'
import { duplicate, age } from './retrieve'
import { type Doc } from '../script/model'
import { currentEvidence, rows, evaluate, locator } from './evidence'
import { type Options } from '../script/files'
import { template } from '../titles/templates'
import { action } from '../titles/motion'
import { numbers } from './numbers'
export const modes = ['All', 'Used', 'Chapter', 'Publisher', 'Statistics', 'Papers', 'Selected'] as const
export function safeTitle(s: string) {
  return /@|(?:[a-z]:|file:|https?:|\/|\\)[\\/]|[\\/]|(?:access|token|password|bearer|secret|api[_-]?key)|\d{3}[- ]?\d{3,4}[- ]?\d{4}|\d{6}-?\d{7}|[\r\n]/i.test(
    s
  )
    ? ''
    : s.trim()
}
export function publicUrl(s: string) {
  try {
    const u = new URL(s)
    if (
      u.protocol !== 'https:' ||
      u.password ||
      u.username ||
      u.port ||
      !/\.[a-z]{2,}$/i.test(u.hostname) ||
      /\.(local|internal)$/i.test(u.hostname) ||
      /[%@]|token|session|auth|[A-Za-z0-9_-]{40}/i.test(u.pathname)
    )
      return ''
    if (u.search) {
      for (const [k, v] of u.searchParams)
        if (!['id', 'jmCd', 'gSite', 'curid'].includes(k) || !/^[a-z0-9_-]{1,20}$/i.test(v)) return ''
    }
    u.hash = ''
    return u.href
  } catch {
    return ''
  }
}
export function refs(s: Study, d: Doc, mode: (typeof modes)[number], ids: string[], date: boolean) {
  const groups = new Map<string, Source[]>(),
    seen: Source[] = []
  for (const a of s.sources) {
    if (!a.public || !safeTitle(a.title) || a.kind === 'Note' || a.merged) continue
    const chapter = rows(d)
      .filter(({ v }) => currentEvidence(s, d, v).some((e) => e.source === a.id))
      .map((r) => safeTitle(r.c.title))
    if (
      (mode === 'Selected' && !ids.includes(a.id)) ||
      (mode === 'Statistics' && a.kind !== 'Statistics') ||
      (mode === 'Papers' && a.kind !== 'Paper') ||
      (['Used', 'Chapter'].includes(mode) && !chapter.length)
    )
      continue
    if (seen.some((v) => ['exact', 'syndicated', 'version'].includes(duplicate(v, a)))) continue
    seen.push(a)
    const k =
      mode === 'Chapter'
        ? [...new Set(chapter)].join(' · ')
        : mode === 'Publisher'
          ? safeTitle(a.publisher)
          : ''
    groups.set(k, [...(groups.get(k) ?? []), a])
  }
  const lines: string[] = []
  for (const [name, items] of groups) {
    if (name) lines.push(name)
    items.forEach((v, i) =>
      lines.push(
        i +
          1 +
          '. ' +
          [
            safeTitle(v.publisher),
            safeTitle(v.title),
            safeTitle(v.reference),
            date ? new Date(v.asset.at).toISOString().slice(0, 10) : '',
            publicUrl(v.url)
          ]
            .filter(Boolean)
            .join(' · ')
      )
    )
  }
  return lines.length ? [s.language === 'ko' ? '참고 자료' : 'Sources', ...lines].join('\n') : ''
}
export function credit(c: Citation, value: string, fps: number) {
  const f = template(1, value, fps),
    d = f.design
  f.font = c.font || f.font
  f.size = c.size
  f.color = c.fg || '#ffffff'
  d.box.x =
    c.style === 'Lower left' ? 0.28 : c.style === 'Lower right' ? 0.72 : c.style === 'Custom' ? c.x : 0.5
  d.box.y =
    c.style === 'Custom'
      ? c.y
      : c.style === 'Card' || c.style === 'Credits'
        ? 0.5
        : c.style === 'Chart footer'
          ? 0.74
          : c.style === 'Documentary'
            ? 0.12
            : 0.87
  d.box.w = c.style.startsWith('Lower') ? 0.44 : 0.82
  d.align = c.style === 'Lower left' ? 'left' : c.style === 'Lower right' ? 'right' : 'center'
  d.back.kind = c.style === 'Card' ? 'round' : 'solid'
  d.back.color = c.bg || '#141517'
  d.back.alpha = c.opacity
  delete d.emphasis
  delete d.entrance
  delete d.exit
  if (c.fade) {
    const duration = Math.max(1, Math.round(Math.min(c.length / 2, c.fade) * fps))
    d.entrance = { ...action(1, fps), duration }
    d.exit = { ...action(2, fps), duration }
  }
  return f
}
export function csvRows(lines: string[][]) {
  return lines
    .map((r) =>
      r.map((s) => '"' + (/^\s*[=\-+@]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"').join(',')
    )
    .join('\r\n')
}
export function report(s: Study, d: Doc, lib: Library, format: Options['format']) {
  const states = rows(d)
    .filter((r) => r.v.sources.length || numbers(r.v.text).length)
    .map(({ v }) => [v.text, evaluate(s, d, v)])
  const stats = s.sources.flatMap(
    (a) =>
      lib.get(a.asset.key)?.tables.map((t, i) => {
        const g = dataset(s, a.asset.key, i, t)
        return [
          a.title,
          JSON.stringify(g.meta),
          g.approved ? '✓' : '?',
          ...g.rows.slice(0, g.approved || !a.url ? 100 : 1).map((row) => row.join(' | ')),
          ...(g.rows.length > 100 ? ['…'] : [])
        ]
      }) ?? []
  )
  const ko = s.language === 'ko'
  const labels = (
    ko
      ? '조사 주제|목적|범위|기준일|선택 범위 요약 · 미검증|근거 발췌|통계 · 표당 최대 100행|관련 기관|자료 상태|충돌|검토 필요|추가 질문|제작 메모|화면 제안|문헌|URL'
      : 'Topic|Purpose|Scope|Reference dates|Summaries · excerpts · unverified|Evidence|Statistics · first 100 rows|Publishers|Source status|Conflicts|Needs review|Questions|Production notes|Visuals|References|URLs'
  ).split('|')
  const sections = [
    [s.topic],
    [s.description],
    [s.country, s.language, s.types, s.depth],
    [s.from, s.to],
    s.answers.map((a) =>
      [
        a.model,
        a.kind,
        a.value,
        s.sources.find((b) => b.id === a.source)?.title,
        locator(a),
        a.warnings.join(', ')
      ].join(' · ')
    ),
    s.evidence.map((e) =>
      [
        e.original,
        e.relation,
        e.quote,
        locator(e),
        s.sources.find((a) => a.id === e.source)?.title,
        e.notes
      ].join(' · ')
    ),
    stats.map((v) => v.join('\n')),
    s.sources.map((a) => a.publisher),
    s.sources.map((a) =>
      [a.title, a.kind, a.role, a.reference, a.published, age(a), a.rights, a.description]
        .filter(Boolean)
        .join(' · ')
    ),
    states.filter((x) => x[1] === 'conflict').map((x) => x[0]),
    states.filter((x) => x[1] !== 'supported').map((x) => x.join(' · ')),
    [s.queries],
    s.notes.map((n) => n.body + ' · ' + locator(n)),
    rows(d).map((r) => r.p.direction.visual),
    s.sources.map((a) => [a.title, a.author, a.publisher, a.published].filter(Boolean).join(' · ')),
    s.sources.map((a) => a.url)
  ].map((x) => [...new Set(x.filter(Boolean))])
  if (format === 'json')
    return JSON.stringify(
      { sections: Object.fromEntries(labels.map((v, i) => [v, sections[i]])), study: s },
      null,
      2
    )
  if (format === 'csv') return csvRows(sections.flatMap((v, i) => v.map((t) => [labels[i], t])))
  return sections
    .map((v, i) => (format === 'md' ? '## ' : '') + (i + 1) + '. ' + labels[i] + '\n' + (v.join('\n') || '—'))
    .join('\n\n')
}
