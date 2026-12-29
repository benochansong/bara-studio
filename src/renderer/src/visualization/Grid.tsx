import { ui55 } from '../i18n/labels'
import { useMemo, useState, useRef } from 'react'
import type { Session } from './session'
import { types, calculations, type Formula } from '../../../shared/visualization/model'
import { delimited } from '../../../shared/visualization/import'
import { fillMissing, numberValue } from '../../../shared/visualization/values'
import { labels } from './labels'
export function Grid({ s }: { s: Session }) {
  const { l, data: d, edit, ko } = s,
    cols = d.columns,
    n = cols.length
  const [pos, pick] = useState([0, 0, 0, 0]),
    [scroll, move] = useState([0, 0]),
    [search, find] = useState(''),
    [to, setTo] = useState('')
  const [width, resize] = useState(146),
    [height, scale] = useState(31),
    [op, calc] = useState<Formula['op']>('Difference'),
    [base, setBase] = useState(0),
    [period, setPeriod] = useState(3)
  const ref = useRef<HTMLDivElement>(null)
  const y = Math.min(Math.max(0, d.rows.length - 1), pos[0]),
    x = Math.min(n - 1, pos[1]),
    lastY = Math.min(d.rows.length - 1, pos[2]),
    lastX = Math.min(n - 1, pos[3]),
    lo = Math.min(y, lastY),
    hi = Math.max(y, lastY),
    a = Math.min(x, lastX),
    b = Math.max(x, lastX)
  const select = (i: number, j: number, shift = false) => pick(shift ? [y, x, i, j] : [i, j, i, j])
  const rows = useMemo(
    () => d.rows.map((r, i) => ({ r, i })).filter(({ r }) => !search || r.some((v) => v.includes(search))),
    [d, search]
  )
  const visible = rows.slice(scroll[0], scroll[0] + 24),
    indices = cols.map((_, i) => i).filter((j) => j === 0 || (j >= scroll[1] && j < scroll[1] + 24))
  const bad = useMemo(() => new Set(s.issues.map((k) => k.row + ':' + k.column)), [s.issues])
  const column = cols[x]
  function row(copy = false) {
    edit((v) => v.rows.splice(y + 1, 0, copy && v.rows[y] ? [...v.rows[y]] : cols.map(() => '')))
    select(Math.min(y + 1, d.rows.length), x)
  }
  function add(duplicate = false, formula?: Formula) {
    edit((v) => {
      const name = formula
        ? labels(formula.op, ko) + ' · ' + column.name
        : duplicate
          ? column.name + ' 2'
          : 'C' + (n + 1)
      const unit = formula
        ? formula.op === 'Points'
          ? '%p'
          : ['Share', 'Percentage', 'Growth', 'Change', 'CAGR'].includes(formula.op)
            ? '%'
            : ['Ratio', 'Rank', 'Index', 'Count'].includes(formula.op)
              ? ''
              : column.unit
        : ''
      v.columns.push(
        duplicate
          ? { ...column, name }
          : { name, unit, nullable: true, type: formula ? 'Decimal' : 'Text', formula }
      )
      for (const r of v.rows) r.push(duplicate ? r[x] : '')
    })
    select(y, n)
  }
  function sort(sign: number) {
    edit((v) =>
      v.rows.sort((a, b) => {
        const av = numberValue(a[x]),
          bv = numberValue(b[x])
        return (
          sign *
          (av === undefined || bv === undefined
            ? a[x].localeCompare(b[x], ko ? 'ko' : 'en', { numeric: true })
            : av - bv)
        )
      })
    )
  }
  function applyToRange(fill: boolean) {
    edit((v) => {
      for (let i = lo; i <= hi; i++)
        for (let j = a; j <= b; j++) if (!cols[j].formula) v.rows[i][j] = fill ? v.rows[lo][j] : ''
    })
  }
  function paste(text: string, i: number, j: number) {
    try {
      const arr = delimited(text, '\t'),
        w = arr.reduce((w, r) => Math.max(w, r.length), 0)
      if (w + j > 128 || arr.length + i > 100000) throw Error()
      edit((v) => {
        while (v.columns.length < w + j)
          v.columns.push({ name: 'C' + (v.columns.length + 1), type: 'Text', nullable: true, unit: '' })
        for (const row of v.rows) while (row.length < v.columns.length) row.push('')
        arr.forEach((r, k) => {
          const row = (v.rows[i + k] ??= v.columns.map(() => ''))
          r.forEach((value, g) => {
            if (!v.columns[g + j].formula) row[g + j] = value
          })
        })
      })
    } catch {
      s.tell(l(...ui55.visualization.uiInvalidSelection))
    }
  }
  const multi = lo !== hi || a !== b
  return (
    <div className="dv-grid">
      <fieldset disabled={s.frozen || s.locked} className="dv-tools">
        <button onClick={() => row()}>+ {l(...ui55.visualization.uiRow)}</button>
        <button onClick={() => add()}>+ {l(...ui55.visualization.uiColumn)}</button>
        <button onClick={() => row(true)}>{l(...ui55.visualization.uiCopyRow)}</button>
        <button onClick={() => add(true)}>{l(...ui55.visualization.uiCopyColumn)}</button>
        <button onClick={() => edit((v) => v.rows.splice(lo, hi - lo + 1))}>
          − {l(...ui55.visualization.uiRows)}
        </button>
        <button
          disabled={n < 2 || x !== n - 1 || s.panels.some((c) => [c.x, ...c.ys].includes(x))}
          onClick={() =>
            edit((v) => {
              v.columns.pop()
              v.rows.forEach((r) => r.pop())
              if (v.primary === x) delete v.primary
            })
          }
        >
          − {l(...ui55.visualization.uiLastColumn)}
        </button>
        <button onClick={() => sort(1)}>A↑</button>
        <button onClick={() => sort(-1)}>Z↓</button>
        <button onClick={() => applyToRange(true)}>{l(...ui55.visualization.uiFill)}</button>
        <input
          value={search}
          placeholder={l(...ui55.visualization.uiFilter)}
          onChange={(e) => {
            find(e.target.value)
            if (ref.current) ref.current.scrollTop = 0
          }}
        />
        <input
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder={l(...ui55.common.uiReplaceWith)}
        />
        <button
          disabled={!search}
          onClick={() =>
            edit((v) =>
              v.rows.forEach((r) =>
                r.forEach((a, j) => {
                  if (!cols[j].formula) r[j] = a.replaceAll(search, () => to)
                })
              )
            )
          }
        >
          {l(...ui55.common.uiReplaceAll)}
        </button>
        <select
          value={column.type}
          onChange={(e) =>
            edit((v) => {
              v.columns[x].type = e.target.value as typeof column.type
              if (v.columns[x].type === 'Percentage' && !v.columns[x].unit) v.columns[x].unit = '%'
            })
          }
        >
          {types.map((t) => (
            <option key={t} value={t}>
              {labels(t, ko)}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={!column.nullable}
            onChange={() => edit((v) => (v.columns[x].nullable = !column.nullable))}
          />
          {l(...ui55.visualization.uiRequired)}
        </label>
        <label>
          <input
            type="checkbox"
            checked={d.primary === x}
            onChange={() => edit((v) => (v.primary = d.primary === x ? undefined : x))}
          />
          {l(...ui55.visualization.uiUnique)}
        </label>
        <input
          placeholder={l(...ui55.common.uiUnit)}
          value={column.unit}
          onChange={(e) => edit((v) => (v.columns[x].unit = e.target.value))}
        />
        <select
          value=""
          onChange={(e) =>
            edit((v) => fillMissing(v, x, e.target.value as Parameters<typeof fillMissing>[2]))
          }
        >
          <option value="">{l(...ui55.visualization.uiMissingValues)}</option>
          {['Keep', 'Exclude', 'Zero', 'Previous', 'Next', 'Linear'].map((v) => (
            <option key={v} value={v}>
              {labels(v, ko)}
            </option>
          ))}
        </select>
        <select value={op} onChange={(e) => calc(e.target.value as Formula['op'])}>
          {calculations.map((q) => (
            <option value={q} key={q}>
              {labels(q, ko)}
            </option>
          ))}
        </select>
        <select
          title={l(...ui55.visualization.uiDenominator)}
          value={base}
          onChange={(e) => setBase(+e.target.value)}
        >
          {cols.map((q, j) => (
            <option value={j} key={j}>
              {q.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          title={l(...ui55.visualization.uiPeriods)}
          min={1}
          value={period}
          onChange={(e) => setPeriod(+e.target.value)}
        />
        <button disabled={period <= 0} onClick={() => add(false, { op, field: x, period, base })}>
          {l(...ui55.visualization.uiCalculate)}
        </button>
        {column.formula && (
          <button
            onClick={() =>
              edit((v) => {
                v.columns[x].formula = { ...column.formula!, op, base, period }
              })
            }
          >
            {l(...ui55.visualization.uiUpdateFormula)}
          </button>
        )}
        <label>
          ↔<input type="range" min="90" max="360" value={width} onChange={(e) => resize(+e.target.value)} />
        </label>
        <label>
          ↕<input type="range" min="26" max="60" value={height} onChange={(e) => scale(+e.target.value)} />
        </label>
      </fieldset>
      <div
        className="dv-scroll"
        ref={ref}
        onScroll={(e) =>
          move([
            Math.max(0, Math.floor(e.currentTarget.scrollTop / height) - 1),
            Math.floor(e.currentTarget.scrollLeft / width)
          ])
        }
        onCopy={(e) => {
          if (multi) {
            e.preventDefault()
            e.clipboardData.setData(
              'text/plain',
              d.rows
                .slice(lo, hi + 1)
                .map((r) => r.slice(a, b + 1).join('\t'))
                .join('\n')
            )
          }
        }}
        onCut={(e) => {
          if (multi) {
            e.preventDefault()
            e.clipboardData.setData(
              'text/plain',
              d.rows
                .slice(lo, hi + 1)
                .map((r) => r.slice(a, b + 1).join('\t'))
                .join('\n')
            )
            applyToRange(false)
          }
        }}
      >
        <div style={{ position: 'relative', height: (rows.length + 1) * height, width: n * width + 52 }}>
          <div className="dv-head" style={{ height }}>
            {indices.map((j) => (
              <input
                aria-label={l(...ui55.visualization.uiHeading) + (j + 1)}
                key={j + cols[j].name}
                disabled={s.frozen}
                style={{ left: j ? 52 + j * width : 52, width, height }}
                defaultValue={cols[j].name}
                onBlur={(e) => {
                  const name = e.target.value.trim()
                  if (name && name !== cols[j].name) edit((v) => (v.columns[j].name = name))
                }}
              />
            ))}
          </div>
          {visible.map(({ r, i }, k) => (
            <div key={i} className="dv-record" style={{ height, top: height * (scroll[0] + k + 1) }}>
              <b style={{ height }}>{i + 1}</b>
              {indices.map((j) => (
                <input
                  data-testid={'dv-cell-' + i + '-' + j}
                  key={j}
                  value={r[j]}
                  readOnly={s.frozen || !!cols[j].formula}
                  className={
                    (bad.has(i + ':' + j) ? 'bad ' : '') +
                    (i >= lo && i <= hi && j >= a && j <= b ? 'selected' : '')
                  }
                  style={{ left: 52 + j * width, width, height }}
                  onPointerDown={(e) => select(i, j, e.shiftKey)}
                  onFocus={(e) => {
                    if (!e.target.matches(':active') && !multi) select(i, j)
                  }}
                  onChange={(e) => edit((v) => (v.rows[i][j] = e.target.value))}
                  onPaste={(e) => {
                    const t = e.clipboardData.getData('text')
                    if (/[\t\r\n]/.test(t)) {
                      e.preventDefault()
                      paste(t, i, j)
                    }
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
