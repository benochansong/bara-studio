import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import type { Session } from './session'
import type { Risk } from '../../../shared/cinematic/safety'
const issues: Record<Risk, [string, string]> = {
  edge: ['Exposed edge · reduce rotation', '가장자리 노출 · 회전 축소'],
  crop: ['Subject clipped · fit or group', '피사체 잘림 · 맞춤 또는 그룹 사용'],
  face: ['Face clipped · fit', '얼굴 잘림 · 전체 맞춤'],
  caption: ['Subtitle overlap · raise subject', '자막 겹침 · 피사체 위로'],
  title: ['Title overlap · change composition', '제목 겹침 · 구도 변경'],
  speed: ['Fast motion · reduce strength', '빠른 이동 · 강도 줄이기'],
  acceleration: ['Abrupt speed change · smooth path', '급가속 · 경로 평활화'],
  roll: ['High roll · reduce angle', '과도한 회전 · 각도 줄이기'],
  zoom: ['Source resolution limits zoom', '원본 해상도로 확대 제한'],
  low: ['Low confidence · mark a subject', '낮은 신뢰도 · 영역 지정'],
  lost: ['Weak match · inspect track', '추적 신뢰도 낮음 · 추적 확인'],
  depth: ['Large depth shift · reduce strength', '깊이 왜곡 위험 · 강도 줄이기'],
  repeat: ['Repeated motion', '반복 연출'],
  fit: ['Entire frame · margins visible', '전체 맞춤 · 여백 표시'],
  manual: ['Manual edits protected', '수동 편집 보호'],
  short: ['Short shot · use static', '짧은 샷 · 고정 권장'],
  missing: ['Relink media', '미디어 다시 연결'],
  locked: ['Protected', '보호됨'],
  range: ['Check clip range', '클립 범위 확인'],
  transition: ['Cut overlap included', '전환 겹침 반영']
}
export function Pick<T extends string>({
  label,
  list,
  ko,
  value,
  on,
  name
}: {
  label: string
  list: readonly T[]
  ko: string
  value: T
  on: (t: T) => void
  name?: string
}) {
  const l = useLabel()
  return (
    <label>
      {label}
      <select data-testid={name} value={value} onChange={(e) => on(e.target.value as T)}>
        {list.map((x, i) => (
          <option key={x} value={x}>
            {l(x, ko.split('|')[i] ?? x)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Num({
  label,
  value,
  on,
  min = -10000,
  max = 10000,
  step = 1,
  name
}: {
  label: string
  value: number
  on: (x: number) => void
  min?: number
  max?: number
  step?: number
  name?: string
}) {
  return (
    <label>
      {label}
      <input
        data-testid={name}
        type="number"
        step={step}
        min={min}
        max={max}
        value={+value.toFixed(4)}
        onChange={(e) => {
          const v = e.target.valueAsNumber
          if (v >= min && v <= max) on(v)
        }}
      />
    </label>
  )
}
export function Issues({ s }: { s: Session }) {
  const { q, l } = s
  if (!q) return null
  const rows = q.warnings
  function fix(all: boolean) {
    const next = new Map(s.plans)
    for (const [id, p] of next) {
      if (
        (!all && id !== s.id) ||
        p.camera.locked ||
        p.camera.poses.some((k) => k.locked) ||
        p.status === 'Rejected' ||
        !p.warnings.some((x) => ['speed', 'roll', 'acceleration', 'depth', 'short'].includes(x.code))
      )
        continue
      const cam = structuredClone(p.camera)
      cam.shake.enabled = false
      for (const k of cam.poses) {
        k.x *= 0.6
        k.y *= 0.6
        k.rotation *= 0.35
        k.zoom = 1 + (k.zoom - 1) * 0.55
        k.ease = 'Sine'
      }
      if (cam.direction?.depth) cam.direction.depth.strength *= 0.5
      const row = s.a.rows.find((r) => r.c.id === id)!
      next.set(id, { ...p, status: 'Pending', camera: cam, warnings: safety(row, cam, p.format, s.a.fps) })
    }
    s.record(next)
  }
  return (
    <details open>
      <summary>
        {l(...ui55.cinematic.uiSafety)} ·{' '}
        {rows.filter((x) => x.severity !== 'Info').length || l(...ui55.cinematic.uiSafe)}
      </summary>
      {rows.map((w) => (
        <button
          key={w.code}
          className={'cc-risk ' + w.severity}
          onClick={() => {
            s.play(false)
            s.seek(w.frame)
          }}
        >
          {w.frame} f · {l(...issues[w.code])}
        </button>
      ))}
      <div className="cc-bar">
        <button
          disabled={
            s.locked ||
            !rows.some((x) => ['speed', 'roll', 'acceleration', 'depth', 'short'].includes(x.code))
          }
          onClick={() => fix(false)}
        >
          {l(...ui55.cinematic.uiSoften)}
        </button>
        <button disabled={!!s.job || !s.plans.size} onClick={() => fix(true)}>
          {l(...ui55.cinematic.uiSoftenFlaggedPaths)}
        </button>
      </div>
    </details>
  )
}
import { safety } from '../../../shared/cinematic/safety'
