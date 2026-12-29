import { revision as mixRevision } from '../duck/model'
import { revision as transcriptRevision } from '../speech/transcript'
import { bounds } from '../audio/clock'
import { active, contentLength, sequenceSettings, type Project } from '../project'
import { complete } from '../script/chapters'
import { claims } from '../script/review'
import { evaluate } from '../research/evidence'
import { frame } from '../subtitles/timing'
import { current } from '../tts/model'
import { union, authorized } from '../stock/plan'
import { spans } from '../storyboard/requirements'
import { dimensions, kinds } from './model'
import { gate, warnings } from '../oneclick/gate'
const messages = {
  ...warnings,
  topic: [
    'The script and production topics differ. Align them in the wizard or Writer.',
    '대본 주제와 제작 주제가 다릅니다. 마법사나 대본 편집기에서 확인하세요.'
  ],
  empty: ['Complete the script', '비어 있는 대본을 작성하세요'],
  duplicate: ['Check repeated sentences', '반복 문장을 확인하세요'],
  claims: ['Check the original evidence, date and unit', '주장의 원문, 기준일과 단위를 확인하세요'],
  conflict: ['Conflicting or outdated evidence', '근거 충돌 또는 기준일 불일치'],
  source: ['Register a source', '조사 자료를 등록하세요'],
  script: ['Review and approve the script', '대본을 검토하고 승인하세요'],
  offline: ['Relink missing media', '미디어를 다시 연결하세요'],
  voice: ['Missing or changed narration', '나레이션 누락 또는 문장 변경'],
  speech: ['Review speech timing', '음성 인식 시점을 확인하세요'],
  clip: ['Check clipped voice or long silence', '음성 잘림이나 긴 무음을 확인하세요'],
  mix: ['Review mix and master', '믹싱과 마스터링을 검토하세요'],
  stale: ['Refresh changed lines and timing', '변경된 문장과 시간을 다시 분석하세요'],
  gaps: ['Check scene spans', '장면 공백과 중복을 확인하세요'],
  shots: ['Media missing or awaiting review', '자료 확보 또는 검토가 필요합니다'],
  repeated: ['Inspect repeated footage', '반복 사용한 영상을 확인하세요'],
  crop: ['Check aspect ratio and framing', '가로세로 비율과 잘리는 영역을 확인하세요'],
  review: ['Review rights and origin', '사용 권리와 원본 여부를 확인하세요'],
  screen: ['Uncovered or placeholder frames', '빈 화면 또는 임시 클립이 있습니다'],
  overlap: ['Overlapping or invalid clips', '클립 겹침이나 구간 오류가 있습니다'],
  captions: ['Check missing, overlapping or invalid captions', '자막 누락·겹침·시간 오류를 확인하세요'],
  duration: ['Compare actual duration to target', '목표 시간과 실제 길이를 비교하세요'],
  format: ['Sequence format differs from plan', '시퀀스 규격과 제작 설정이 다릅니다'],
  mismatch: ['Select the original sequence', '제작을 시작한 시퀀스를 선택하세요'],
  pending: ['Check interrupted jobs before retrying', '중단된 작업의 처리 여부를 먼저 확인하세요']
}
export type Finding = {
  id: string
  step: number
  code: keyof typeof messages
  level: 'Warning' | 'Review Required' | 'Error' | 'Blocked'
  message: string[]
  at: number
  count: number
  items: string[]
}
export function inspect(p: Project, offline: string[] = []) {
  const s = active(p),
    clock = sequenceSettings(p),
    ai = p.ai!,
    plan = ai.production!,
    k = plan.config,
    b = ai.storyboard,
    d = ai.writer?.draft,
    r = ai.research?.studies ?? []
  const down = new Set(offline),
    media = new Map(p.mediaAssets.map((x) => [x.id, x])),
    images = new Map(ai.images?.results.map((x) => [x.media, x])),
    licenses = new Map(ai.stock?.records.map((x) => [x.media, x.license]))
  const issues = new Map<string, Finding>()
  function add(step: number, code: Finding['code'], level: Finding['level'], item = '', at = 0) {
    const id = step + '-' + code
    const f: Finding = issues.get(id) ?? {
      id,
      step,
      code,
      level,
      message: messages[code],
      at,
      count: 0,
      items: []
    }
    f.count++
    if (item && f.items.length < 1000) f.items.push(item)
    issues.set(id, f)
  }
  const lines = d?.chapters.flatMap((c) => c.paragraphs.flatMap((a) => a.sentences)) ?? []
  const seen = new Set<string>(),
    stale = new Set<string>()
  const indexed = new Map(b?.lines.map((l) => [l.id, l])),
    takes = s.narration?.segments ?? []
  const target = frame(k.target, clock.frameRate),
    actual = contentLength(s),
    dims = dimensions(k)
  if (plan.creator)
    return {
      ...gate(p, offline),
      lines,
      stale,
      breakdown: kinds.map((type) => ({ type, count: 0, frames: 0 }))
    }
  if (plan.sequence !== s.id || plan.project !== p.id) add(1, 'mismatch', 'Blocked')
  if (clock.width !== dims.width || clock.height !== dims.height) add(1, 'format', 'Warning')
  if (!d || !complete(d) || !lines.length) add(5, 'empty', 'Error')
  if (d && d.settings.topic.trim() !== k.topic.trim()) add(5, 'topic', 'Review Required', d.id)
  if (d?.status !== 'approved') add(6, 'script', 'Review Required')
  if (k.research !== 'None' && !r.some((x) => x.sources.length)) add(3, 'source', 'Review Required')
  for (const [i, v] of lines.entries()) {
    if (seen.has(v.text)) add(5, 'duplicate', 'Warning', v.id)
    seen.add(v.text)
    if (
      d &&
      (claims(v.text).length ||
        v.sources.length ||
        /연봉|취업률|자격 요건|법령|계약|시장 규모|순위|기업 실적|salary|ranking/i.test(v.text))
    ) {
      const evidence = r.map((x) => evaluate(x, d, v))
      if (evidence.some((x) => x === 'conflict' || x === 'outdated'))
        add(4, 'conflict', 'Review Required', v.id)
      else if (!evidence.includes('supported')) add(4, 'claims', 'Review Required', v.id)
    }
    const t = takes[i],
      a = t && current(t)
    if (!a || !media.has(a.asset) || down.has(a.asset) || t.text.trim() !== v.text.trim())
      add(7, 'voice', 'Review Required', v.id)
    else if (a.quality.clipped || a.quality.longest > 2 * a.hz) add(7, 'clip', 'Warning', v.id)
    if (b?.settings.input === 'Writer' && indexed.get(v.id)?.text !== v.text) stale.add(v.id)
  }
  if (stale.size || (b?.settings.input === 'Writer' && indexed.size !== lines.length))
    add(9, 'stale', 'Review Required', [...stale][0])
  if (takes.length > lines.length) add(7, 'voice', 'Review Required')
  if (
    !s.transcript?.segments.length ||
    s.transcript.sourceRevision !== transcriptRevision(p, s.transcript.source)
  )
    add(8, 'speech', 'Review Required')
  const covered: [number, number][] = [],
    display = new Map<string, number>(),
    valid = new Set<string>()
  const breakdown = kinds.map((type) => ({ type, count: 0, frames: 0 }))
  function cleared(id: string) {
    const a = media.get(id),
      l = licenses.get(id),
      image = images.get(id)
    return (
      !!a &&
      !down.has(id) &&
      a.preview !== 'unsupported' &&
      (!image || image.status === 'Approved') &&
      (!l || authorized(l)) &&
      (a.source.type !== 'stock' || !!l) &&
      (a.source.type !== 'aiGenerated' || !!image)
    )
  }
  for (const [i, scene] of (b?.scenes ?? []).entries()) {
    if (
      scene.start !== (b!.scenes[i - 1]?.end ?? 0) ||
      scene.end <= scene.start ||
      scene.shots.reduce((n, h) => n + h.frames, 0) !== scene.end - scene.start
    )
      add(9, 'gaps', 'Error', scene.id, scene.start)
    for (const { h, start, end } of spans(scene)) {
      const stat = breakdown.find((x) => x.type === h.visual)
      if (stat) {
        stat.count++
        stat.frames += h.frames
      }
      const a = media.get(h.asset)
      const ready =
        a &&
        cleared(a.id) &&
        h.review === 'Approved' &&
        ['image', 'video'].includes(a.type) &&
        (a.type !== 'video' || frame(a.metadata.duration ?? 0, b!.rate) >= h.frames) &&
        (scene.footage !== 'Required' ||
          (a.type === 'video' && a.source.type === 'local' && h.disclosure === 'Original'))
      if (ready) {
        covered.push([start, end])
        valid.add(h.id)
        display.set(h.asset, (display.get(h.asset) ?? 0) + 1)
      } else add(14, 'shots', 'Review Required', scene.id, start)
    }
  }
  if (!b) add(10, 'shots', 'Review Required')
  if (b && b.total !== b.scenes.at(-1)?.end) add(9, 'gaps', 'Error')
  for (const [id, n] of display) if (n > 1) add(14, 'repeated', 'Warning', id)
  const visible: [number, number][] = [],
    used = new Set<string>()
  for (const t of s.tracks) {
    let last = 0
    for (const c of [...t.clips].sort((a, b) => a.startFrame - b.startFrame)) {
      if (!c.enabled) continue
      const at = c.startFrame,
        end = at + c.durationFrames
      const range = c.type === 'audio' ? bounds(c, clock) : { start: at, end }
      if (range.end <= range.start || range.start < last) add(15, 'overlap', 'Error', c.id, at)
      last = Math.max(last, range.end)
      if (!c.assetId) continue
      const a = media.get(c.assetId)
      if (!a || down.has(c.assetId) || a.preview === 'unsupported') add(15, 'offline', 'Blocked', c.id, at)
      else if (c.type !== 'audio') {
        if (!cleared(c.assetId)) add(14, 'review', 'Review Required', c.id, at)
        if (c.metadata?.placeholder) add(15, 'screen', 'Blocked', c.id, at)
        const w = a.metadata.width,
          h = a.metadata.height
        if (w && h && Math.abs(Math.log(w / h / (clock.width / clock.height))) > 0.35)
          add(14, 'crop', 'Warning', c.id, at)
        const key = c.assetId + '/' + (c.sourceSeconds?.start ?? c.sourceInFrame)
        if (used.has(key)) add(15, 'repeated', 'Warning', c.id, at)
        used.add(key)
        if (t.visible && t.enabled !== false && c.transform.opacity > 0) visible.push([at, end])
      }
    }
  }
  if (!actual || union(visible) < actual) add(15, 'screen', 'Error')
  if (actual !== target) add(15, 'duration', 'Warning')
  const cues = s.captions?.tracks.flatMap((t) => t.cues.filter((x) => !x.disabled)) ?? []
  if (!cues.length) add(16, 'captions', 'Review Required')
  for (const t of s.captions?.tracks ?? []) {
    let last = 0
    for (const c of [...t.cues].sort((a, b) => a.startFrame - b.startFrame)) {
      if (c.disabled) continue
      if (!c.text.trim() || c.startFrame < last || c.endFrame > actual || c.startFrame >= c.endFrame)
        add(16, 'captions', 'Review Required', c.id, c.startFrame)
      last = c.endFrame
    }
  }
  if (!s.mastering || (k.music && !s.autoMix) || (s.autoMix && s.autoMix.sourceRevision !== mixRevision(s)))
    add(18, 'mix', 'Review Required')
  if (plan.state === 'Running') add(1, 'pending', 'Review Required')
  const findings = Array.from(issues.values())
  return {
    actual,
    target,
    findings,
    breakdown,
    approved: union(covered),
    total: b?.total ?? target,
    valid,
    stale,
    blocked: findings.some((x) => x.level === 'Blocked' || x.level === 'Error'),
    lines,
    cues
  }
}
