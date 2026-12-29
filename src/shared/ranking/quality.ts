import { type Issue, type Scene, type RankingProject as R, problem, fps, on } from './model'
import type { Project } from '../project'
import { hidden } from './graphics'
import { voiceKey } from './planning'
import { numberLabel, value } from './script'
export function audit(r: R, p: Project, offline: string[] = []) {
  const issues: Issue[] = [],
    rate = fps(r),
    seen = new Set<string>(),
    revealed = new Set<string>(),
    said = new Map<string, number>(),
    used = new Set<string>()
  const assets = new Map(p.mediaAssets.map((a) => [a.id, a]))
  let cursor = 0,
    voiceEnd = 0
  for (const c of r.chapters) {
    const i = r.snapshot.find((i) => i.id === c.item)
    if (c.start !== cursor || seen.has(c.id)) issues.push(problem('Error', 'gap', c.id, c.item))
    seen.add(c.id)
    for (const s of c.scenes) {
      const report = (level: Issue['level'], code: string, detail = '') =>
        issues.push(problem(level, code, detail, c.item, s.id))
      if (s.frames < 1 || s.start !== cursor || s.delay >= s.frames) report('Error', 'gap')
      cursor = s.start + s.frames
      if (s.kind === 'Reveal' && i) {
        revealed.add(i.id)
        if (s.heading !== numberLabel(r, i) || s.text !== i.title) report('Review', 'number', i.title)
        if (!s.script.includes(i.title) || !s.script.includes(String(i.rank)))
          report('Review', 'number', i.title)
      }
      if (
        s.kind === 'Metric' &&
        i &&
        s.text !==
          value(
            r,
            i,
            r.criteria.find((x) => x.id === s.key)
          )
      )
        report('Review', 'number', s.text)
      const media = s.media ? assets.get(s.media) : undefined
      const text = [s.heading, s.text, s.caption, s.translation, s.script, s.spoken, media?.name]
        .join(' ')
        .toLowerCase()
      if (r.mode !== 'Dynamic' && !(s.kind === 'Intro' && r.teaser))
        for (const row of r.snapshot)
          if (
            !revealed.has(row.id) &&
            hidden(r, row) &&
            [row.title, ...row.aliases.split(',')].some(
              (x) => x.trim() && text.includes(x.trim().toLowerCase())
            )
          )
            report('Review', 'spoiler', row.title)
      if (s.script) {
        if (/보장합니다|무조건|반드시 성공|guaranteed|always wins/i.test(s.script)) report('Review', 'claim')
        said.set(s.script, (said.get(s.script) ?? 0) + 1)
        if (said.get(s.script) === 3) report('Warning', 'repeat', s.script)
        if (r.voice !== 'None' && !s.voice) report('Warning', 'voice', s.heading)
      }
      if (s.voice && r.voice !== 'None') {
        if (offline.includes(s.voice) || !assets.get(s.voice)?.metadata.duration) report('Error', 'offline')
        if (s.start + s.delay < voiceEnd || s.voiceFrames + s.delay > s.frames) report('Error', 'audio')
        if (s.voiceKey && s.voiceKey !== voiceKey(r, s)) report('Error', 'stale')
        voiceEnd = s.start + s.delay + s.voiceFrames
        if (cursor - voiceEnd > rate * 10) report('Info', 'silence')
      }
      if (s.media) {
        if (!media || !r.allowed.includes(s.media) || offline.includes(s.media))
          report('Error', 'offline', s.heading)
        if (used.has(s.media)) report('Warning', 'repeat', media?.name)
        used.add(s.media)
        const m = media?.metadata
        if (m?.width && m.height && Math.abs(m.width / m.height - r.width / r.height) > 0.03)
          report('Review', 'ratio', media?.name)
        if (media?.type === 'video' && (m?.duration ?? 0) * rate < s.frames)
          report('Error', 'shortMedia', media.name)
        if (media) report('Review', 'subject', media.name)
      } else if (s.kind === 'Image' && r.media !== 'Graphic') report('Info', 'fallback', s.heading)
      if (
        !on(r, 'Graphics') &&
        !s.media &&
        !(on(r, 'Charts') && ['Race', 'Trend', 'Metric', 'Compare'].includes(s.kind))
      )
        report('Error', 'empty')
      if (s.caption.length > (r.vertical ? 36 : 66) || s.text.length > 100) report('Review', 'fit')
    }
    if (cursor !== c.start + c.frames) issues.push(problem('Error', 'gap', c.id, c.item))
  }
  if (cursor !== r.actual || (r.mode !== 'Dynamic' && revealed.size !== r.snapshot.length))
    issues.push(problem('Error', 'gap'))
  for (const a of [r.music, r.sound, r.ambience])
    if (a && (!assets.has(a) || offline.includes(a) || !r.allowed.includes(a)))
      issues.push(problem('Error', 'offline', a))
  if (r.music || r.sound || r.ambience) issues.push(problem('Review', 'mix'))
  return issues
}
export function editingContext(r: R, p: Project) {
  return r.chapters.flatMap((c) =>
    c.scenes.map((s) => {
      const duration = p.mediaAssets.find((a) => a.id === s.media)?.metadata.duration
      const end = s.start + s.frames,
        spoken = s.start + s.delay + s.voiceFrames
      return {
        rankingId: r.id,
        chapterId: c.id,
        sceneId: s.id,
        shotId: s.id,
        scenePurpose: s.kind,
        rankingPosition: c.rank,
        rankingImportance: c.rank === 1 ? 1 : c.rank && c.rank < 4 ? 0.83 : 0.5,
        narrationTiming: s.voiceFrames ? [s.start + s.delay, spoken] : null,
        silenceSegment: s.voiceFrames && spoken < end ? [spoken, end] : null,
        emotion: r.tone,
        motionIntensity: r.intensity,
        graphicDensity: ['Compare', 'Metric', 'Summary', 'Race'].includes(s.kind) ? 1 : 0.4,
        dataReadingDuration: Math.ceil((s.text.length * fps(r)) / (r.language === 'ko' ? 6 : 14)),
        cameraMotion: s.camera,
        cameraDirection: s.camera < 0 ? 'Static' : 'Preset ' + s.camera,
        audioEnergy: null,
        transitionPreference: s.transition,
        lockedCutPoints: c.locked || s.locked ? [s.start, end] : [],
        availableMediaHandles: duration ? Math.max(0, Math.floor(duration * fps(r)) - s.frames) : 0,
        suggestedCutPoints: [end]
      }
    })
  )
}
export type RankingEditingContext = ReturnType<typeof editingContext>[number]
export function editScene(s: Scene, patch: Partial<Scene>) {
  Object.assign(s, patch)
  s.edited = [...new Set([...s.edited, ...Object.keys(patch).filter((k) => k !== 'locked')])]
}
