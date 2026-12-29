import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useState, type ReactNode } from 'react'
import { useLabel } from '../components/engine/state'
import { beginGesture, useProjectStore } from '../stores/editor'
import { load, save, importFont, prefs, commit, useTitles, project } from './state'
import css from './titles.module.css'
export function Group({
  label,
  children,
  open = false
}: {
  label: string
  children: ReactNode
  open?: boolean
}) {
  return (
    <details open={open || undefined}>
      <summary>{label}</summary>
      <section className={css.body}>{children}</section>
    </details>
  )
}
export function Field({
  label,
  value,
  on,
  max = 255
}: {
  label: string
  value: string
  on: (s: string) => void
  max?: number
}) {
  return (
    <label className={css.line}>
      <span>{label}</span>
      <input aria-label={label} value={value} maxLength={max} onChange={(e) => on(e.target.value)} />
    </label>
  )
}
export function Num({
  label,
  value,
  on,
  min = 0,
  max = 10000,
  step = 1,
  slider = false
}: {
  label: string
  value: number
  on: (v: number) => void
  min?: number
  max?: number
  step?: number
  slider?: boolean
}) {
  const [draft, set] = useState(String(value))
  useEffect(() => set(String(Math.round(value * 10000) / 10000)), [value])
  return (
    <label className={css.line}>
      <span>{label}</span>
      {slider && (
        <input
          type="range"
          aria-label={label + ' · ↔'}
          min={min}
          max={max}
          step={step}
          value={value}
          onPointerDown={(e) => beginGesture(e.currentTarget, e.pointerId)}
          onChange={(e) => on(+e.target.value)}
        />
      )}
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(e) => {
          const v = e.target.value
          set(v)
          if (v && +v >= min && +v <= max && (step !== 1 || Number.isInteger(+v))) on(+v)
        }}
        onBlur={() => set(String(value))}
      />
    </label>
  )
}
export function Pick<T extends string>({
  label,
  value,
  options,
  labels,
  on
}: {
  label: string
  value: T
  options: readonly T[]
  labels?: readonly string[]
  on: (v: T) => void
}) {
  return (
    <label className={css.line}>
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => on(e.target.value as T)}>
        {options.map((v, i) => (
          <option key={v} value={v}>
            {labels?.[i] ?? v}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Toggle({ label, value, on }: { label: string; value: boolean; on: (v: boolean) => void }) {
  return (
    <label className={css.toggle}>
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
      {label}
    </label>
  )
}
export function Media({ label, value, on }: { label: string; value?: string; on: (v?: string) => void }) {
  const assets = useProjectStore((s) => s.project.mediaAssets).filter((a) => a.type === 'image')
  return (
    <Pick
      label={label}
      value={value ?? ''}
      options={['', ...assets.map((a) => a.id)]}
      labels={['—', ...assets.map((a) => a.name)]}
      on={(v) => on(v || undefined)}
    />
  )
}
const toHex = (rgb: number[]) =>
  '#' +
  rgb
    .map((x) =>
      Math.min(255, Math.max(0, Math.round(x)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')
function hsl(rgb: number[]) {
  const [r, g, b] = rgb.map((v) => v / 255),
    hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    delta = hi - lo,
    L = (hi + lo) / 2
  const H = !delta ? 0 : hi === r ? (g - b) / delta : hi === g ? 2 + (b - r) / delta : 4 + (r - g) / delta
  const S = delta ? delta / (1 - Math.abs(2 * L - 1)) : 0
  return (
    'hsl(' + Math.round((H * 60 + 360) % 360) + ' ' + Math.round(S * 100) + '% ' + Math.round(L * 100) + '%)'
  )
}
export function Ink({ label, value, on }: { label: string; value: string; on: (v: string) => void }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    [raw, input] = useState(value),
    [more, toggle] = useState(false),
    colors = useProjectStore((s) => s.project.kits?.colors ?? null)
  useEffect(() => input(value), [value])
  const record = (s: string) => {
    on(s)
    save('colors', [s, ...load('colors').filter((v) => v !== s)].slice(0, 8))
  }
  const drop = (window as Window & { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } })
    .EyeDropper
  const rgb = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16))
  const change = (s: string) => {
    input(s)
    if (/^#[a-f0-9]{6}$/i.test(s)) record(s)
    if (/^(?:rgb|hsl)a?\(/i.test(s) && CSS.supports('color', s)) {
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.fillStyle = s
      ctx.fillRect(0, 0, 1, 1)
      record(toHex(Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3)))
    }
  }
  return (
    <div>
      <div className={css.line}>
        <span>{label}</span>
        <input aria-label={label} type="color" value={value} onChange={(e) => record(e.target.value)} />
        <input
          aria-label={label + ' HEX RGB HSL'}
          value={raw}
          onBlur={() => input(value)}
          onChange={(e) => change(e.target.value)}
        />
        <button aria-label={uiText55('aMore')} onClick={() => toggle(!more)}>
          …
        </button>
      </div>
      {more && (
        <div className={css.body}>
          <small>
            rgb({rgb.join(', ')}) · {hsl(rgb)}
          </small>
          <div className={css.row}>
            {drop && (
              <button
                onClick={async () => {
                  try {
                    record((await new drop().open()).sRGBHex)
                  } catch {
                    return
                  }
                }}
              >
                {l(...ui55.titles.uiEyedropper)}
              </button>
            )}
            <button
              disabled={!!useTitles.getState().edit}
              onClick={() =>
                commit({
                  ...project(),
                  kits: { ...prefs(), colors: [...new Set([value, ...(colors ?? [])])].slice(0, 100) }
                })
              }
            >
              {l(...ui55.titles.uiSaveColor)}
            </button>
          </div>
          <div className={css.wrap}>
            {[...new Set([...(colors ?? []), ...load('colors')])].map((v) => (
              <button title={v} key={v} style={{ background: v, width: 22 }} onClick={() => record(v)} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
export function Font({ value, on, label }: { value: string; on: (v: string) => void; label: string }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    fonts = useTitles((s) => s.fonts),
    imported = useTitles((s) => s.imported)
  const [search, query] = useState(''),
    [scope, filter] = useState('0'),
    [fav, star] = useState(load('fontsFav')),
    [example, sample] = useState('대한민국 기술직 TOP 10')
  const p = useProjectStore((s) => s.project),
    projectFonts = [
      ...new Set(
        p.sequences.flatMap((s) =>
          s.tracks.flatMap((t) =>
            t.clips.flatMap((c) =>
              c.type === 'text'
                ? [
                    c.text.font,
                    ...(c.text.design
                      ? [c.text.design.graphic.numberFont, c.text.design.graphic.secondaryFont]
                      : []),
                    ...(c.text.design?.runs.flatMap((r) => r.style.font ?? []) ?? [])
                  ]
                : []
            )
          )
        )
      )
    ]
  const pool = [fonts, projectFonts, imported, load('fontsRecent'), fav][+scope]
  const pick = (v: string) => {
    on(v)
    save('fontsRecent', [v, ...load('fontsRecent').filter((s) => s !== v)].slice(0, 15))
  }
  return (
    <Group label={label + ' · ' + value}>
      <div className={css.row}>
        <input
          placeholder={l(...ui55.titles.uiFindAFont)}
          value={search}
          onChange={(e) => query(e.target.value)}
        />
        <button
          onClick={async () => {
            const name = await importFont()
            if (name) pick(name)
          }}
        >
          {l(...ui55.common.uiImport)}
        </button>
      </div>
      <Pick
        label={l(...ui55.titles.uiCollection)}
        value={scope}
        options={['0', '1', '2', '3', '4']}
        labels={l('System|Project|Imported|Recent|Favorites', '시스템|프로젝트|가져옴|최근|즐겨찾기').split(
          '|'
        )}
        on={filter}
      />
      <div className={css.row}>
        <select value={example} onChange={(e) => sample(e.target.value)}>
          {['가나다라마바사', '대한민국 기술직 TOP 10', '평균 연봉 100,000,000원', 'BARA STUDIO'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button
          aria-label={uiText55('aStar')}
          aria-pressed={fav.includes(value)}
          onClick={() => {
            const next = fav.includes(value) ? fav.filter((v) => v !== value) : [...fav, value]
            star(next)
            save('fontsFav', next)
          }}
        >
          ★
        </button>
      </div>
      <div className={css.fonts}>
        {pool
          .filter((v) => v.toLowerCase().includes(search.toLowerCase()))
          .map((v) => (
            <button key={v} aria-pressed={v === value} onClick={() => pick(v)}>
              <small>{v}</small>
              <span style={{ fontFamily: v }}>{example}</span>
            </button>
          ))}
      </div>
      <small>{l(...ui55.titles.uiUnavailableGlyphsUseSystemFallbackWeights)}</small>
    </Group>
  )
}
const labels: Record<string, string> = {
  size: '크기',
  weight: '굵기',
  italic: '기울임',
  underline: '밑줄',
  strike: '취소선',
  shift: '기준선 이동',
  tracking: '자간',
  spacing: '단어 간격',
  leading: '행간',
  sx: '가로 배율',
  sy: '세로 배율',
  indent: '들여쓰기',
  paragraph: '문단 간격',
  x: 'X',
  y: 'Y',
  w: '너비',
  h: '높이',
  pad: '여백',
  margin: '안전 여백',
  portraitMargin: '세로 안전 여백',
  maxLines: '최대 줄 수',
  min: '최소',
  max: '최대',
  wrap: '자동 줄바꿈',
  fit: '자동 맞춤',
  responsive: '반응형',
  angle: '각도',
  scale: '배율',
  alpha: '불투명도',
  reverse: '반전',
  individual: '글자별',
  at: '위치',
  width: '두께',
  blur: '흐림',
  distance: '거리',
  spread: '확산',
  intensity: '강도',
  radius: '모서리 반경',
  shadow: '그림자',
  auto: '자동 크기',
  depth: '깊이',
  bevel: '경사면',
  rx: 'X 회전',
  ry: 'Y 회전',
  rz: 'Z 회전',
  light: '조명 방향',
  power: '조명 강도',
  emboss: '양각',
  perspective: '원근',
  duration: '길이(프레임)',
  stagger: '단위별 간격',
  delay: '지연',
  direction: '방향',
  loop: '반복',
  seed: '시드',
  pause: '쉼표 대기',
  punctuation: '마침표 대기',
  typingSpeed: '초당 글자 수',
  blink: '깜박임',
  places: '소수 자릿수',
  prefix: '접두어',
  suffix: '접미어',
  symbol: '통화 기호',
  group: '천 단위 구분',
  plus: '양수 기호',
  rank: '순위',
  previous: '이전 순위',
  medals: '메달 색상',
  subtitle: '부제',
  description: '설명',
  company: '회사',
  location: '위치',
  date: '날짜',
  icon: '아이콘',
  value: '수치',
  unit: '단위',
  bar: '강조선',
  divider: '구분선',
  tx: '대상 X',
  ty: '대상 Y',
  rotation: '회전',
  scaleX: '가로 배율',
  scaleY: '세로 배율',
  anchorX: '기준 X',
  anchorY: '기준 Y',
  opacity: '불투명도',
  start: '시작',
  end: '종료',
  retime: '길이 변경 시 재조정'
}
export function Fields<T extends object>({
  obj,
  fields,
  on
}: {
  obj: T
  fields: string
  on: (v: T, key: string) => void
}) {
  const l = useLabel()
  return (
    <>
      {fields
        .split(' ')
        .filter(Boolean)
        .map((def) => {
          const [key, a, b, c] = def.split(':'),
            value = obj[key as keyof T],
            label = l(
              (key[0].toUpperCase() + key.slice(1)).replace(/([a-z])([A-Z])/g, '$1 $2'),
              labels[key] ?? key
            )
          const update = (v: unknown) => on({ ...obj, [key]: v }, key)
          if (typeof value === 'number')
            return (
              <Num
                key={key}
                label={label}
                min={a ? +a : 0}
                max={b ? +b : 10000}
                step={c ? +c : 1}
                value={value}
                on={update}
              />
            )
          if (typeof value === 'boolean') return <Toggle key={key} label={label} value={value} on={update} />
          if (typeof value === 'string')
            return <Field key={key} label={label} value={value} max={a ? +a : 80} on={update} />
          return null
        })}
    </>
  )
}
