import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Eye, EyeOff, Lock, Unlock, Trash2, Copy, ArrowUp, ArrowDown } from 'lucide-react'
import { shapes } from '../../../shared/graphics/model'
import { icons } from '../../../shared/graphics/vector'
import { type L, alpha, patterns, effects, blends, correction, make } from '../../../shared/thumbnail/model'
import { group, locked, aligns, align } from '../../../shared/thumbnail/editing'
import { type Studio } from './session'
import { word, message } from './words'
export function Layers({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { l, d, layer: a, sel } = s
  function order(move: number) {
    if (!a || locked(a, d.layers)) return
    const rows = d.layers.slice(),
      i = rows.indexOf(a)
    rows.splice(i, 1)
    rows.splice(Math.max(0, i + move), 0, a)
    s.patch({ layers: rows })
  }
  function link(undo = false) {
    try {
      s.patch({ layers: group(d.layers, sel, undo) })
      s.select([])
    } catch (e) {
      s.error(e)
    }
  }
  return (
    <section className="th-layers">
      <div className="row">
        <strong>
          {l(...ui55.thumbnail.uiLayers)} · {d.layers.length}
        </strong>
        <button aria-label={uiText55('aUp')} onClick={() => order(1)}>
          <ArrowUp />
        </button>
        <button aria-label={uiText55('aDown')} onClick={() => order(-1)}>
          <ArrowDown />
        </button>
        <button aria-label={uiText55('aDuplicate')} onClick={() => s.action('duplicate')}>
          <Copy />
        </button>
        <button aria-label={uiText55('aDelete')} onClick={() => s.action('delete')}>
          <Trash2 />
        </button>
      </div>
      <div className="row">
        <button onClick={() => link()}>{l(...ui55.common.uiGroup)}</button>
        <button onClick={() => link(true)}>{l(...ui55.common.uiUngroup)}</button>
        <button onClick={() => s.select(d.layers.map((x) => x.id))}>{l(...ui55.common.uiAll)}</button>
      </div>
      <select
        aria-label={l(...ui55.thumbnail.uiLayerOperations)}
        value=""
        onChange={(e) => {
          const op = e.target.value
          if (op === 'merge' || op === 'raster') s.raster(op === 'merge')
          else s.patch({ layers: align(d.layers, sel, op as (typeof aligns)[number]) })
        }}
      >
        <option value="" disabled>
          {l(...ui55.thumbnail.uiAlignOrRasterize)}
        </option>
        {aligns.map((v, i) => (
          <option value={v} key={v}>
            {l(
              v,
              [
                '왼쪽',
                '오른쪽',
                '위',
                '아래',
                '가로 중앙',
                '세로 중앙',
                '가로 간격',
                '세로 간격',
                '폭 통일',
                '높이 통일',
                '크기 통일'
              ][i]
            )}
          </option>
        ))}
        <option value="raster">{l(...ui55.thumbnail.uiRasterizeCopy)}</option>
        <option value="merge">{l(...ui55.thumbnail.uiMergeHideOriginals)}</option>
      </select>
      <div className="th-list">
        {d.layers
          .slice()
          .reverse()
          .map((x) => (
            <div className="row" key={x.id}>
              <button onClick={() => s.modify({ visible: !x.visible }, '', x.id)}>
                {x.visible ? <Eye /> : <EyeOff />}
              </button>
              <button
                className="grow"
                aria-pressed={sel.includes(x.id)}
                data-testid="th-row"
                onClick={(e) => {
                  s.select(
                    e.shiftKey
                      ? sel.includes(x.id)
                        ? sel.filter((k) => k !== x.id)
                        : [x.id, ...sel]
                      : [x.id]
                  )
                  s.draw(undefined)
                }}
              >
                {x.parent ? '↳ ' : ''}
                {word(l, x.name)} {x.text.slice(0, 14)}
              </button>
              <button onClick={() => s.modify({ locked: !x.locked }, '', x.id)}>
                {x.locked ? <Lock /> : <Unlock />}
              </button>
            </div>
          ))}
      </div>
    </section>
  )
}
export function Properties({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { l, d, layer: a, modify } = s
  if (!a) return <p>{l(...ui55.thumbnail.uiChooseALayerOrAddA)}</p>
  function num(key: keyof L, ko: string, min = -5, max = 5, step = 0.01) {
    const value = a![key] as number
    return (
      <label key={key}>
        {l(key, ko)}
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          key={a!.id + '-' + key + '-' + value}
          defaultValue={+value.toFixed(4)}
          onBlur={(e) => {
            if (+e.target.value !== +value.toFixed(4)) modify({ [key]: Number(e.target.value) })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </label>
    )
  }
  const pick = (key: keyof L, ko: string, opts: readonly string[]) => (
    <label>
      {l(key, ko)}
      <select
        data-testid={'th-' + key}
        value={String(a[key])}
        onChange={(e) => modify({ [key]: e.target.value })}
      >
        {opts.map((v) => (
          <option key={v} value={v}>
            {word(l, v)}
          </option>
        ))}
      </select>
    </label>
  )
  const ink = (key: keyof L, ko: string) => (
    <label>
      {l(key, ko)}
      <input
        type="color"
        value={String(a[key] || '#152940')}
        onChange={(e) => modify({ [key]: e.target.value }, key)}
      />
    </label>
  )
  return (
    <fieldset disabled={locked(a, d.layers)}>
      <input
        key={a.id}
        defaultValue={word(l, a.name)}
        onBlur={(e) => {
          if (e.target.value !== word(l, a.name)) modify({ name: e.target.value || a.name })
        }}
      />
      {a.type === 'text' && (
        <>
          <textarea
            rows={3}
            maxLength={4000}
            data-testid="th-text"
            value={a.text}
            onChange={(e) => modify({ text: e.target.value }, 'text')}
          />
          {pick('textStyle', '문자 효과', effects)}
          <label>
            {l(...ui55.common.uiFont)}
            <select value={a.font} onChange={(e) => modify({ font: e.target.value })}>
              {[a.font, ...s.fonts.filter((f) => f !== a.font)].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <div className="th-pair">
            {num('fontSize', '크기', 4, 512, 1)}
            {num('weight', '굵기', 100, 900, 100)}
            {num('spacing', '자간', -20, 120, 1)}
            {num('leading', '행간', 0.6, 2, 0.05)}
          </div>
          <label>
            <input type="checkbox" checked={a.autoFit} onChange={() => modify({ autoFit: !a.autoFit })} />
            {l(...ui55.thumbnail.uiFit)}
            <input type="checkbox" checked={a.wrap} onChange={() => modify({ wrap: !a.wrap })} />
            {l(...ui55.thumbnail.uiWrap)}
          </label>
          {pick('align', '정렬', ['left', 'center', 'right'])}
          {pick('vertical', '세로 정렬', ['top', 'middle', 'bottom'])}
          <label>
            {l(...ui55.thumbnail.uiHighlight)}
            <input value={a.highlight} onChange={(e) => modify({ highlight: e.target.value }, 'highlight')} />
          </label>
          {ink('accent', '강조색')}
          {num('depth', '두께', 0, 80, 1)}
          {num('direction', '방향', -360, 360, 1)}
          {num('skew', '기울기', -50, 50, 1)}
          {ink('side', '측면색')}
        </>
      )}
      {a.type === 'shape' && (
        <>
          {pick('shape', '도형', shapes)}
          {pick('pattern', '패턴', patterns)}
          {num('intensity', '강도', 0, 1)}
          {num('radius', '모서리', 0, 1000, 1)}
          <label>
            <input type="checkbox" checked={a.outline} onChange={() => modify({ outline: !a.outline })} />
            {l(...ui55.thumbnail.uiOutlineOnly)}
          </label>
        </>
      )}
      {a.type === 'icon' && (
        <select value={a.icon} onChange={(e) => modify({ icon: +e.target.value })}>
          {icons.map((x, i) => (
            <option key={x} value={i}>
              {l(x, '아이콘 ' + (i + 1))}
            </option>
          ))}
        </select>
      )}
      {a.type === 'image' && (
        <>
          {pick('fit', '맞춤', ['contain', 'cover', 'stretch'])}
          <details>
            <summary>{l(...ui55.thumbnail.uiCropFocus)}</summary>
            {(['x', 'y', 'w', 'h'] as const).map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.01}
                  value={a.crop[k]}
                  onChange={(e) => {
                    const crop = { ...a.crop, [k]: +e.target.value }
                    crop.w = Math.min(crop.w, 1 - crop.x)
                    crop.h = Math.min(crop.h, 1 - crop.y)
                    modify({ crop }, 'crop')
                  }}
                />
              </label>
            ))}
            {(['x', 'y'] as const).map((k) => (
              <label key={k}>
                {l(...ui55.thumbnail.uiFocus)} {k}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={a.focus[k]}
                  onChange={(e) => modify({ focus: { ...a.focus, [k]: +e.target.value } }, 'focus')}
                />
              </label>
            ))}
          </details>
          <button onClick={() => modify({ stroke: '#ffffff', strokeWidth: 9, shadow: 12 })}>
            {l(...ui55.thumbnail.uiWhiteContour)}
          </button>
        </>
      )}
      <div className="th-pair">
        {ink('fill', '채우기')}
        {ink('gradient', '그라데이션')}
        {ink('stroke', '외곽선')}
        {num('strokeWidth', '선 두께', 0, 120, 1)}
        {ink('shade', '음영')}
        {num('shadow', '그림자', 0, 120, 1)}
        {ink('glowColor', '광채색')}
        {num('glow', '광채', 0, 128, 1)}
      </div>
      <details open>
        <summary>{l(...ui55.common.uiTransform)}</summary>
        <div className="th-pair">
          {(['x', 'y'] as const).map((k) => (
            <label key={k}>
              {k} px
              <input
                type="number"
                key={a.id + a[k]}
                defaultValue={Math.round(a[k] * (k === 'x' ? d.width : d.height))}
                onBlur={(e) => modify({ [k]: +e.target.value / (k === 'x' ? d.width : d.height) })}
              />
            </label>
          ))}
        </div>
        <div className="th-pair">
          {num('x', 'X')}
          {num('y', 'Y')}
          {num('w', '폭', 0.001)}
          {num('h', '높이', 0.001)}
          {num('rotation', '회전', -360, 360, 1)}
          {num('scale', '배율', 0.01, 20)}
          {num('opacity', '불투명도', 0, 1, 0.05)}
          {num('blur', '흐림', 0, 64, 1)}
          {num('outline2', '이중선', 0, 100, 1)}
          {ink('ink2', '바깥선')}
        </div>
        {pick('mode', '혼합', blends)}
        <label>
          <input type="checkbox" checked={a.clipBelow} onChange={() => modify({ clipBelow: !a.clipBelow })} />
          {l(...ui55.thumbnail.uiClipToLayerBelow)}
        </label>
        <div className="row">
          {[0.05 + a.w / 2, 0.5, 0.95 - a.w / 2].map((x, i) => (
            <button key={i} onClick={() => modify({ x })}>
              {['←', '↔', '→'][i]}
            </button>
          ))}
          <button aria-label={uiText55('aCenter')} onClick={() => modify({ y: 0.5 })}>
            ↕
          </button>
          {(['x', 'y'] as const).map((axis) => (
            <button key={axis} onClick={() => s.patch({ guides: [...d.guides, { axis, at: a[axis] }] })}>
              ＋{axis}
            </button>
          ))}
          <button onClick={() => s.patch({ guides: [] })}>{l(...ui55.thumbnail.uiClearGuides)}</button>
        </div>
      </details>
    </fieldset>
  )
}
export function Correction({ s }: { s: Studio }) {
  const { l, layer: a } = s
  if (!a) return <p>{l(...ui55.thumbnail.uiSelectALayer)}</p>
  const c = a.correction
  return (
    <>
      {(Object.keys(c) as (keyof typeof c)[]).map((k) => (
        <label key={k}>
          {word(l, k)}
          {typeof c[k] === 'number' ? (
            <input
              type="range"
              min={-1}
              max={1}
              step={0.01}
              value={+c[k]}
              onChange={(e) => s.modify({ correction: { ...c, [k]: +e.target.value } }, k)}
            />
          ) : (
            <input
              type="checkbox"
              checked={!!c[k]}
              onChange={() => s.modify({ correction: { ...c, [k]: !c[k] } })}
            />
          )}
        </label>
      ))}
      <button onClick={() => s.modify({ correction: correction.parse({}) })}>
        {l(...ui55.common.uiReset)}
      </button>
    </>
  )
}
export function Mask({ s }: { s: Studio }) {
  const { l, layer: a } = s
  if (!a) return <p>{l(...ui55.thumbnail.uiSelectALayer)}</p>
  const m = a.alpha
  return (
    <>
      <p>{l(...ui55.thumbnail.uiManualSelectionDrawOnCanvasWand)}</p>
      <div className="row">
        {(['polygon', 'rect', 'ellipse', 'keep', 'erase', 'restore', 'wand', 'key'] as const).map((tool) => (
          <button
            data-testid={'th-' + tool}
            key={tool}
            aria-pressed={s.tool === tool}
            onClick={() => {
              s.draw(s.tool === tool ? undefined : tool)
              s.view('Canvas')
            }}
          >
            {word(l, tool)}
          </button>
        ))}
      </div>
      <label>
        <input type="checkbox" checked={s.remove} onChange={() => s.erase(!s.remove)} />
        {l(...ui55.thumbnail.uiSubtract)}
      </label>
      <label>
        {l(...ui55.thumbnail.uiBrush)}
        <input
          type="range"
          step=".01"
          min=".01"
          max=".5"
          value={s.size}
          onChange={(e) => s.brush(+e.target.value)}
        />
      </label>
      <label>
        {l(...ui55.thumbnail.uiTolerance)}
        <input
          type="range"
          step=".01"
          min="0"
          max="1"
          value={s.tolerance}
          onChange={(e) => s.limit(+e.target.value)}
        />
      </label>
      <label>
        {l(...ui55.common.uiFeather)}
        <input
          type="range"
          min="0"
          max="100"
          value={m.feather}
          onChange={(e) => s.modify({ alpha: { ...m, feather: +e.target.value } }, 'feather')}
        />
      </label>
      <label>
        {l(...ui55.thumbnail.uiExpand)}
        <input
          type="range"
          min="-32"
          max="32"
          value={m.expand}
          onChange={(e) => s.modify({ alpha: { ...m, expand: +e.target.value } }, 'expand')}
        />
      </label>
      <button aria-pressed={m.invert} onClick={() => s.modify({ alpha: { ...m, invert: !m.invert } })}>
        {l(...ui55.common.uiInvert)}
      </button>
      <button aria-pressed={m.holes} onClick={() => s.modify({ alpha: { ...m, holes: !m.holes } })}>
        {l(...ui55.thumbnail.uiFillHoles)}
      </button>
      <button onClick={() => s.modify({ alpha: alpha.parse({}) })}>{l(...ui55.common.uiReset)}</button>
      <p>
        {l(...ui55.thumbnail.uiSteps)} · {m.steps.length}
      </p>
      <button
        onClick={() => {
          s.draw(undefined)
          s.view('Canvas')
        }}
      >
        {l(...ui55.thumbnail.uiFinishEditing)}
      </button>
    </>
  )
}
export function Review({ s }: { s: Studio }) {
  const { l, d, quality: q } = s
  return (
    q && (
      <>
        <h3>
          {word(l, q.status)} · {q.score}/100
        </h3>
        <p>{l(...ui55.thumbnail.uiDesignHeuristicWeightsBelow)}</p>
        {q.scores.map((v, i) => (
          <label key={i}>
            {l(
              ['Readability', 'Subject', 'Contrast', 'Focus', 'Relevance', 'Brand'][i],
              ['가독성', '피사체', '대비', '집중도', '관련성', '브랜드'][i]
            )}{' '}
            · {v}
            <input
              type="number"
              min={0}
              max={100}
              value={d.weights[i]}
              onChange={(e) => s.patch({ weights: d.weights.map((v, j) => (j === i ? +e.target.value : v)) })}
            />
          </label>
        ))}
        {q.findings.map((f, i) => (
          <button
            key={i}
            className="wide"
            onClick={() => {
              if (f.layer) s.select([f.layer])
            }}
          >
            {word(l, f.level)} · {message(l, f.code)}
          </button>
        ))}
        {q.text.map((x) => (
          <p key={x.id}>
            {x.lines.join(' / ')} · {x.size}px · {x.contrast}∶1
            <br />
            {l(...ui55.thumbnail.uiSmallAt)} {x.weak.join(', ') || '—'}
          </p>
        ))}
        <p>{l(...ui55.thumbnail.uiUncheckedFacesSpellingClaimsLicensingGlyph)}</p>
      </>
    )
  )
}
export function Output({ s }: { s: Studio }) {
  const { l, prefs: q, b, d } = s
  const [single, only] = useState(false)
  const [sendTo, launch] = useState(false)
  return (
    <>
      <label>
        <input type="checkbox" checked={sendTo} onChange={(e) => launch(e.target.checked)} />
        {l('Open PNG in BARA CANVAS', 'PNG를 BARA CANVAS에서 열기')}
      </label>
      <button
        disabled={d.width > 3840 || d.width < 32}
        data-testid="th-canvas"
        onClick={() => s.toCanvas(sendTo)}
      >
        {l('Export working copy', '작업 사본 내보내기')} · PNG
      </button>
      <input value={q.name} onChange={(e) => s.pref({ ...q, name: e.target.value })} placeholder={d.name} />
      <select
        data-testid="th-format"
        value={q.format}
        onChange={(e) => s.pref({ ...q, format: e.target.value as typeof q.format })}
      >
        {['png', 'jpeg', 'webp', 'transparent', 'mask', 'svg', 'package', 'comparison'].map((x) => (
          <option key={x} value={x}>
            {word(l, x)}
          </option>
        ))}
      </select>
      <label>
        {l(...ui55.common.uiWidth2)}
        <input
          type="number"
          placeholder={String(d.width)}
          value={q.width ?? ''}
          onChange={(e) => s.pref({ ...q, width: +e.target.value || undefined })}
        />
      </label>
      <label>
        {l(...ui55.common.uiQuality)} · {q.quality}
        <input
          type="range"
          min={1}
          max={100}
          value={q.quality}
          onChange={(e) => s.pref({ ...q, quality: +e.target.value })}
        />
      </label>
      <label>
        {l(...ui55.thumbnail.uiLimitKB)}
        <input
          type="number"
          min={0}
          value={q.targetKB}
          onChange={(e) => s.pref({ ...q, targetKB: +e.target.value })}
        />
      </label>
      {q.format === 'webp' ? (
        <label>
          <input
            type="checkbox"
            checked={q.lossless}
            onChange={() => s.pref({ ...q, lossless: !q.lossless })}
          />
          {l(...ui55.thumbnail.uiLossless)}
        </label>
      ) : (
        <>
          <label>
            {l(...ui55.thumbnail.uiPngCompression)}
            <input
              type="range"
              min={0}
              max={9}
              value={q.compression}
              onChange={(e) => s.pref({ ...q, compression: +e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={q.metadata}
              onChange={() => s.pref({ ...q, metadata: !q.metadata })}
            />
            {l(...ui55.thumbnail.uiPngJPEGTitle96Dpi)}
          </label>
        </>
      )}
      <label>
        {l(...ui55.thumbnail.uiJpegMatte)}
        <input type="color" value={q.matte} onChange={(e) => s.pref({ ...q, matte: e.target.value })} />
      </label>
      <label>
        <input type="checkbox" checked={single || q.format === 'mask'} onChange={() => only(!single)} />
        {l(...ui55.thumbnail.uiSelectedLayerOnly)}
      </label>
      <button
        className="blue wide"
        data-testid="th-export"
        disabled={!s.layer && (single || q.format === 'mask')}
        onClick={() => s.exportFiles([d.id], single || q.format === 'mask' ? s.layer?.id : undefined)}
      >
        {l(...ui55.thumbnail.uiExportCurrent)}
      </button>
      <button disabled={!b.selected.length || single} onClick={() => s.exportFiles(b.selected)}>
        {l(...ui55.common.uiSelected)} · {b.selected.length}
      </button>
      <button disabled={single} onClick={() => s.exportFiles(b.documents.map((x) => x.id))}>
        {l(...ui55.common.uiAll)} · {b.documents.length}
      </button>
      <p>{l(...ui55.thumbnail.uiNewFolderSRGBSVGEmbedsThe)}</p>
    </>
  )
}
export function Tools({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { l, d } = s
  return (
    <div className="row">
      <button
        data-testid="th-addtext"
        onClick={() =>
          s.add(
            make(
              'text',
              {
                text: d.source.title || l(...ui55.common.uiTitle),
                fontSize: 160,
                w: 0.72,
                h: 0.24,
                shadow: 9
              },
              d.brand
            )
          )
        }
      >
        T＋
      </button>
      <button
        aria-label={uiText55('aArrow')}
        data-testid="th-arrow"
        onClick={() => s.add(make('shape', { shape: 'Arrow', strokeWidth: 12, rotation: -15 }, d.brand))}
      >
        ↗
      </button>
      <button
        aria-label={uiText55('aRing')}
        onClick={() => s.add(make('shape', { shape: 'Ring', strokeWidth: 8, h: 0.32 }, d.brand))}
      >
        ◯
      </button>
      <button aria-label={uiText55('aShape')} onClick={() => s.add(make('shape', {}, d.brand))}>
        ◆
      </button>
      <button
        title={l(...ui55.thumbnail.uiFreehandVector)}
        onClick={() => {
          s.add(
            make(
              'shape',
              { name: 'Pen', shape: 'Custom Path', w: 1, h: 1, outline: true, strokeWidth: 7 },
              d.brand
            )
          )
          s.draw('polygon')
          s.view('Canvas')
        }}
      >
        ✎
      </button>
      <button aria-label={uiText55('aIcon')} onClick={() => s.add(make('icon', { outline: true }, d.brand))}>
        ☆
      </button>
    </div>
  )
}
