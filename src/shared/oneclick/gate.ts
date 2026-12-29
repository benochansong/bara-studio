import { active, sequenceSettings, contentLength, type Project } from '../project'
import { evidence, restrictions } from './evidence'
import { union } from '../stock/plan'
import { calculate } from '../ranking/calculate'
import { changed } from '../ranking/model'
import { bounds } from '../audio/clock'
import { frames, rational } from './model'
export const warnings = {
  conflict: ['Conflicting, outdated or changed evidence', '자료 충돌 또는 근거의 기준일·버전 불일치'],
  coverage: ['Empty or placeholder frames', '빈 구간 또는 임시 화면'],
  rights: ['Confirm media rights', '자료 사용 권한 확인 필요'],
  missing: ['Media missing or unsupported', '누락되었거나 지원되지 않는 미디어'],
  repetition: ['Repeated shot or sentence', '반복 장면 또는 문장'],
  resolution: ['Check image resolution & framing', '해상도와 구도 검토'],
  broken: ['Invalid or overlapping clips', '클립 시간 오류 또는 겹침'],
  length: ['Duration outside target', '목표 길이 이탈'],
  settings: ['Check sequence format or revision', '시퀀스 형식 또는 버전 확인'],
  subtitles: ['Caption timing, text or number mismatch', '자막 시간, 내용 또는 숫자 불일치'],
  reading: ['Review reading time', '읽기 시간 검토'],
  speech: ['Missing or truncated narration', '내레이션 누락 또는 잘림'],
  ranking: ['Recheck ranking data', '순위 데이터 재검사 필요'],
  source: ['Provide source or mark as sample', '자료 출처 입력 또는 가상 자료 표시 필요'],
  fiction: ['Sample data only', '가상 자료'],
  evidence: ['User provided · facts require review', '사용자 제공 · 사실 검토 필요'],
  formatting: ['Remove unfinished text or encoding errors', '미완성 내용 또는 깨진 문자 수정'],
  emptyScript: ['Script or outline required', '대본 또는 장면 구성 필요']
}
export function gate(p: Project, offline: string[] = []) {
  const s = active(p),
    plan = p.ai!.production!,
    ctx = plan.creator!,
    r = ctx.request,
    fmt = sequenceSettings(p),
    rate = fmt.frameRate.num / fmt.frameRate.den,
    actual = contentLength(s),
    target = frames(r),
    valid = new Set<string>(),
    seen = new Set<string>()
  const findings: {
    id: string
    step: number
    level: 'Blocked' | 'Warning'
    code: keyof typeof warnings
    message: string[]
    at: number
    count: number
    items: string[]
  }[] = []
  function add(step: number, code: keyof typeof warnings, at = 0, warn = false) {
    const old = findings.find((f) => f.code === code)
    if (old) {
      old.count++
      return
    }
    findings.push({
      id: step + '-' + code,
      step,
      code,
      level: warn ? 'Warning' : 'Blocked',
      message: warnings[code],
      at,
      count: 1,
      items: []
    })
  }
  if (
    plan.project !== p.id ||
    plan.sequence !== s.id ||
    fmt.width !== r.width ||
    fmt.height !== r.height ||
    Math.abs(rate - rational(r.frameRate).num / rational(r.frameRate).den) > 0.00001
  )
    add(1, 'settings')
  if (!ctx.scenes.length) add(5, 'emptyScript')
  if (r.sample) add(4, 'fiction', 0, true)
  const used = new Map(p.mediaAssets.map((m) => [m.id, m])),
    down = new Set(offline),
    spans: [number, number][] = []
  for (const t of s.tracks) {
    let last = 0
    for (const c of [...t.clips].sort((a, b) => a.startFrame - b.startFrame)) {
      if (!c.enabled || t.enabled === false) continue
      const at = c.startFrame,
        end = at + c.durationFrames,
        range = c.type === 'audio' ? bounds(c, fmt) : { start: at, end }
      if (range.start < last || range.end <= range.start) add(15, 'broken', at)
      last = range.end
      if (c.metadata?.placeholder) add(15, 'coverage', at)
      if (c.assetId) {
        const m = used.get(c.assetId)
        if (!m || down.has(m.id) || m.preview === 'unsupported') add(14, 'missing', at)
        else {
          valid.add(m.id)
          if (!r.rights) add(14, 'rights', at)
          if (t.kind === 'video') {
            const w = m.metadata.width,
              h = m.metadata.height
            if (
              w &&
              h &&
              (w < fmt.width * 0.7 || Math.abs(Math.log(((w / h) * fmt.height) / fmt.width)) > 0.35)
            )
              add(14, 'resolution', at, true)
            const key = m.id + '/' + c.sourceInFrame
            if (seen.has(key)) add(15, 'repetition', at, true)
            seen.add(key)
          }
        }
      }
      if (t.kind === 'video' && t.visible && c.transform.opacity > 0) spans.push([at, end])
    }
  }
  if (restrictions(p, valid).length) add(14, 'rights')
  for (const v of evidence(p)) {
    if (['Conflicting', 'Outdated', 'Stale'].includes(v.status)) add(4, 'conflict')
    if (v.status === 'Unverified') add(4, 'evidence', 0, true)
  }
  const approved = union(spans)
  if (!actual || approved < actual) add(15, 'coverage')
  if (
    actual !== target &&
    (r.durationMode === 'Strict' ||
      (r.durationMode === 'Flexible' && Math.abs(actual - target) > r.durationTolerance * rate))
  )
    add(15, 'length')
  const cues = s.captions?.tracks.flatMap((t) => t.cues.filter((c) => !c.disabled)) ?? []
  const speak =
    s.tracks
      .find((t) => t.id === 'A1' && t.enabled !== false && !t.muted)
      ?.clips.filter((c) => c.enabled && c.type === 'audio' && !c.audio.muted) ?? []
  if (r.narration !== 'None' && !speak.length) add(7, 'speech')
  const required = r.subtitles !== 'Off' && r.auto.includes('Subtitles')
  if (required && !cues.length) add(16, 'subtitles')
  for (const t of s.captions?.tracks ?? []) {
    let end = 0
    for (const c of [...t.cues].sort((a, b) => a.startFrame - b.startFrame)) {
      if (c.disabled) continue
      if (
        !c.text.trim() ||
        c.startFrame < end ||
        c.endFrame > actual ||
        c.startFrame >= c.endFrame ||
        c.text.includes('�')
      )
        add(16, 'subtitles', c.startFrame)
      if ((c.text.length * rate) / (c.endFrame - c.startFrame) > (r.language === 'ko' ? 10 : 20))
        add(16, 'reading', c.startFrame, true)
      end = c.endFrame
    }
  }
  if (s.ranking) {
    const check = calculate(s.ranking)
    if (
      changed(s.ranking) ||
      check.issues.some((i) => i.level === 'Error') ||
      check.ranked.some(
        (x, i) => x.id !== s.ranking!.snapshot[i]?.id || x.rank !== s.ranking!.snapshot[i]?.rank
      ) ||
      check.ranked.length !== s.ranking.snapshot.length
    )
      add(4, 'ranking')
  }
  for (const x of ctx.scenes) {
    if (/�|\[TODO\]|\[자료 필요\]/i.test(x.script)) add(5, 'formatting', x.start)
    if (x.script && seen.has(x.script)) add(5, 'repetition', x.start, true)
    seen.add(x.script)
    if (!r.sample && /\d[\d,.]*\s*(?:%|[천만억조]?\s*원|억|만\s*명|dollars|USD)/i.test(x.script))
      add(4, r.source ? 'evidence' : 'source', x.start, !!r.source)
    if (r.inputType === 'Existing' || s.ranking) continue
    if (
      r.narration === 'Local' &&
      (!x.voice ||
        !speak.some(
          (c) =>
            c.assetId === x.voice &&
            c.startFrame === x.start &&
            c.durationFrames + 0.01 >= (used.get(x.voice)?.metadata.duration ?? 0) * rate
        ))
    )
      add(7, 'speech', x.start)
    const numbers = (v: string) => v.match(/\d+(?:[.,]\d+)*/g)?.join('|') ?? ''
    if (
      required &&
      (!cues.some(
        (c) => c.startFrame === x.start && c.text.replace(/\s/g, '') === x.caption.replace(/\s/g, '')
      ) ||
        numbers(x.script) !== numbers(x.caption))
    )
      add(16, 'subtitles', x.start)
  }
  return {
    actual,
    target,
    findings,
    approved,
    total: actual,
    valid,
    blocked: findings.some((x) => x.level === 'Blocked'),
    cues
  }
}
