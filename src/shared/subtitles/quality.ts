import { clusters } from '../titles/rich'
import { face } from '../titles/model'
import { layout, type Context } from '../titles/layout'
import { indexOfCues, type Book, type Cue } from './model'
import { seconds, validWords, overlap } from './timing'
import type { ProjectSettings, FrameRate, TimelineClip } from '../project'
import { captionLayer } from './renderer'
import type { Settings } from './segment'
export const codes = [
  ['Empty cue', '빈 자막', 'Enter text or remove the cue', '문구 입력 또는 삭제'],
  ['Missing start', '시작 누락', 'Set start', '시작 지정'],
  ['Missing end', '종료 누락', 'Set end', '종료 지정'],
  ['End before start', '시간 역전', 'Move end later', '종료를 뒤로 이동'],
  ['Negative time', '음수 시간', 'Shift forward', '시작점 이후로 이동'],
  ['Brief', '짧음', 'Extend duration', '표시 시간 연장'],
  ['Long duration', '김', 'Split cue', '자막 나누기'],
  ['Overlap', '겹침', 'Trim or allow overlap', '시간 조절 또는 겹침 허용'],
  ['Long line', '긴 문장', 'Wrap or split', '줄바꿈 또는 분할'],
  ['Too many lines', '줄 수 초과', 'Split cue', '자막 나누기'],
  ['Fast reading', '읽기 속도 초과', 'Extend, split or review nearby cues', '연장, 분할 또는 인접 시간 검토'],
  ['Font missing', '글꼴 누락', 'Replace font', '글꼴 교체'],
  ['Unsafe position', '보호 영역 이탈', 'Adjust position', '배치 조절'],
  ['Clipping risk', '잘림 위험', 'Reduce size', '글자 크기 축소'],
  ['Duplicate', '중복 자막', 'Review copies', '중복 확인'],
  ['Word times', '단어 시간', 'Review timestamps', '시간 재검토'],
  ['Outside sequence', '구간 이탈', 'Check final frame', '영상 끝 확인'],
  ['Broken link', '언어 연결 오류', 'Relink', '다시 연결'],
  ['Translation missing', '번역 누락', 'Enter translation', '번역문 입력'],
  ['Estimated', '추정 시간', 'Listen and review', '음성 확인 후 검토'],
  ['Encoding', '문자 인코딩', 'Reimport with correct encoding', '인코딩 변경 후 다시 가져오기'],
  ['Graphic collision', '그래픽 겹침 가능성', 'Change position', '위치 변경']
]
export type Speed = { unit: 'cps' | 'gps' | 'wpm'; spaces: boolean; punctuation: boolean; limit: number }
export const normal: Speed = { unit: 'gps', spaces: false, punctuation: true, limit: 12 }
export function reading(c: Cue, r: FrameRate, v: Speed) {
  let text = c.text
  if (!v.punctuation) text = text.replace(/\p{P}/gu, '')
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!v.spaces) text = text.replace(/\s/gu, '')
  const chars = clusters(text).length
  const speed =
    (v.unit === 'gps' ? chars : v.unit === 'cps' ? Array.from(text).length : words.length * 60) /
    Math.max(0.001, seconds(c.endFrame - c.startFrame, r))
  return {
    chars,
    speed,
    level: speed < v.limit * 0.5 ? 0 : speed <= v.limit ? 1 : speed < v.limit * 1.4 ? 2 : 3
  }
}
export interface Issue {
  code: number
  id: string
  track: string
  n: number
  time: number
  severity: 'error' | 'warning' | 'info'
  fix: boolean
}
export function inspect(
  b: Book,
  size: ProjectSettings,
  length: number,
  o: Settings,
  speed: Speed,
  fonts: string[],
  ctx?: Context,
  titles: TimelineClip[] = []
) {
  const issues: Issue[] = [],
    r = size.frameRate
  const ids = new Set(b.tracks.flatMap((t) => t.cues.map((c) => c.id)))
  const regions = titles.flatMap((c) =>
    c.type === 'text' && c.enabled && ctx ? [{ c, rect: layout(ctx, face(c.text), size).bounds }] : []
  )
  for (const t of b.tracks) {
    const bad = overlap(t),
      seen = new Set<string>()
    for (const [i, c] of t.cues.entries()) {
      const add = (code: number, fix = false) =>
        issues.push({
          code,
          track: t.id,
          n: i + 1,
          id: c.id,
          time: c.startFrame,
          severity: [0, 1, 2, 3, 4, 11, 15, 16].includes(code) ? 'error' : code === 19 ? 'info' : 'warning',
          fix: fix && !c.locked && !t.locked
        })
      if (!c.text.trim()) add(t.role === 'secondary' ? 18 : 0)
      if (!Number.isFinite(c.startFrame)) add(1)
      if (!Number.isFinite(c.endFrame)) add(2)
      if (c.endFrame <= c.startFrame) add(3)
      if (c.startFrame < 0) add(4)
      const duration = seconds(c.endFrame - c.startFrame, r)
      if (duration < o.min) add(5)
      if (duration > o.max) add(6)
      if (bad.has(c.id)) add(7)
      if (reading(c, r, speed).speed > speed.limit) add(10)
      const f = face(captionLayer(b, t, c, r).text)
      if (f.value.split('\n').some((x) => clusters(x).length > o.chars)) add(8)
      if (f.value.split('\n').length > o.lines) add(9)
      if (
        fonts.length &&
        [f.font, ...f.design.runs.map((v) => v.style.font)].some((n) => n && !fonts.includes(n))
      )
        add(11)
      if (ctx) {
        const l = layout(ctx, f, size)
        const { x, y, w, h } = l.bounds,
          s = t.safe,
          pt = c.position
        if (
          (pt && (pt.x < s.left || pt.x > 1 - s.right || pt.y < s.top || pt.y > 1 - s.bottom)) ||
          x < size.width * s.left - 1 ||
          y < size.height * s.top - 1 ||
          x + w > size.width * (1 - s.right) + 1 ||
          y + h > size.height * (1 - s.bottom) + 1
        )
          add(12, !!pt)
        if (l.overflow) add(13)
        if (
          regions.some(
            ({ c: a, rect: g }) =>
              a.startFrame < c.endFrame &&
              a.startFrame + a.durationFrames > c.startFrame &&
              g.x < x + w &&
              g.x + g.w > x &&
              g.y < y + h &&
              g.y + g.h > y
          )
        )
          add(21)
      }
      const key = JSON.stringify([c.text, c.startFrame, c.endFrame])
      if (seen.has(key)) add(14)
      seen.add(key)
      if (c.reviewWords || !validWords(c, r)) add(15)
      if (length && c.endFrame > length) add(16)
      if (c.linkedCueIds?.some((id) => !ids.has(id) || id === c.id)) add(17, true)
      if (
        t.role === 'primary' &&
        b.tracks.some(
          (v) =>
            v.role === 'secondary' &&
            v.visible &&
            !indexOfCues(v.cues).between(c.startFrame, c.endFrame).length
        )
      )
        add(18)
      if (
        !c.reviewed &&
        (c.timingSource === 'Estimated' || c.wordTimings?.some((w) => w.timingSource === 'Estimated'))
      )
        add(19)
      if (c.text.includes('\uFFFD')) add(20)
    }
  }
  return issues
}
