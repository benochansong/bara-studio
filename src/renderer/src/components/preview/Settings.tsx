import { sequenceSettings } from '../../../../shared/project'
import { encodeSnapshot } from '../../preview/encode'
import { useState } from 'react'
import { useT, type Key } from '../../i18n'
import { usePreferencesStore, type Preferences } from '../../stores/preferences'
import { openDialog, useProjectStore } from '../../stores/editor'
import {
  activeTransport,
  engines,
  useGuides,
  guides,
  presets,
  useStats,
  views,
  defaults
} from '../../preview/view'
import { scales } from '../../preview/render'
import { speeds, type Loop } from '../../preview/transport'
import { Button, Range } from '../common/UI'
export function Quality() {
  const t = useT(),
    quality = usePreferencesStore((s) => s.quality)
  return (
    <select
      aria-label={t('quality')}
      data-tip={t('previewHint')}
      value={quality}
      onChange={(e) => {
        usePreferencesStore.setState({
          performance: 'custom',
          quality: e.target.value as Preferences['quality']
        })
        e.currentTarget.blur()
      }}
    >
      {(Object.keys(scales) as Preferences['quality'][]).map((k) => (
        <option value={k} key={k}>
          {t(k)}
        </option>
      ))}
    </select>
  )
}
export function Snapshot() {
  const t = useT(),
    p = activeTransport()
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('png'),
    [size, setSize] = useState<'original' | 'projectSize' | 'currentPreview'>(
      p.id === 'source' ? 'original' : 'projectSize'
    )
  const [busy, setBusy] = useState(false),
    [failed, fail] = useState(false)
  async function save() {
    setBusy(true)
    fail(false)
    try {
      const engine = engines.get(p.id)!,
        frame = p.get().frame
      const canvas = engine.capture(size, sequenceSettings(useProjectStore.getState().project))
      const mime = 'image/' + (format === 'jpg' ? 'jpeg' : format)
      const bytes = await encodeSnapshot(canvas, mime)
      const result = await window.studio!.snapshot({
        format,
        frame,
        bytes
      })
      if (result === 'failed') throw Error()
      if (result === 'saved') p.set({ notice: 'snapshotSaved' })
      openDialog(null)
    } catch {
      fail(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="form">
      <label className="field">
        {t('pictureFormat')}
        <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
          <option value="png">PNG</option>
          <option value="jpg">JPEG</option>
          <option value="webp">WebP</option>
        </select>
      </label>
      <label className="field">
        {t('snapshotSize')}
        <select value={size} onChange={(e) => setSize(e.target.value as typeof size)}>
          {p.id === 'source' && <option value="original">{t('original')}</option>}
          <option value="projectSize">{t('projectSize')}</option>
          <option value="currentPreview">{t('currentPreview')}</option>
        </select>
      </label>
      <p>{t('snapshotHint')}</p>
      {failed && <span className="warn">{t('snapshotError')}</span>}
      <div className="actions">
        <Button label="cancel" onClick={() => openDialog(null)} />
        <Button label="save" disabled={busy} className="primary" onClick={save} />
      </div>
    </div>
  )
}
export function MonitorSettings() {
  const p = activeTransport(),
    t = useT(),
    prefs = usePreferencesStore(),
    g = useGuides(),
    set = useGuides.setState,
    stats = useStats((s) => s.shown)
  const speed = p.use((s) => s.speed),
    loop = p.use((s) => s.loop),
    volume = p.use((s) => s.volume)
  const has = p.use((s) => s.inFrame !== null && s.outFrame !== null)
  return (
    <div className="form">
      <label className="field">
        {t('quality')}
        <Quality />
      </label>
      <label className="field">
        {t('speed')}
        <select value={speed} onChange={(e) => p.set({ speed: Number(e.target.value) })}>
          {speeds.map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t('loop')}
        <select value={loop} onChange={(e) => p.loop(e.target.value as Loop)}>
          {(['off', 'entire', 'range'] as const).map((k) => (
            <option disabled={k === 'range' && !has} value={k} key={k}>
              {t(k)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t('volume')} · {volume}%
        <Range label="volume" min={0} max={100} value={volume} onChange={(v) => p.volume(v)} />
      </label>
      <div className="inline">
        <Button label="markIn" onClick={() => p.mark('in')} />
        <Button label="markOut" onClick={() => p.mark('out')} />
        <Button label="clearIO" onClick={() => p.mark('clear')} />
      </div>
      <Button label="resetView" className="secondary" onClick={() => views[p.id].setState(defaults)} />
      {(['pitch', 'drop'] as const).map((k) => (
        <label className="field" key={k}>
          {t(k === 'pitch' ? 'preservePitch' : 'dropFrame')}
          <input
            type="checkbox"
            checked={prefs[k]}
            onChange={() => usePreferencesStore.setState({ [k]: !prefs[k] })}
          />
        </label>
      ))}
      <label className="field">
        {t('playbackStats')}
        <input type="checkbox" checked={stats} onChange={() => useStats.setState({ shown: !stats })} />
      </label>
      <label className="field">
        {t('safePreset')}
        <select
          value={g.preset}
          onChange={(e) => {
            const preset = e.target.value
            const [action, title, right, bottom] = presets[preset as keyof typeof presets] ?? [
              g.action,
              g.title,
              g.right,
              g.bottom
            ]
            set({ preset, action, title, right, bottom, actionSafe: true, titleSafe: true })
          }}
        >
          {(['youtube', 'verticalVideo', 'squareVideo', 'custom'] as const).map((k) => (
            <option key={k} value={k}>
              {t(k)}
            </option>
          ))}
        </select>
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '9px 16px' }}>
        {guides.map((k) => (
          <label key={k} className="field">
            {t(k)}
            <input type="checkbox" checked={g[k]} onChange={() => set({ [k]: !g[k] })} />
          </label>
        ))}
      </div>
      {(
        [
          ['action', 'actionSafe'],
          ['title', 'titleSafe'],
          ['right', 'rightInset'],
          ['bottom', 'bottomInset']
        ] as const
      ).map(([key, label]) => (
        <label className="field" key={key}>
          {t(label)} · {g[key]}%
          <Range
            label={label}
            min={key === 'right' || key === 'bottom' ? 0 : 50}
            max={key === 'right' || key === 'bottom' ? 40 : 100}
            value={g[key]}
            onChange={(n) => set({ [key]: n, preset: 'custom' })}
          />
        </label>
      ))}
      {(['guideColor', 'monitorBg'] as const).map((k) => (
        <label className="field" key={k}>
          {t(k as Key)}
          <input type="color" value={g[k]} onChange={(e) => set({ [k]: e.target.value })} />
        </label>
      ))}
      <p>
        {t('guideHint')} {t('previewHint')}
      </p>
      <Button label="close" className="primary" onClick={() => openDialog(null)} />
    </div>
  )
}
