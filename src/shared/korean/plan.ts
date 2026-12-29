import { digest } from '../duck/model'
import { type Draft, type Segment, current, getSpeaker } from '../tts/model'
import { type Config, type Entry, type Reading } from './model'
import { DictionaryIndex, dictionaryChanges } from './dictionary'
import { analyze, directions } from './analyze'
import { estimateNarrationCost, request } from '../tts/script'
const fingerprint = (d: Draft) =>
  digest([
    d.original,
    d.speakers,
    d.korean,
    d.placed?.timing.map((x) => [x.id, x.cue, x.take]),
    d.segments.map((s) => [
      s.id,
      s.text,
      s.spoken,
      s.speaker,
      s.locked,
      s.active,
      s.reading,
      s.before,
      s.after
    ])
  ])
export function createPronunciationPlan(
  projectId: string,
  d: Draft,
  cfg: Config,
  globals: Entry[] = [],
  ids?: string[],
  previousDictionary?: Entry[]
) {
  const entries = [...cfg.entries, ...globals],
    idx = new DictionaryIndex(entries),
    affected = previousDictionary && dictionaryChanges(previousDictionary, entries),
    selected = ids && new Set(ids),
    rows: {
      id: string
      reading: Reading
      asset?: string
      cue?: string
      changed: boolean
      providerId: string
      voiceId: string
      targetLanguage: string
    }[] = []
  const warnings: string[] = [],
    conflicts: string[] = [],
    cost = []
  const captions = new Map(d.placed?.timing.map((x) => [x.id, x.cue]))
  const cache = new Map<string, Reading>()
  const canReuse = !entries.some((e) => e.scope === 'sentence' || e.scope === 'voice')
  for (const s of d.segments) {
    if (s.locked || (selected && !selected.has(s.id)) || (affected && !affected(s))) continue
    const speaker = getSpeaker(d, s),
      v = speaker.settings
    if (!v.locale.startsWith('ko')) {
      warnings.push('language:' + s.id)
      continue
    }
    const reuse = canReuse && !s.reading && !s.spoken
    let r = reuse ? structuredClone(cache.get(s.text)) : undefined
    if (!r) {
      r = analyze(s.text, cfg.options, idx, s.id, s.speaker, s.reading)
      if (reuse) cache.set(s.text, structuredClone(r))
    }
    if (s.spoken && s.spoken !== s.reading?.spoken) {
      const prior = {
        ...r,
        tokens: [
          {
            start: 0,
            end: s.text.length,
            from: 0,
            to: s.spoken.length,
            original: s.text,
            spoken: s.spoken,
            type: 'Custom',
            rule: 'manual',
            locked: true
          }
        ]
      }
      r = analyze(s.text, cfg.options, idx, s.id, s.speaker, prior)
      if (/\d/.test(s.text) && r.spoken !== analyze(s.text, cfg.options, idx, s.id, s.speaker).spoken)
        warnings.push('value:' + s.id)
    }
    const next = request({ ...d, korean: cfg }, { ...s, spoken: undefined, reading: r })
    if (next.spoken.length > 2000 || r.flags.some((f) => f.startsWith('error:'))) conflicts.push(s.id)
    if (r.flags.some((f) => f.startsWith('review:') || f.startsWith('warning:'))) warnings.push(s.id)
    const t = current(s),
      changed =
        !!t &&
        (t.spoken !== next.spoken ||
          t.cacheSalt !== next.cacheSalt ||
          digest(t.settings) !== digest(next.settings))
    if (changed || !t) cost.push(next)
    rows.push({
      id: s.id,
      reading: r,
      asset: t?.asset,
      cue: captions.get(s.id),
      changed,
      providerId: v.provider,
      voiceId: v.voice,
      targetLanguage: v.locale
    })
  }
  return {
    planId: crypto.randomUUID(),
    schemaVersion: 1,
    projectId,
    scriptRevision: fingerprint(d),
    dictionaryRevision: digest([cfg, globals]),
    config: cfg,
    sourceLanguage: 'ko',
    targetLanguage: 'ko',
    scope: previousDictionary ? 'dictionary' : ids ? 'selection' : 'all',
    validationResult: { valid: !conflicts.length, reviewCount: warnings.length },
    affectedAudioAssets: rows.flatMap((x) => (x.changed && x.asset ? [x.asset] : [])),
    affectedSubtitleCues: rows.flatMap((x) => (x.cue ? [x.cue] : [])),
    rows,
    conflicts,
    warnings,
    cost: estimateNarrationCost(cost),
    cancelled: false
  }
}
export type PronunciationPlan = ReturnType<typeof createPronunciationPlan>
export const regeneratePronunciationPlan = createPronunciationPlan
export const previewPronunciationPlan = (p: PronunciationPlan) => p.rows
export const cancelPronunciationPlan = (p: PronunciationPlan) => ({ ...p, cancelled: true })
export const serializePronunciationPlan = (p: PronunciationPlan) =>
  JSON.stringify({
    ...p,
    originalSegments: p.rows.map(({ id, reading: r }) => ({ id, text: r.original })),
    normalizedSegments: p.rows.map(({ id, reading: r, providerId, voiceId, targetLanguage }) => ({
      id,
      providerId,
      voiceId,
      targetLanguage,
      spoken: r.spoken,
      display: r.display,
      appliedRules: [...new Set(r.tokens.map((t) => t.rule))],
      tokenMappings: r.tokens,
      pronunciationOverrides: r.tokens.filter((t) => t.locked),
      pauseChanges: r.tokens.filter((t) => t.before !== undefined || t.after !== undefined),
      emphasisChanges: r.tokens.filter((t) => t.emphasis),
      synthesis: directions(r, p.config.options, providerId !== 'piper')
    }))
  })
export function validatePronunciationPlan(
  projectId: string,
  d: Draft,
  p: PronunciationPlan,
  globals: Entry[] = []
) {
  return (
    !p.cancelled &&
    p.projectId === projectId &&
    p.scriptRevision === fingerprint(d) &&
    p.dictionaryRevision === digest([p.config, globals]) &&
    !p.conflicts.length
  )
}
export function applyPronunciationPlan(
  projectId: string,
  d: Draft,
  p: PronunciationPlan,
  globals: Entry[] = []
): Draft {
  if (!validatePronunciationPlan(projectId, d, p, globals)) throw Error('stale')
  const applied = new Map(p.rows.map((r) => [r.id, r]))
  return {
    ...d,
    korean: p.config,
    segments: d.segments.map((s): Segment => {
      const r = applied.get(s.id)
      if (!r) return s
      const after =
        p.config.options.smart && r.reading.prosody === 'exclamation' ? p.config.options.important : undefined
      return {
        ...s,
        reading: r.reading,
        spoken: undefined,
        reviewed: r.changed ? false : s.reviewed,
        after: s.after ?? after
      }
    })
  }
}
export function renderText(r: Reading, c: Config, breaks = true) {
  return directions(r, c.options, breaks)
}
