import { keyWords } from './analysis'
import type { DirectorContext, Row } from './context'
import { type Settings, type Tune, type Version, type Decision } from './model'
import { save, type DirectorPlan } from './plan'
import { setStyle } from './presets'
export function tune(c: Settings, id: string, patch: Tune) {
  return { ...c, tune: { ...c.tune, [id]: { ...c.tune[id], ...patch } } }
}
export function refresh(x: DirectorContext, v: Version, scope: string[], gate?: Decision['gate']) {
  const next = save(x, v.config, v.name)
  const chosen = new Set(scope)
  if (x.rows.some((r) => r.hash !== v.hashes[r.id] && !chosen.has(r.id))) throw Error('stale')
  const affected = new Set(
    v.receipt?.filter((a) => chosen.has(a.scene) && (!gate || gate === a.gate)).map((a) => a.id)
  )
  return {
    ...next,
    approved: v.applied ? [] : v.approved.filter((k) => !affected.has(k)),
    rejected: v.rejected.filter((k) => !affected.has(k))
  }
}
export function note(x: DirectorContext, c: Settings, text: string, current: Row) {
  let cfg = { ...c, notes: text },
    scope = x.rows
  if (/세 번째|third|3장|3번/.test(text)) {
    const chapter = [...new Set(x.rows.map((r) => r.chapter))][2]
    scope = x.rows.filter((r) => r.chapter === chapter)
  } else if (/도입|opening|intro/i.test(text)) scope = x.rows.filter((r) => r.start < x.fps * c.opening)
  else if (/마지막|last|ending/i.test(text)) scope = x.rows.slice(-1)
  else if (/통계|숫자|number|data|statistics/i.test(text)) scope = x.rows.filter((r) => /\d/.test(r.script))
  else if (/이 장면|this scene/i.test(text)) scope = [current]
  if (!scope.length || scope.some((r) => r.protect || c.tune[r.id]?.lock)) throw Error('locked')
  const all = scope.length === x.rows.length
  const patch: Tune = {}
  if (/카메라|camera/i.test(text)) patch.ignore = ['camera']
  else if (/전환|transition/i.test(text)) patch.ignore = ['transition']
  else if (/음악|music/i.test(text)) patch.important = true
  else if (/유화|캐릭터|character|painting/i.test(text)) patch.ignore = ['replace', 'color', 'media']
  else if (/희망|hope/i.test(text)) patch.emotion = 'Hope'
  else if (/오래|longer/i.test(text)) patch.hold = 12
  else if (/강조|emphasi/i.test(text)) patch.important = true
  else if (/역동|dynamic/i.test(text)) patch.level = 85
  else if (/다큐|documentary/i.test(text)) patch.style = 'Cinematic Documentary'
  else if (!/다시 연출|rebuild/i.test(text)) throw Error('unknown')
  if (all && patch.style) cfg = setStyle(cfg, patch.style)
  else if (all && /카메라|camera|음악|music|전환|transition/i.test(text)) {
    const k = /카메라|camera/i.test(text) ? 'camera' : /음악|music/i.test(text) ? 'music' : 'transition'
    cfg = {
      ...cfg,
      levels: { ...cfg.levels, [k]: k === 'transition' ? 8 : Math.round(cfg.levels[k] * 0.65) }
    }
  } else for (const r of scope) cfg = tune(cfg, r.id, patch)
  return { config: cfg, scope: scope.map((r) => r.id) }
}
export const qualityKeys = [
  'intro',
  'topic',
  'story',
  'bridge',
  'pace',
  'framing',
  'repeatImage',
  'read',
  'dense',
  'collision',
  'identity',
  'motion',
  'repeatedFx',
  'sync',
  'clarity',
  'verify',
  'footage',
  'crop',
  'closing',
  'render'
] as const
export function quality(x: DirectorContext, d: DirectorPlan) {
  const groups = [
    ['intro'],
    ['topic'],
    ['script', 'repeatText', 'changed'],
    ['bridge'],
    ['pace', 'duration'],
    ['framing', 'look'],
    ['repeatImage', 'repeatVideo'],
    ['read'],
    ['dense'],
    ['collision'],
    ['identity', 'character'],
    ['motion'],
    ['repeatedFx', 'handles'],
    ['sync'],
    ['music', 'noise'],
    ['verify'],
    ['footage'],
    ['crop'],
    ['closing'],
    ['missing', 'range']
  ]
  const subject = keyWords(x.topic).map((t) => t.slice(0, 3)),
    mentions = (r: Row) => subject.some((t) => r.script.includes(t))
  return qualityKeys.map((key, i) => {
    const hits = x.rows.filter((r, j) => {
      if (d.scenes[j].warnings.some((z) => groups[i].includes(z))) return true
      switch (key) {
        case 'intro':
          return !j && (r.seconds > d.version.config.opening || !r.script)
        case 'topic':
          return !j && !x.rows.some((y) => y.start < d.version.config.opening * x.fps && mentions(y))
        case 'closing':
          return j === x.rows.length - 1 && !x.rows.slice(-3).some(mentions)
        case 'framing':
          return (
            j >= 3 &&
            r.shots.length > 0 &&
            x.rows
              .slice(j - 3, j)
              .every(
                (y) => y.shots[0]?.camera === r.shots[0].camera && y.shots[0]?.angle === r.shots[0].angle
              )
          )
        case 'story':
          return !j && !d.scenes.some((s) => s.analysis.role === 'Key Message')
        case 'sync':
          return r.refs.some((l) => l.clip && !x.narration.some((c) => c.id === l.clip))
        case 'clarity':
          return (
            !x.narration.length ||
            x.effects.some(
              (t) =>
                t.clips.filter((c) => c.startFrame < r.end && c.startFrame + c.durationFrames > r.start)
                  .length > 1
            )
          )
        default:
          return false
      }
    })
    const subjective = [0, 1, 2, 5, 10, 14, 18].includes(i)
    return {
      key,
      hits,
      subjective,
      status:
        !x.frames || !x.rows.length
          ? 'Blocked'
          : hits.length
            ? i === 19
              ? 'Error'
              : subjective
                ? 'Suggestion'
                : [7, 13, 15, 16].includes(i)
                  ? 'Review Required'
                  : 'Warning'
            : subjective
              ? 'Review Required'
              : 'Passed'
    }
  })
}
export function exportPlan(d: DirectorPlan) {
  const { version, production, board, timeline, topic, purpose, actions } = d
  return {
    version,
    production,
    board,
    timeline,
    topic,
    purpose,
    actions,
    scenes: d.scenes.map(({ id, chapter, start, end, analysis: a, locked, cameras, warnings }) => ({
      id,
      chapter,
      start,
      end,
      locked,
      role: a.role,
      importance: a.importance,
      emotion: a.emotion,
      intensity: a.intensity,
      density: a.density,
      target: a.target,
      warnings,
      sources: a.sources,
      shots: cameras.map((c) => c.shot)
    }))
  }
}
