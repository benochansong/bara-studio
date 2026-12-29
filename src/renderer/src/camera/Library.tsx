import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, useRef, useEffect } from 'react'
import { Star, LayoutGrid } from 'lucide-react'
import { names, preset, recommended, resizeMotion } from '../../../shared/camera/presets'
import type { Camera } from '../../../shared/camera/model'
import { evaluateCameraAtFrame } from '../../../shared/camera/optics'
import { useProjectStore } from '../stores/editor'
import type { Visual } from '../transform/state'
import { useLabel } from '../components/engine/state'
import { choose, propose, saveSettings, setCamera } from './state'
import { Group, Pick, enough } from './Controls'
import s from './camera.module.css'
function Thumb({ index }: { index: number }) {
  const ref = useRef<HTMLDivElement>(null),
    [visible, set] = useState(false),
    [hover, play] = useState(false)
  const [time, tick] = useState(0.5)
  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => set(e.isIntersecting))
    obs.observe(ref.current!)
    return () => obs.disconnect()
  }, [])
  useEffect(() => {
    if (!visible || !hover) return
    const start = performance.now(),
      timer = setInterval(() => tick(((performance.now() - start) % 1600) / 1600), 40)
    return () => clearInterval(timer)
  }, [hover, visible])
  const cam = visible ? preset(index, 100, { width: 120, height: 64 }, 30, 'thumb', 'dynamic') : undefined
  const k = cam && evaluateCameraAtFrame(cam, hover ? time * 99 : 49, 30)
  return (
    <div ref={ref} onMouseEnter={() => play(true)} onMouseLeave={() => play(false)}>
      {k && (
        <svg viewBox="0 0 120 64" aria-hidden="true">
          <rect
            width="120"
            height="64"
            fill={['#224466', '#393657', '#683747', '#205357'][Math.floor(index / 10)]}
          />
          <g
            transform={
              'translate(60 32) rotate(' +
              k.rotation +
              ') scale(' +
              k.zoom +
              ') translate(' +
              (-k.x - 120 * (k.focus?.x ?? 0.5)) +
              ' ' +
              (-k.y - 64 * (k.focus?.y ?? 0.5)) +
              ')'
            }
          >
            <circle cx="80" cy="22" r="10" fill="#ffd5a4" />
            <path d="M-25 49L20 20L47 40L62 30L145 54V85H-25Z" fill="#8396b5" />
            <path
              d="M-25 36Q20 74 90 36L150 32V90H-25Z"
              fill="#112137"
              transform={'translate(' + -k.x * 1.4 + ' 0) scale(' + (1 + k.z) + ')'}
            />
          </g>
          <path d="M8 15V8H15M105 8H112V15M8 49V56H15M105 56H112V49" stroke="#ffffffaa" fill="none" />
        </svg>
      )}
    </div>
  )
}
function stored(k: string): number[] {
  try {
    return JSON.parse(localStorage.getItem('bara.camera.' + k) ?? '[]').filter(Number.isInteger)
  } catch {
    return []
  }
}
export function reuse(c: Camera, v: Visual, from: Camera) {
  try {
    propose({
      ...resizeMotion(from, v.clip.durationFrames),
      id: v.id,
      layers: c.layers,
      locked: c.locked,
      excluded: c.excluded
    })
    setCamera({ pose: 0 })
  } catch {
    setCamera({ issue: 'cameraInvalid' })
  }
}
export function Library({ v, c }: { v: Visual; c: Camera }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    p = useProjectStore((a) => a.project),
    list = p.cameraPresets ?? []
  const [search, query] = useState(''),
    [group, set] = useState('all'),
    [favorites, fav] = useState(() => stored('favorites')),
    [recent, rec] = useState(() => stored('recent')),
    [name, title] = useState('')
  const update = (key: string, values: number[]) => {
    ;(key === 'favorites' ? fav : rec)(values)
    try {
      localStorage.setItem('bara.camera.' + key, JSON.stringify(values))
    } catch {
      return
    }
  }
  const choices = ['basic', 'cinematic', 'dynamic', 'parallax']
  const indices = (group === 'recent' ? recent : names.map((_, i) => i)).filter(
    (i) =>
      names[i] &&
      names[i].some((n) => n.toLowerCase().includes(search.toLowerCase())) &&
      (group === 'all' ||
        group === 'recent' ||
        (group === 'stars' && favorites.includes(i)) ||
        group === choices[Math.floor(i / 10)])
  )
  const reason = l(...ui55.camera.uiDepthPresetsNeedTwoDistinctVisible)
  return (
    <Group title={l(...ui55.camera.uiMotionPresets) + ' · 40'} icon={<LayoutGrid size={14} />}>
      <input
        placeholder={l(...ui55.camera.uiSearchPresets)}
        value={search}
        onChange={(e) => query(e.target.value)}
      />
      <Pick
        label={l(...ui55.camera.uiCategory)}
        options={['all', ...choices, 'stars', 'recent', 'custom']}
        value={group}
        on={set}
        labels={l(
          'All|Basic|Cinematic|Dynamic|Parallax|Favorites|Recent|Custom',
          '전체|기본|시네마틱|역동적|시차|즐겨찾기|최근 사용|사용자 지정'
        ).split('|')}
      />
      {group === 'custom' ? (
        <>
          {list.map(({ camera, name }, i) => (
            <div key={i} className={s.actions}>
              <button disabled={camera.preset >= 30 && !enough(c)} onClick={() => reuse(c, v, camera)}>
                {name}
              </button>
              <button
                aria-label={uiText55('aRemove')}
                onClick={() => saveSettings({ cameraPresets: list.filter((_, j) => i !== j) })}
              >
                ×
              </button>
            </div>
          ))}
        </>
      ) : (
        <>
          {!enough(c) && <p>{reason}</p>}
          <div className={s.grid}>
            {indices.map((i) => {
              const disabled = i >= 30 && !enough(c),
                star = favorites.includes(i)
              return (
                <article key={i}>
                  <button
                    data-camera-preset={i}
                    disabled={disabled}
                    title={disabled ? reason : l(...ui55.camera.uiSuggestedSeconds) + ' · ' + recommended(i)}
                    aria-pressed={c.preset === i}
                    onClick={() => {
                      choose(v.clip, i, c.intensity)
                      update('recent', [i, ...recent.filter((j) => j !== i)].slice(0, 12))
                    }}
                  >
                    <Thumb index={i} />
                    <span>{l(names[i][0], names[i][1])}</span>
                  </button>
                  <button
                    title={l(...ui55.common.uiFavorite)}
                    onClick={() =>
                      update('favorites', star ? favorites.filter((j) => j !== i) : [...favorites, i])
                    }
                  >
                    <Star size={12} fill={star ? '#f5a623' : 'none'} />
                  </button>
                </article>
              )
            })}
          </div>
        </>
      )}
      <input
        placeholder={l(...ui55.common.uiCustomPresetName)}
        value={name}
        maxLength={160}
        onChange={(e) => title(e.target.value)}
      />
      <button
        disabled={!name.trim() || list.length >= 80}
        onClick={() => {
          if (
            saveSettings({ cameraPresets: [...list, { name: name.trim(), camera: { ...c, layers: [] } }] })
          ) {
            set('custom')
            title('')
            propose(c)
          }
        }}
      >
        {l(...ui55.camera.uiSaveCameraPreset)}
      </button>
    </Group>
  )
}
