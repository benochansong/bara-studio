import { useState, useRef } from 'react'
import type { Tools } from './Desk'
import { useT } from '../i18n'
import { render } from './render'
export function Output(p: Tools) {
  const { edit: e, stage, link, tr, update, frame, lock, busy, info, err } = p,
    t = useT()
  const s = stage.b.scene
  const [start, a] = useState(0),
    [end, b] = useState(s.endFrame),
    [width, w] = useState(Math.min(3840, s.resolution.width)),
    [height, h] = useState(Math.min(2160, s.resolution.height))
  const [status, set] = useState(''),
    [paused, pause] = useState(false),
    [replace, toggle] = useState(false)
  const control = useRef({ paused: false, cancel: false })
  async function output(mode: Parameters<typeof render>[6]) {
    if (!link || busy) return
    const c = (control.current = { paused: false, cancel: false })
    set('…')
    pause(false)
    lock(true)
    err('')
    info('')
    try {
      const current = mode === 'image' || mode === 'canvas'
      const file = await render(
        stage,
        link,
        current ? frame : start,
        current ? frame + 1 : end,
        width,
        height,
        mode,
        c,
        (n, total, skipped) => set(n + ' / ' + total + ' · ' + tr('reused', '재사용') + ' ' + skipped),
        replace && mode === 'movie'
      )
      info(file)
      set('')
    } catch (e) {
      set(t('scRetry'))
      if (e instanceof Error && e.message !== 'cancelled') err(e.message)
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <h3>{t('scOutput')}</h3>
      <small>{stage.backend} · WebGL 2 / sRGB</small>
      <fieldset disabled={!link || p.disabled}>
        <select
          value={[1280, 1920, 2560, 3840].find((a) => a === width && height === (a * 9) / 16) ?? 0}
          onChange={(v) => {
            const x = Number(v.target.value)
            if (x) {
              w(x)
              h((x * 9) / 16)
            }
          }}
        >
          <option value="0">{tr('Custom', '사용자 지정')}</option>
          {[1280, 1920, 2560, 3840].map((x) => (
            <option key={x} value={x}>
              {x} × {(x * 9) / 16}
            </option>
          ))}
        </select>
        <label>
          {tr('Size', '크기')}{' '}
          <input type="number" step="2" value={width} onChange={(v) => w(+v.target.value)} /> ×{' '}
          <input type="number" step="2" value={height} onChange={(v) => h(+v.target.value)} />
        </label>
        <label>
          {t('scFrom')}
          <input type="number" value={start} min={0} onChange={(v) => a(Math.max(0, +v.target.value))} />
        </label>
        <label>
          {t('scTo')}
          <input
            type="number"
            data-testid="scene-end"
            max={s.endFrame}
            value={end}
            onChange={(v) => b(Math.min(s.endFrame, +v.target.value))}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={e.transparent}
            onChange={() => update({ ...e, transparent: !e.transparent })}
          />
          {t('scAlpha')}
        </label>
        {!!link?.takes.length && (
          <label>
            <input type="checkbox" checked={replace} onChange={() => toggle(!replace)} />
            {t('scReplace')}
          </label>
        )}
        <button
          data-testid="scene-render"
          className="scPrimary"
          disabled={e.transparent || end <= start || end > s.endFrame}
          onClick={() => output('movie')}
        >
          {t('scRender')} · MP4
        </button>
        <button disabled={end <= start || end > s.endFrame} onClick={() => output('sequence')}>
          {t('scFrames')}
        </button>
        <button data-testid="scene-photo" onClick={() => output('image')}>
          {t('scImage')} · PNG
        </button>
        <button onClick={() => output('canvas')}>{tr('Export for CANVAS', 'CANVAS용 내보내기')}</button>
      </fieldset>
      {!link && <small>{t('scAdd')}</small>}
      {busy && (
        <>
          <button
            data-testid="scene-pause"
            onClick={() => {
              control.current.paused = !paused
              pause(!paused)
            }}
          >
            {paused ? t('scResume') : t('scPause')}
          </button>
          <button data-testid="scene-cancel" onClick={() => (control.current.cancel = true)}>
            {t('scCancel')}
          </button>
        </>
      )}
      <p data-testid="scene-progress">{status}</p>
    </>
  )
}
