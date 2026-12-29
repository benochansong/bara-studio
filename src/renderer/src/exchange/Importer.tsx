import { useMemo, useState } from 'react'
import { initialTransform, sequenceSettings } from '../../../shared/project'
import { roles, type Sheet, type Role } from '../../../shared/exchange/model'
import { presets, motion, type Preset, type Placement } from '../../../shared/exchange/timeline'
import { evaluateTransform } from '../../../shared/animation/evaluate'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { program } from '../preview/transport'
import { format } from '../i18n/runtime'
import { useCanvasText } from './labels'
import { importSelected } from './controller'
export function Importer({ sheet }: { sheet: Sheet }) {
  const x = useCanvasText()
  const { project, path } = useProjectStore()
  const clip = useSelectionStore((s) => s.clipId)
  const { frameRate, width } = sequenceSettings(project)
  const [ids, set] = useState([
    sheet.parts.find((p) => p.layerId === 'composite')?.layerId ?? sheet.parts[0].layerId
  ])
  const [role, choose] = useState<Role>('overlay'),
    [preset, movement] = useState<Preset>('still')
  const [duration, frames] = useState(Math.round((5 * frameRate.num) / frameRate.den))
  const [place, at] = useState<Placement['placement']>('library'),
    [linked, link] = useState(true)
  const [frame, seek] = useState(0)
  const rows = sheet.parts.filter((p) => ids.includes(p.layerId))
  const previews = useMemo(
    () => sheet.parts.map((_, i) => motion(preset, i, duration)),
    [sheet, preset, duration]
  )
  const item = rows[0] ?? sheet.parts[0]
  const all = sheet.parts.filter((p) => p.layerId !== 'composite' && !p.layerId.startsWith('board:'))
  const animate = place === 'overlay' || place === 'background'
  const toggle = (key: string) => {
    if (key === 'composite' || key.startsWith('board:')) {
      set([key])
      return
    }
    const current = ids.filter((k) => k !== 'composite' && !k.startsWith('board:'))
    set(current.includes(key) ? current.filter((k) => k !== key) : [...current, key])
  }
  return (
    <div className="bxGrid">
      <div className="bxList">
        <b>{sheet.name}</b>
        {all.length > 0 && (
          <button type="button" data-testid="canvas-layers" onClick={() => set(all.map((p) => p.layerId))}>
            {x('Layers')} · {all.length}
          </button>
        )}
        {sheet.parts.map((p) => (
          <label key={p.layerId}>
            <input type="checkbox" checked={ids.includes(p.layerId)} onChange={() => toggle(p.layerId)} />
            <img alt="" src={p.thumb} />
            <span>
              {p.layerId === 'composite' ? x('Flatten') : p.name} {p.locked ? '🔒' : ''}
            </span>
          </label>
        ))}
      </div>
      <div className="bxDetail">
        <div className="bxPreview" style={{ aspectRatio: item.width + '/' + item.height }}>
          {rows.map((p, i) => {
            const t = evaluateTransform(initialTransform, frame, animate ? previews[i] : undefined)
            return (
              <img
                key={p.layerId}
                alt={p.name}
                src={p.thumb}
                style={{
                  opacity: p.visible ? t.opacity / 100 : 0,
                  transform:
                    'translate(' +
                    (100 * t.x) / width +
                    '%,' +
                    (100 * t.y) / sequenceSettings(project).height +
                    '%) scale(' +
                    t.scaleX / 100 +
                    ',' +
                    t.scaleY / 100 +
                    ') rotate(' +
                    t.rotation +
                    'deg)',
                  clipPath: 'inset(' + [t.top, t.right, t.bottom, t.left].map((v) => v + '%').join(' ') + ')',
                  mixBlendMode: p.blend
                }}
              />
            )
          })}
        </div>
        {animate && (
          <input
            type="range"
            min={0}
            max={Math.max(1, duration - 1)}
            aria-label={x('Preview')}
            value={frame}
            onChange={(e) => seek(+e.target.value)}
          />
        )}
        <small>
          {sheet.application} {sheet.appVersion} · {item.width} × {item.height} · {sheet.colorSpace}{' '}
          {item.alpha ? ' · ' + x('Alpha') : ''} · {x('Estimate')}{' '}
          {format().bytes(rows.reduce((n, v) => n + v.width * v.height * 4, 0))}
        </small>
        <small>
          {x('Boards')} · {sheet.parts.filter((v) => v.layerId.startsWith('board:')).length}
        </small>
        <small>{sheet.source}</small>
        {sheet.warning && <p className="warn">{x(sheet.warning)}</p>}
        <label>
          {x('Role')}
          <select data-testid="canvas-role" value={role} onChange={(e) => choose(e.target.value as Role)}>
            {roles.map((v) => (
              <option value={v} key={v}>
                {x(v)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {x('Where')}
          <select
            data-testid="canvas-place"
            value={place}
            onChange={(e) => at(e.target.value as Placement['placement'])}
          >
            {(['library', 'overlay', 'background', 'replace'] as const).map((v) => (
              <option value={v} key={v} disabled={v === 'replace' && (!clip || ids.length !== 1)}>
                {x(v)}
              </option>
            ))}
          </select>
        </label>
        {animate && (
          <>
            <label>
              {x('Duration')}
              <input
                data-testid="canvas-duration"
                type="number"
                min={1}
                max={1000000}
                value={duration}
                onChange={(e) => {
                  frames(+e.target.value)
                  seek(0)
                }}
              />
            </label>
            <label>
              {x('Motion')}
              <select
                data-testid="canvas-preset"
                value={preset}
                onChange={(e) => movement(e.target.value as Preset)}
              >
                {presets.map((v) => (
                  <option key={v} value={v}>
                    {x(
                      v === 'sequence'
                        ? 'sequential'
                        : v === 'character'
                          ? 'entrance'
                          : v === 'background'
                            ? 'zoom'
                            : v
                    )}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <div className="bxActions">
          <label>
            <input type="checkbox" checked={linked} onChange={(e) => link(e.target.checked)} />
            {x('Link')}
          </label>
          <button
            type="button"
            className="bxPrimary"
            data-testid="canvas-commit"
            disabled={
              !ids.length || !path || !Number.isInteger(duration) || duration < 1 || duration > 1000000
            }
            onClick={() =>
              importSelected(sheet, ids, {
                at: program.get().frame,
                role,
                preset,
                duration,
                placement: place,
                clip: clip ?? undefined,
                embedded: !linked
              })
            }
          >
            {x('Add')} · {ids.length}
          </button>
        </div>
      </div>
    </div>
  )
}
