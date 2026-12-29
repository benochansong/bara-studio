import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useState } from 'react'
import {
  element,
  fx,
  units,
  shapes,
  uid,
  clamp,
  type Layer,
  type Knot,
  type GraphicDataBinding
} from '../../../shared/graphics/model'
import { syncModes, timing } from '../../../shared/graphics/director'
import { tr } from './labels'
import type { Session } from './session'
import { icons } from '../../../shared/graphics/vector'
export function Inspector({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { d, v, l, ko, a, r, change, patch, length } = s
  const [fonts, load] = useState<string[]>([]),
    [word, set] = useState(''),
    [node, pick] = useState(0)
  useEffect(() => {
    window.studio?.titleAssets('fonts').then((f) => {
      if (typeof f === 'object' && 'fonts' in f) load(f.fonts)
    })
  }, [])
  function num(k: keyof Layer, en: string, kr: string, step = 0.01, min = -5, max = 5) {
    return (
      <label key={k}>
        {l(en, kr)}
        <input
          data-testid={'gc-' + k}
          type="number"
          min={min}
          max={max}
          step={step}
          value={+Number(v[k]).toFixed(5)}
          onChange={(e) => patch({ [k]: clamp(+e.target.value, min, max) })}
        />
      </label>
    )
  }
  function menu(k: keyof Layer, en: string, kr: string, values: readonly string[]) {
    return (
      <label>
        {l(en, kr)}
        <select
          data-testid={'gc-layer-' + k}
          value={String(v[k])}
          onChange={(e) => patch({ [k]: e.target.value })}
        >
          {values.map((x) => (
            <option key={x} value={x}>
              {tr(ko, x)}
            </option>
          ))}
        </select>
      </label>
    )
  }
  const point = v.points[node]
  function edit(p: Partial<Knot>) {
    patch({ points: v.points.map((b, i) => (i === node ? { ...b, ...p } : b)) })
  }
  const part = d.dataBindings.find((b) => b.id === v.binding)
  function update(delta: Partial<GraphicDataBinding>) {
    const next: GraphicDataBinding = {
      id: uid(),
      field: 'Value',
      displayFormat: '',
      unit: '',
      precision: 0,
      locale: ko ? 'ko-KR' : 'en-US',
      valueType: 'Decimal',
      animationMode: 'Count',
      missingValuePolicy: 'Review',
      ...part,
      ...delta
    }
    change({
      ...d,
      dataBindings: [...d.dataBindings.filter((b) => b.id !== next.id), next],
      layers: d.layers.map((x) => (x === v ? { ...v, binding: next.id } : x))
    })
  }
  const tracked =
    d.layers.find((x) => x.type === 'line' || x.role === 'target' || x.type === 'lens') ??
    d.layers.find((x) => x.space !== 'screen')
  return (
    <aside className="gc-inspector">
      <h4>
        {l(...ui55.common.uiInspector)} · {tr(ko, v.name)}
      </h4>
      <fieldset disabled={v.locked || s.locked}>
        {v.type === 'text' && (
          <>
            <textarea
              data-testid="gc-text"
              aria-label={l(...ui55.graphics.uiContent)}
              value={v.text}
              onChange={(e) => patch({ text: e.target.value })}
            />
            <label>
              {l(...ui55.common.uiFont)}
              <select value={v.font} onChange={(e) => patch({ font: e.target.value })}>
                {Array.from(new Set([v.font, ...fonts])).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {!!fonts.length && !fonts.includes(v.font) && (
              <p>{l(...ui55.graphics.uiMissingFontMalgunGothicFallback)}</p>
            )}
            <div className="gc-grid">
              {num('fontSize', 'Size', '크기', 1, 4, 512)}
              {num('weight', 'Weight', '두께', 100, 100, 900)}
            </div>
            {menu('align', 'Align', '정렬', ['left', 'center', 'right'])}
            {menu('unit', 'Unit', '단위', units)}
          </>
        )}
        {v.type === 'shape' && menu('shape', 'Shape', '도형', shapes)}
        {v.type === 'icon' && (
          <label>
            {l(...ui55.graphics.uiSymbol)}
            <select value={v.icon} onChange={(e) => patch({ icon: +e.target.value })}>
              {icons.map((k, i) => (
                <option value={i} key={i}>
                  {tr(ko, k)}
                </option>
              ))}
            </select>
          </label>
        )}
        {v.type === 'lens' && num('zoom', 'Magnification', '확대 배율', 0.1, 1, 12)}
        <details open>
          <summary>{l(...ui55.common.uiTransform)}</summary>
          {d.layers.some((l) => l.role === 'panel') &&
            /^g(?:[1-9]|10|10[1-9]|110)$/.test(d.templateId) &&
            d.width >= d.height && (
              <label>
                {l(...ui55.graphics.uiPanelPadding)}
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={d.padding}
                  onChange={(e) => s.padding(+e.target.value)}
                />
              </label>
            )}
          <div className="gc-grid">
            {num('x', 'X', 'X')}
            {num('y', 'Y', 'Y')}
            {num('w', 'Width', '너비', 0.01, 0.001)}
            {num('h', 'Height', '높이', 0.01, 0.001)}
            {num('scale', 'Scale', '배율', 0.01, 0.001, 20)}
            {num('rotation', 'Angle', '회전', 1, -3600, 3600)}
            {(['x', 'y'] as const).map((k) => (
              <label key={k}>
                {l(...ui55.graphics.uiPivot) + ' ' + k}
                <input
                  type="number"
                  value={v.anchor[k]}
                  step=".05"
                  onChange={(e) => patch({ anchor: { ...v.anchor, [k]: +e.target.value } })}
                />
              </label>
            ))}
          </div>
        </details>
        <details open>
          <summary>{l(...ui55.graphics.uiAppearance)}</summary>
          <div className="gc-grid">
            {(['fill', 'stroke'] as const).map((k) => (
              <label key={k}>
                {tr(ko, k)}
                <input type="color" value={v[k]} onChange={(e) => patch({ [k]: e.target.value })} />
              </label>
            ))}
            {num('opacity', 'Alpha', '불투명도', 0.05, 0, 1)}
            {num('strokeWidth', 'Stroke', '선 두께', 1, 0, 1024)}
            {num('radius', 'Radius', '반경', 1, 0, 1024)}
            {num('shadow', 'Shadow', '그림자', 1, 0, 128)}
            {num('blur', 'Blur', '흐림', 1, 0, 64)}
            {num('progress', 'Trim', '진행', 0.01, 0, 1)}
          </div>
          <label>
            {l(...ui55.common.uiGradient)}
            <input
              type="checkbox"
              checked={!!v.gradient}
              onChange={() => patch({ gradient: v.gradient ? undefined : d.brand.accent })}
            />
            {v.gradient && (
              <input type="color" value={v.gradient} onChange={(e) => patch({ gradient: e.target.value })} />
            )}
          </label>
          <label>
            {l(...ui55.graphics.uiOutlineOnly)}
            <input type="checkbox" checked={v.outline} onChange={() => patch({ outline: !v.outline })} />
          </label>
          {menu('space', 'Coordinates', '좌표계', ['screen', 'source', 'subject'])}
          {menu('mask', 'Mask', '마스크', ['None', 'Rectangle', 'Ellipse', 'Left', 'Top'])}
          {menu('blend', 'Blend', '혼합', [
            'source-over',
            'multiply',
            'screen',
            'overlay',
            'lighter',
            'difference'
          ])}
          {menu('alignStroke', 'Stroke alignment', '선 정렬', ['Center', 'Inside', 'Outside'])}
          {menu('cap', 'Line cap', '끝점', ['round', 'square', 'butt'])}
          {menu('join', 'Line join', '꺾임', ['round', 'bevel', 'miter'])}
          <label>
            {l(...ui55.graphics.uiDashPattern)}
            <input
              key={v.id}
              defaultValue={v.dash.join(',')}
              onBlur={(e) => patch({ dash: e.target.value ? e.target.value.split(',').map(Number) : [] })}
            />
          </label>
        </details>
        <details open>
          <summary>{l(...ui55.common.uiAnimation)}</summary>
          {menu('effect', 'Effect', '효과', fx)}
          <div className="gc-grid">
            {num('delay', 'Delay', '지연', 1, 0, length)}
            {num('repeat', 'Copies', '반복', 1, 1, 40)}
            {num('dx', 'ΔX', 'ΔX', 0.01, -2, 2)}
            {num('dy', 'ΔY', 'ΔY', 0.01, -2, 2)}
            {num('stagger', 'Stagger', '시차', 1, 0, length)}
            {num('start', 'Start', '시작', 1, 0, length - 1)}
          </div>
          <label>
            {l(...ui55.common.uiEnd2)}
            <input
              type="number"
              value={Math.min(v.end, length)}
              onChange={(e) => patch({ end: +e.target.value })}
            />
          </label>
        </details>
        {(v.shape === 'Custom Path' || v.effect === 'Path Follow') && (
          <details open>
            <summary>{l(...ui55.graphics.uiPathNodes)}</summary>
            <div className="gc-row">
              <select value={node} onChange={(e) => pick(+e.target.value)}>
                {v.points.map((_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
              <button
                aria-label={uiText55('aAdd')}
                onClick={() => {
                  patch({ points: [...v.points, { x: 0.5, y: 0.5 }] })
                  pick(v.points.length)
                }}
              >
                +
              </button>
              <button
                aria-label={uiText55('aRemove')}
                onClick={() => {
                  patch({ points: v.points.filter((_, i) => i !== node) })
                  pick(0)
                }}
              >
                −
              </button>
              <button
                onClick={() =>
                  patch({
                    points: v.points
                      .slice()
                      .reverse()
                      .map((k) => ({ ...k, in: k.out, out: k.in }))
                  })
                }
              >
                {l(...ui55.graphics.uiReverse)}
              </button>
              <button onClick={() => patch({ closed: !v.closed })}>
                {v.closed ? l(...ui55.common.uiOpen) : l(...ui55.common.uiClose)}
              </button>
            </div>
            {point && (
              <>
                <button
                  onClick={() =>
                    edit(
                      point.out
                        ? { in: undefined, out: undefined }
                        : { in: { x: point.x - 0.2, y: point.y }, out: { x: point.x + 0.2, y: point.y } }
                    )
                  }
                >
                  {point.out ? l(...ui55.graphics.uiCorner) : l(...ui55.graphics.uiCurve)}
                </button>
                {[point, point.in, point.out].map(
                  (p, i) =>
                    p && (
                      <div className="gc-grid" key={i}>
                        {(['x', 'y'] as const).map((k) => (
                          <label key={k}>
                            {['P', 'IN', 'OUT'][i]} {k}
                            <input
                              type="number"
                              step=".02"
                              value={p[k]}
                              onChange={(e) =>
                                edit(
                                  i
                                    ? { [i === 1 ? 'in' : 'out']: { ...p, [k]: +e.target.value } }
                                    : { [k]: +e.target.value }
                                )
                              }
                            />
                          </label>
                        ))}
                      </div>
                    )
                )}
                <button onClick={() => patch({ morph: structuredClone(v.points) })}>
                  {l(...ui55.graphics.uiCaptureMorphTarget)}
                </button>
              </>
            )}
          </details>
        )}
        {v.type === 'text' && (
          <details>
            <summary>{l(...ui55.graphics.uiDataBinding)}</summary>
            {!part ? (
              <button onClick={() => update({})}>{l(...ui55.graphics.uiBindNumber)}</button>
            ) : (
              <>
                {(['field', 'datasetId', 'sourceReferenceId', 'unit'] as const).map((k, i) => (
                  <label key={k}>
                    {l(k, ['필드', '자료 ID', '출처 ID', '단위'][i])}
                    <input
                      value={part[k] ?? ''}
                      onChange={(e) => update({ [k]: e.target.value || undefined })}
                    />
                  </label>
                ))}
                <label>
                  {l(...ui55.common.uiValue)}
                  <input
                    type="number"
                    value={String(part.value ?? '')}
                    onChange={(e) => update({ value: e.target.value === '' ? undefined : +e.target.value })}
                  />
                </label>
                <label>
                  {l(...ui55.graphics.uiDecimals)}
                  <input
                    type="number"
                    value={part.precision}
                    onChange={(e) => update({ precision: +e.target.value })}
                  />
                </label>
                <button onClick={() => patch({ binding: undefined })}>{l(...ui55.common.uiUnlink)}</button>
              </>
            )}
          </details>
        )}
      </fieldset>
      <details open>
        <summary>{l(...ui55.graphics.uiTracking)}</summary>
        {tracked ? (
          <>
            <label>
              {l(...ui55.graphics.uiSpace)}
              <select
                data-testid="gc-space"
                value={tracked.space}
                onChange={(e) =>
                  s.attach(e.target.value as Layer['space'], d.subject ?? r?.c.camera?.direction?.target)
                }
              >
                {['screen', 'source', 'subject'].map((k) => (
                  <option key={k} value={k}>
                    {tr(ko, k)}
                  </option>
                ))}
              </select>
            </label>
            {tracked.space === 'subject' && (
              <label>
                {l(...ui55.graphics.uiSubject)}
                <select value={d.subject ?? ''} onChange={(e) => s.attach('subject', e.target.value)}>
                  <option value="">{l(...ui55.graphics.uiChooseInCameraDirector)}</option>
                  {r?.c.camera?.direction?.subjects.map((x, i) => (
                    <option key={x.id} value={x.id}>
                      {i + 1} · {Math.round(x.confidence * 100)}%
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(['route', 'loss'] as const).map((k, i) => (
              <label key={k}>
                {i ? l(...ui55.graphics.uiOnLoss) : l(...ui55.graphics.uiRoute)}
                <select value={d[k]} onChange={(e) => change({ ...d, [k]: e.target.value })}>
                  {(i
                    ? ['Hold', 'Fade', 'Hide', 'Reacquire', 'Manual']
                    : ['Straight', 'Elbow', 'Curve', 'Double']
                  ).map((v) => (
                    <option value={v} key={v}>
                      {tr(ko, v)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <div className="gc-grid">
              {(['x', 'y'] as const).map((k) => (
                <label key={k}>
                  {l(...ui55.graphics.uiTarget)} {k}
                  <input
                    type="number"
                    step=".01"
                    value={d.target[k]}
                    onChange={(e) => {
                      const target = { ...d.target, [k]: +e.target.value }
                      change({
                        ...d,
                        target,
                        layers: d.layers.map((l) =>
                          l.role === 'target' && !l.locked ? { ...l, ...target } : l
                        )
                      })
                    }}
                  />
                </label>
              ))}
            </div>
          </>
        ) : (
          <button
            onClick={() =>
              s.add([
                element(d.brand, 'line', { role: 'connector', x: v.x, y: v.y, effect: 'Trim Paths' }),
                element(d.brand, 'shape', {
                  role: 'target',
                  ...d.target,
                  w: 0.05,
                  h: 0.09,
                  shape: 'Ring',
                  strokeWidth: 4
                })
              ])
            }
          >
            {l(...ui55.graphics.uiAddConnector)}
          </button>
        )}
      </details>
      <details>
        <summary>{l(...ui55.common.uiNarrationSync)}</summary>
        <input value={word} onChange={(e) => set(e.target.value)} placeholder={l(...ui55.common.uiWord)} />
        <select
          disabled={!r || d.timeLocked}
          value={d.sync}
          onChange={(e) => {
            const sync = e.target.value,
              t = timing(a, r, sync, word, d.startFrame)
            change({ ...d, sync, estimated: t.estimated, startFrame: t.frame, endFrame: t.frame + length })
          }}
        >
          {syncModes.map((k) => (
            <option value={k} key={k}>
              {tr(ko, k)}
            </option>
          ))}
        </select>
        {d.estimated && <span>{l(...ui55.graphics.uiEstimated)}</span>}
        <label>
          {l(...ui55.graphics.uiLockTiming)}
          <input
            type="checkbox"
            checked={d.timeLocked}
            onChange={() => change({ ...d, timeLocked: !d.timeLocked })}
          />
        </label>
      </details>
    </aside>
  )
}
