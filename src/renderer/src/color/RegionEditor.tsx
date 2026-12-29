import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { knots, protection, type Region } from '../../../shared/color/mask'
import { useLabel } from '../components/engine/state'
import { Pick, numeric } from './Fields'
import { edit } from './state'
import css from './desk.module.css'
export function RegionEditor({ a }: { a: Region }) {
  const l = useLabel(),
    [index, select] = useState(0)
  const change = (v: Partial<Region>, k?: string) => edit({ mask: { ...a, ...v, reviewed: false } }, k)
  const pts = a.knots ?? knots
  const n = Math.min(index, pts.length - 1)
  return (
    <>
      <Pick
        name={l(...ui55.color.uiMaskEffect)}
        values={['grade', 'mosaic', 'blur', 'cover', 'key', 'cutout'] as const}
        labels={[
          l(...ui55.color.uiColorCorrection),
          l(...ui55.color.uiMosaic),
          l(...ui55.color.uiSelectiveBlur),
          l(...ui55.color.uiOpaqueCover),
          l(...ui55.color.uiChromaKey),
          l(...ui55.color.uiKeepInside)
        ]}
        value={a.operation ?? 'grade'}
        on={(operation) =>
          change({
            operation,
            ...(operation === 'cover'
              ? {
                  kind: a.kind === 'tracking' ? 'tracking' : 'rectangle',
                  opacity: 1,
                  invert: false,
                  feather: 0
                }
              : operation === 'key'
                ? { x: 0.5, y: 0.5, w: 1, h: 1, feather: 0, kind: 'rectangle' }
                : {})
          })
        }
      />
      {a.operation === 'key' && (
        <>
          <label>
            {l(...ui55.color.uiKeyColor)}{' '}
            <input
              type="color"
              value={a.keyColor ?? '#00ff00'}
              onChange={(e) => change({ keyColor: e.target.value })}
            />
          </label>
          {numeric(
            'mask',
            { tolerance: a.tolerance ?? 0.19, softness: a.softness ?? 0.1 },
            { tolerance: 0.19, softness: 0.1 },
            change
          )}
        </>
      )}
      {(a.operation === 'blur' || a.operation === 'mosaic') &&
        numeric('mask', { size: a.size ?? 0.25 }, { size: 0.25 }, change)}
      {!['alpha', 'luma'].includes(a.kind) &&
        numeric('mask', { expansion: a.expansion ?? 0 }, { expansion: 0 }, change, { expansion: [-1, 1] })}
      {a.kind === 'bezier' && (
        <>
          <div className={css.row}>
            <Pick
              name={l(...ui55.color.uiCurvePoint)}
              value={String(n + 1)}
              values={pts.map((_, i) => String(i + 1))}
              on={(i) => select(+i - 1)}
            />
            <button
              disabled={pts.length >= 64}
              onClick={() => {
                const p = pts[n],
                  q = pts[(n + 1) % pts.length],
                  next = [...pts]
                next.splice(n + 1, 0, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, tx: 0, ty: 0 })
                change({ knots: next })
                select(n + 1)
              }}
            >
              {l(...ui55.color.uiInsertPoint)}
            </button>
            <button
              disabled={pts.length <= 3}
              onClick={() => change({ knots: pts.filter((_, i) => i !== n) })}
            >
              {l(...ui55.color.uiDeletePoint)}
            </button>
          </div>
          {numeric(
            'knot',
            pts[n],
            pts[n],
            (p, k) => change({ knots: pts.map((q, i) => (i === n ? p : q)) }, k),
            { tx: [-1, 1], ty: [-1, 1] }
          )}
        </>
      )}
      {protection(a) && (
        <div>
          <p role="status">{l(...ui55.color.uiCheckEveryFrameBeforeExportBlur)}</p>
          {a.kind !== 'tracking' && (
            <button
              aria-pressed={!!a.reviewed}
              onClick={() => edit({ mask: { ...a, reviewed: !a.reviewed } })}
            >
              {l(...ui55.common.uiReviewed)}
            </button>
          )}
        </div>
      )}
    </>
  )
}
