import { active, sequenceSettings, type Project } from '../project'
import { linesFor } from '../sync/timing'
import { preset, stable } from '../sync/model'
import { current } from '../tts/model'
import { changed, timing } from '../tts/script'
import { shown } from '../speech/model'
import { seconds } from '../subtitles/timing'
import { blank, type Doc } from '../script/model'
import { paragraph, chapter, sentence } from '../script/chapters'
import { duration } from '../script/timing'
import { keywords, claims, scenePlan } from '../script/review'
import { currentEvidence, evaluate, rows } from '../research/evidence'
import { distinct, type Board, type Settings, type Line } from './model'
export function revision(p: Project, k: Settings) {
  const s = active(p)
  return stable(
    k.input,
    k.selection,
    sequenceSettings(p),
    k.input === 'Writer' ? p.ai?.writer?.draft : undefined,
    p.scriptScenes,
    s.narration,
    s.transcript,
    s.captions,
    s.markers.filter((m) => !m.id.startsWith('sb-')),
    s.tracks.filter((t) => t.role === 'narration'),
    p.ai?.research
  )
}
export function direct(p: Project, text: string, k: Settings) {
  const d = blank(p.id, { language: k.lang })
  d.id = stable(p.id, 'direct')
  let c = chapter(k.lang === 'ko' ? '직접 입력' : 'Script')
  for (const raw of text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (/^#{1,6}\s/.test(raw)) {
      c = chapter(raw.replace(/^#+\s+/, ''))
      continue
    }
    if (!c.paragraphs.length) {
      c.id = stable(d.id, d.chapters.length)
      d.chapters.push(c)
    }
    const row = paragraph(raw, d.settings)
    row.id = stable(c.id, c.paragraphs.length)
    row.sentences.forEach((v, i) => (v.id = stable(row.id, i)))
    c.paragraphs.push(row)
  }
  return d
}
export function input(p: Project, k: Settings, raw = ''): Doc {
  const s = active(p),
    w = p.ai?.writer
  if (k.input === 'Writer') {
    if (!w) throw Error('empty')
    return w.draft
  }
  if (k.input === 'Direct') return direct(p, raw, k)
  const d = blank(p.id, { language: k.lang }),
    c = chapter(k.input)
  d.id = stable(p.id, k.input)
  c.id = stable(d.id, 'c')
  const items =
    k.input === 'Timeline'
      ? p.scriptScenes.map((v) => ({ id: v.id, text: v.script }))
      : k.input === 'TTS'
        ? s.narration?.segments
        : k.input === 'Whisper'
          ? s.transcript?.segments.map((v) => ({ id: v.id, text: shown(v) }))
          : k.input === 'Captions'
            ? s.captions?.tracks
                .find((v, i) => (k.selection ? v.id === k.selection : !i))
                ?.cues.filter((a) => !a.disabled)
            : s.markers
                .filter((m) => !m.id.startsWith('sb-'))
                .sort((a, b) => a.frame - b.frame)
                .map((m) => ({ id: m.id, text: m.name }))
  for (const v of items ?? []) {
    if (!v.text.trim()) continue
    const row = paragraph(v.text, d.settings)
    row.id = stable(d.id, v.id)
    row.sentences = [{ ...sentence(v.text), id: v.id }]
    c.paragraphs.push(row)
  }
  d.chapters.push(c)
  return d
}
export function restoreText(b: Board) {
  let c = '',
    p = ''
  return b.lines
    .map((l) => {
      const pre =
        l.chapter !== c
          ? '\n# ' + b.chapters.find((x) => x.id === l.chapter)!.title + '\n'
          : p === l.paragraph
            ? ' '
            : '\n'
      c = l.chapter
      p = l.paragraph
      return pre + l.text
    })
    .join('')
    .trim()
}
export function analyze(p: Project, k: Settings, raw = '', doc = input(p, k, raw)) {
  const s = active(p),
    clock = sequenceSettings(p),
    r = clock.frameRate,
    t = s.narration,
    warnings = new Set<string>(),
    w = rows(doc),
    match = (id: string) => !k.selection || k.input !== 'Writer' || id === k.selection,
    cues =
      s.captions?.tracks
        .find((v, i) => (k.input === 'Captions' && k.selection ? v.id === k.selection : !i))
        ?.cues.filter((a) => !a.disabled) ?? [],
    sync = linesFor(p, preset(), (reason) => {
      if (['mismatch', 'stale', 'relink'].includes(reason)) warnings.add('mismatch')
    }),
    ticks = duration(doc, t),
    art = new Map(scenePlan(doc, ticks).map((v) => [v.paragraphId, v])),
    takes = t && !t.pendingSplit && t.segments.every((v) => current(v) && !changed(t, v)) ? timing(t) : [],
    chapters: Board['chapters'] = [],
    lines: Line[] = [],
    studies = p.ai?.research?.studies ?? []
  if (!w.length || w.length > 20000) throw Error('empty')
  const stamps = new Map(sync.lines.map((v) => [v.id, v])),
    bare = new Map(s.markers.map((v) => [v.id, v]))
  let cursor = 0,
    offset = 0,
    selected = false
  for (const [i, { v, c, p: a }] of w.entries()) {
    const m = ticks.rows.get(v.id)!,
      seg = t?.segments[i],
      take = seg && current(seg),
      q = takes[i],
      visual = art.get(a.id)!,
      cue = cues[i],
      aligned = stamps.get(v.id) ?? (seg && stamps.get(seg.id)) ?? sync.lines[i],
      same = (x?: string) => !!x && x.replace(/\s/g, '') === v.text.replace(/\s/g, ''),
      usable =
        aligned &&
        (same(aligned.text) || same(aligned.display) || m.spoken === aligned.spoken) &&
        !['estimated', 'clip'].includes(aligned.source),
      placed = usable && ['approved', 'tts'].includes(aligned.source),
      measured = q && same(seg?.text) && (!t?.placed || placed),
      mark = k.input === 'Markers' && bare.get(v.id),
      fixed = k.input === 'Timeline' ? p.scriptScenes[i]?.durationFrames : 0
    if (
      s.transcript &&
      (!aligned || (!same(aligned.text) && !same(aligned.display) && aligned.spoken !== m.spoken))
    )
      warnings.add('mismatch')
    if (t && (!same(seg?.text) || !take || !measured)) warnings.add('mismatch')
    let start = cursor,
      end = cursor + Math.max(0.04, m.seconds),
      source: Line['source'] = 'estimated',
      clip = '',
      asset = '',
      words: Line['words'] = []
    if (mark) {
      start = seconds(mark.frame, r)
      end = seconds(
        bare.get(w[i + 1]?.v.id)?.frame ??
          mark.frame + (mark.durationFrames || Math.round((k.avg * r.num) / r.den)),
        r
      )
      source = 'manual'
    } else if (placed || (usable && !measured)) {
      start = aligned.start / sync.hz
      end = aligned.end / sync.hz
      source = aligned.source
      clip = aligned.clip ?? ''
      words = aligned.words.map((x) => [x.text, x.start / sync.hz, x.end / sync.hz])
      asset = s.tracks.flatMap((a) => a.clips).find((a) => a.id === clip)?.assetId ?? ''
    } else if (measured) {
      start = q.start / 48000
      end = q.end / 48000
      source = 'tts'
      asset = take!.asset
    } else if (cue && same(cue.text)) {
      start = seconds(cue.startFrame, r)
      end = seconds(cue.endFrame, r)
      source = 'caption'
    } else if (fixed) {
      end = start + seconds(fixed, r)
      source = 'manual'
    }
    if (end <= start) throw Error('timing')
    cursor = end
    if (!match(v.id) && !match(c.id) && !match(a.id)) continue
    if (!selected && i > 0) offset = start
    selected = true
    if (chapters.at(-1)?.id !== c.id) chapters.push({ id: c.id, title: c.title, locked: false })
    const evidence = studies.flatMap((st) => currentEvidence(st, doc, v)),
      verified =
        studies.some((st) => evaluate(st, doc, v) === 'supported') &&
        !studies.some((st) => ['conflict', 'outdated'].includes(evaluate(st, doc, v))),
      data = verified
        ? studies.flatMap((st) =>
            st.datasets
              .filter(
                (d) =>
                  d.approved &&
                  d.meta.unit &&
                  d.meta.period &&
                  evidence.some(
                    (e) =>
                      e.checked &&
                      e.reviewed &&
                      e.relation === 'Supports' &&
                      e.table === d.table &&
                      e.key === d.key
                  )
              )
              .map((d) => d.key + ':' + d.table)
          )
        : []
    lines.push({
      id: v.id,
      revision: v.revision,
      chapter: c.id,
      paragraph: a.id,
      text: v.text,
      spoken: m.spoken,
      estimate: m.estimate,
      start: start - offset,
      end: end - offset,
      source,
      clip,
      asset,
      words: words.map(([x, y, z]) => [x, y - offset, z - offset]),
      cues: cue && same(cue.text) ? [cue.id] : [],
      claims: claims(v.text),
      keywords: distinct([
        ...keywords(v.text)
          .map((e) => e[0])
          .slice(0, 6),
        ...visual.keywords
          .split(/[,·]/)
          .map((v) => v.trim())
          .filter(Boolean)
      ]).slice(0, 12),
      english: visual.englishKeywords,
      visual: visual.description,
      real: visual.requiresRealFootage,
      model: '',
      sources: distinct([...v.sources, ...evidence.map((e) => e.source)]),
      evidence: evidence.map((e) => e.id),
      data,
      verified
    })
  }
  if (!lines.length) throw Error('empty')
  const natural = Math.max(...lines.map((l) => l.end)),
    estimated = lines.every((l) => l.source === 'estimated'),
    target = k.target || natural
  if (estimated && target !== natural)
    for (const l of lines) {
      l.start *= target / natural
      l.end *= target / natural
    }
  if (!estimated && Math.abs(target - natural) > 0.03) warnings.add(target < natural ? 'overrun' : 'hold')
  if (lines.some((l, i) => i && l.start < lines[i - 1].end - 0.001)) warnings.add('overlap')
  return {
    lines,
    chapters,
    scriptId: doc.id,
    title: doc.title || doc.settings.topic || p.name,
    sourceRevision: revision(p, k),
    warnings: [...warnings],
    natural,
    end: estimated ? target : Math.max(natural, target),
    offset
  }
}
export type Analysis = ReturnType<typeof analyze>
