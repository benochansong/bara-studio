import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { Writer } from './Writer'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { type Session } from './session'
import { analyze } from '../../../shared/graphics/director'
import { drawGraphic } from '../../../shared/graphics/render'
import { graphic } from '../../../shared/ranking/graphics'
import { reveals, layouts } from '../../../shared/ranking/catalog'
import { fps, type Scene } from '../../../shared/ranking/model'
import { type Scope, snippets } from '../../../shared/ranking/planning'
import { candidates } from '../../../shared/ranking/planning'
import { describe } from './labels'
export function Monitor({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { l, p, r, chapter, scene, ko, t } = s
  const [play, start] = useState(false),
    [at, jump] = useState(0.65),
    [all, toggle] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    rate = fps(r)
  const a = useMemo(() => analyze(p, s.offline), [p, s.offline])
  const d = useMemo(() => {
    if (!scene) return
    const frame = { ...a, format: { ...a.format, width: r.width, height: r.height } }
    return graphic(frame, r, chapter, scene)
  }, [a, chapter, scene, r])
  useEffect(() => {
    if (!play || !scene) return
    const time = performance.now()
    const clock = setInterval(() => {
      const n = (((performance.now() - time) / 1000) * rate) / scene.frames
      jump(Math.min(1, n))
      if (n >= 1) start(false)
    }, 40)
    return () => clearInterval(clock)
  }, [play, scene, rate])
  useEffect(() => {
    const c = canvas.current
    if (!d || !c) return
    const ctx = c.getContext('2d')!,
      n = Math.round((scene.frames - 1) * at)
    ctx.fillStyle = '#0b1423'
    ctx.fillRect(0, 0, c.width, c.height)
    drawGraphic(ctx, d, n, c, scene.start + n, new Map())
  }, [at, d, scene])
  if (!d) return <p>{l(...ui55.ranking.uiStartProductionToReviewYourScript)}</p>
  const n = Math.round(at * (scene.frames - 1))
  return (
    <>
      <div className="rk-stage">
        <canvas data-testid="rk-preview" ref={canvas} width={d.width} height={d.height} />
      </div>
      <div className="rk-line">
        <button
          data-testid="rk-play"
          onClick={() => {
            if (!play) jump(0)
            start(!play)
          }}
        >
          {play ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={at}
          onChange={(e) => {
            start(false)
            jump(+e.target.value)
          }}
        />
        <small>
          {n + scene.start} f · {((scene.start + n) / rate).toFixed(1)} s
        </small>
      </div>
      <small>{l(...ui55.ranking.uiGraphicsPreviewFullCompositeOnThe)}</small>
      <div className="rk-wrap">
        {chapter.scenes.map((v) => (
          <button key={v.id} aria-pressed={v === scene} onClick={() => s.pick(chapter.id, v.id)}>
            {t(v.kind)} · {(v.frames / rate).toFixed(1)} s
          </button>
        ))}
      </div>
      <div className="rk-line">
        <button disabled={s.busy || chapter.locked || scene.locked} onClick={() => s.arrange(0)}>
          ＋ {t('Card')}
        </button>
        {scene.kind !== 'Reveal' && (
          <>
            <button aria-label={uiText55('aPrevious')} disabled={s.busy} onClick={() => s.arrange(-1)}>
              ←
            </button>
            <button aria-label={uiText55('aNext')} disabled={s.busy} onClick={() => s.arrange(1)}>
              →
            </button>
            <button disabled={s.busy || chapter.scenes.length === 1} onClick={() => s.arrange(2)}>
              {l(...ui55.ranking.uiDeleteScene)}
            </button>
          </>
        )}
        <button onClick={() => toggle(!all)}>
          {all ? l(...ui55.common.uiScene) : l(...ui55.ranking.uiFullScript)}
        </button>
        {scene.voice && <small>A1 · {(scene.voiceFrames / rate).toFixed(2)} s</small>}
        {scene.media && <small>V1 · {p.mediaAssets.find((a) => a.id === scene.media)?.name}</small>}
      </div>
      {all ? (
        <textarea rows={12} readOnly value={snippets(r)} />
      ) : (
        <fieldset disabled={scene.locked || chapter.locked || s.busy}>
          <Writer s={s} />
          {(['script', 'spoken', 'caption', 'translation', 'heading', 'text', 'prompt'] as const).map(
            (key, j) => (
              <label key={key}>
                {l(
                  key,
                  ['대본', '발음', '자막', '번역 자막', '화면 제목', '화면 문구', '이미지 프롬프트'][j]
                )}
                <textarea
                  data-testid={'rk-' + key}
                  value={scene[key]}
                  onChange={(e) => s.edit({ [key]: e.target.value })}
                />
              </label>
            )
          )}
          <label>
            {l(...ui55.common.uiTransition)}
            <select
              value={scene.transition}
              onChange={(e) => s.edit({ transition: e.target.value as Scene['transition'] })}
            >
              {['Cut', 'Fade', 'Slide', 'Scale'].map((k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Camera')}
            <input
              type="number"
              min="-1"
              max="39"
              value={scene.camera}
              onChange={(e) => s.edit({ camera: +e.target.value })}
            />
          </label>
          <label>
            {l(...ui55.common.uiSeconds)}
            <input
              type="number"
              min="0"
              value={scene.seconds}
              onChange={(e) => s.edit({ seconds: +e.target.value })}
            />
          </label>
          {scene.kind === 'Reveal' && (
            <label>
              {t('Reveal')}
              <select
                value={scene.reveal}
                onChange={(e) => {
                  s.edit({ reveal: +e.target.value })
                  jump(0)
                  start(true)
                }}
              >
                {reveals.map((x, k) => (
                  <option key={x.id} value={k}>
                    {ko ? x.ko : x.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t('Voice')}
            <select
              value={scene.voice ?? ''}
              onChange={(e) => s.edit({ voice: e.target.value || undefined, voiceKey: undefined })}
            >
              <option value="">{t('None')}</option>
              {p.mediaAssets
                .filter((a) => a.type === 'audio')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t('Media')}
            <select
              value={scene.media ?? ''}
              onChange={(e) => s.edit({ media: e.target.value || undefined })}
            >
              <option value="">{t('Graphic')}</option>
              {p.mediaAssets
                .filter((a) => r.allowed.includes(a.id) && ['image', 'video'].includes(a.type))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
        </fieldset>
      )}
      <label>
        <input
          type="checkbox"
          disabled={s.busy}
          checked={scene.locked}
          onChange={(e) => s.edit({ locked: e.target.checked })}
        />
        {l(...ui55.ranking.uiLockScene)}
      </label>
    </>
  )
}
export function Review({ s }: { s: Session }) {
  const { l, r, ko, t, item, update, row, result } = s
  const rank = result.ranked.find((i) => i.id === item?.id)
  return (
    <>
      <h3>{l(...ui55.common.uiRegenerate3)}</h3>
      <div className="rk-wrap">
        {(
          [
            'Selected',
            'Script',
            'Voice',
            'Media',
            'Graphics',
            'Charts',
            'Camera',
            'Transition',
            'Intro',
            'Summary',
            'Timing'
          ] as Scope[]
        ).map((scope) => (
          <button key={scope} data-testid={'rk-regen-' + scope} onClick={() => void s.run(scope)}>
            {t(scope)}
          </button>
        ))}
      </div>
      {item && (
        <>
          <label>
            {l(...ui55.ranking.uiLayout)}
            <select value={item.layout ?? r.layout} onChange={(e) => row({ layout: +e.target.value })}>
              {layouts.map((pair, j) => (
                <option key={j} value={j}>
                  {pair[+ko]}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() =>
              update({
                items: r.items.map((i) =>
                  i.locked ? i : { ...i, layout: item.layout ?? r.layout, reveal: item.reveal ?? r.reveal }
                )
              })
            }
          >
            {l(...ui55.ranking.uiCopyDesignToUnlockedEntries)}
          </button>
          {rank &&
            candidates(r, rank, s.p.mediaAssets, s.offline)
              .slice(0, 3)
              .map((m) => (
                <small key={m.id}>
                  {s.p.mediaAssets.find((a) => a.id === m.id)?.name} · {m.score} · {m.matches.join(' / ')}
                </small>
              ))}
        </>
      )}
    </>
  )
}
export function Issues({ s }: { s: Session }) {
  const { warnings, l, t, ko } = s
  return (
    <details open>
      <summary>
        {l(...ui55.ranking.uiChecks)} · {warnings.length}
      </summary>
      {warnings.map((w, j) => (
        <button
          key={j}
          className={'rk-check ' + w.level}
          onClick={() => {
            const c = s.r.chapters.find((c) => c.scenes.some((x) => x.id === w.scene))
            if (w.item || c) s.pick(w.item ?? c!.id, w.scene)
            if (w.code === 'weights') s.go(3)
            if (w.code === 'short') s.go(1)
          }}
        >
          {t(w.level)} · {describe(w.code, ko)} {w.detail}
        </button>
      ))}
    </details>
  )
}
