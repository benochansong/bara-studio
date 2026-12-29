import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useState, useRef, useEffect } from 'react'
import { useDesk } from '../research/state'
import { area, type Loaded } from '../../../shared/visualization/import'
import { diff, researchData } from '../../../shared/visualization/director'
import { makeData } from '../../../shared/visualization/values'
import type { Session } from './session'
import type { VisualizationDataset as D } from '../../../shared/visualization/model'
export function Input({ s }: { s: Session }) {
  const { l, data, replaceData, tell, a } = s
  const [file, hold] = useState<{ bytes: Uint8Array; name: string }>(),
    [loaded, set] = useState<Loaded>(),
    [index, which] = useState(0),
    [range, limit] = useState(''),
    [head, header] = useState(true),
    [skip, blank] = useState(true)
  const [encoding, enc] = useState(''),
    [delimiter, delim] = useState(''),
    [path, json] = useState(''),
    [property, geo] = useState('name'),
    [busy, wait] = useState(false)
  const worker = useRef<Worker | null>(null)
  const lib = useDesk((q) => q.lib)
  useEffect(() => () => worker.current?.terminate(), [])
  function cancel() {
    worker.current?.terminate()
    wait(false)
    hold(undefined)
    set(undefined)
    limit('')
  }
  function parse(f = file) {
    if (!f) return
    worker.current?.terminate()
    const w = (worker.current = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' }))
    wait(true)
    hold(f)
    which(0)
    set(undefined)
    tell('')
    const fail = () => {
      wait(false)
      w.terminate()
      tell(l(...ui55.visualization.uiInvalidFileOrLimitExceededCheck))
    }
    w.onerror = fail
    w.onmessage = ({ data: q }: { data: Loaded & { error?: string } }) => {
      if (q.error) return fail()
      wait(false)
      w.terminate()
      set(q)
    }
    w.postMessage({ ...f, encoding, delimiter, path, property })
  }
  async function open() {
    const result = await window.studio!.dataFile({ op: 'open' })
    if (typeof result === 'string') {
      if (result !== 'cancelled') tell(l(...ui55.visualization.uiCannotReadThisFileMax12))
      return
    }
    parse(result)
  }
  const sheet = loaded?.sheets[index]
  let part: ReturnType<typeof area> | undefined
  try {
    if (sheet) part = area(sheet, range, head, skip)
  } catch {
    part = undefined
  }
  function accept(link = false) {
    if (loaded?.geo) {
      s.setPanel({ geo: loaded.geo, kind: 'Map' })
      cancel()
      return
    }
    const d = loaded?.data
      ? structuredClone(loaded.data)
      : part && sheet
        ? makeData(a.p.id, part.header, part.rows, sheet.name, file?.name ?? 'Manual')
        : null
    if (!d) return
    if (link) {
      const changes = diff(data, d)
      if (
        !window.confirm(
          l(...ui55.visualization.uiReplaceDraftSnapshotCheckNarrationAnd) +
            '\n' +
            l(...ui55.visualization.uiRowsChangedRowsCellsColumns) +
            '   ' +
            [changes.rows, changes.changed, changes.cells, changes.columns].join(' / ')
        )
      )
        return
      d.id = data.id
      d.sources = data.sources.map((x) => ({ ...x, status: x.status === 'Sample' ? 'Sample' : 'Unverified' }))
    }
    replaceData(d, !link)
    cancel()
    s.seek(Math.min(s.length - 1, 90))
    s.expand('Table')
  }
  function connect(d: D) {
    replaceData(structuredClone(d), true)
  }
  async function save(format: 'csv' | 'xlsx' | 'json') {
    const res = await window.studio!.dataFile({ op: 'save', format, data })
    if (res !== 'cancelled')
      tell(
        res === 'saved'
          ? l(...ui55.visualization.uiDataSaved)
          : l(...ui55.visualization.uiChooseANewFileXLSXUp)
      )
  }
  return (
    <>
      <h3>{l(...ui55.visualization.uiDataLibrary)}</h3>
      <button className="dv-main" data-testid="dv-import" disabled={busy || s.frozen} onClick={open}>
        {l(...ui55.visualization.uiImportData)}
      </button>
      <small>CSV · TSV · Excel · JSON · GeoJSON</small>
      <details open={!!file && !loaded && !busy}>
        <summary>{l(...ui55.visualization.uiImportSettings)}</summary>
        <select value={encoding} onChange={(e) => enc(e.target.value)}>
          <option value="">{l(...ui55.visualization.uiAutoEncoding)}</option>
          <option value="utf-8">UTF-8</option>
          <option value="euc-kr">CP949 / EUC-KR</option>
        </select>
        <select value={delimiter} onChange={(e) => delim(e.target.value)}>
          <option value="">{l(...ui55.visualization.uiAutoSeparator)}</option>
          <option>,</option>
          <option>;</option>
          <option value={'\t'}>Tab</option>
        </select>
        <label>
          {l(...ui55.visualization.uiJsonPath)}
          <input value={path} onChange={(e) => json(e.target.value)} />
        </label>
        <label>
          {l(...ui55.visualization.uiGeojsonKey)}
          <input value={property} onChange={(e) => geo(e.target.value)} />
        </label>
        {file && <button onClick={() => parse()}>{l(...ui55.visualization.uiReadAgain)}</button>}
      </details>
      {file && (
        <section>
          <b>{file.name}</b>
          <small>
            {format55().number(file.bytes.length)} B · {loaded?.encoding}
          </small>
          {sheet && (
            <>
              <select data-testid="dv-sheet" value={index} onChange={(e) => which(+e.target.value)}>
                {loaded!.sheets.map((x, i) => (
                  <option value={i} key={i}>
                    {x.name}
                  </option>
                ))}
              </select>
              <input placeholder="A1:C40" value={range} onChange={(e) => limit(e.target.value)} />
              <label>
                <input type="checkbox" checked={head} onChange={() => header(!head)} />
                {l(...ui55.visualization.uiUseHeaders)}
              </label>
              <label>
                <input type="checkbox" checked={skip} onChange={() => blank(!skip)} />
                {l(...ui55.visualization.uiSkipBlankRows)}
              </label>
              {sheet.uncached > 0 && (
                <em>
                  {l(...ui55.visualization.uiNoCachedValue)} × {sheet.uncached}
                </em>
              )}
              {part ? (
                <>
                  <b>
                    {part.rows.length} × {part.header.length}
                  </b>
                  <pre>
                    {[part.header, ...part.rows.slice(0, 3)].map((r) => r.slice(0, 5).join('   ')).join('\n')}
                  </pre>
                </>
              ) : (
                <em>{l(...ui55.visualization.uiInvalidRange)}</em>
              )}
            </>
          )}
          {loaded?.geo && (
            <small>
              {loaded.geo.length} {l(...ui55.visualization.uiRegions)}
            </small>
          )}
          {loaded?.data && (
            <b>
              {loaded.data.name} · {loaded.data.rows.length}
            </b>
          )}
          {loaded && (part || loaded.data || loaded.geo) && (
            <div className="dv-row">
              <button className="dv-main" data-testid="dv-accept" onClick={() => accept()}>
                {l(...ui55.visualization.uiUseData)}
              </button>
              {!loaded.geo && <button onClick={() => accept(true)}>{l(...ui55.common.uiReplace)}</button>}
            </div>
          )}
          <button onClick={cancel}>{l(...ui55.common.uiCancel)}</button>
        </section>
      )}
      <button
        disabled={s.frozen}
        onClick={() =>
          connect(
            makeData(
              a.p.id,
              [l(...ui55.visualization.uiCategory), l(...ui55.common.uiValue)],
              [['', '']],
              l(...ui55.visualization.uiNewData)
            )
          )
        }
      >
        {l(...ui55.visualization.uiNewSpreadsheet)}
      </button>
      <textarea
        placeholder={l(...ui55.visualization.uiPasteTabularDataHere)}
        onPaste={(e) => {
          e.preventDefault()
          parse({ name: 'Clipboard.csv', bytes: new TextEncoder().encode(e.clipboardData.getData('text')) })
        }}
      />
      <h3>{l(...ui55.visualization.uiProjectSnapshots)}</h3>
      {s.linked.map((q) => (
        <button key={q.clip.id} onClick={() => connect(q.data)}>
          {q.data.name} · r{q.data.revision}
        </button>
      ))}
      {(a.p.ai?.research?.studies ?? []).flatMap((st) =>
        st.datasets
          .filter((x) => x.approved)
          .map((x) => {
            const grid = lib.get(x.key)?.tables[x.table]
            return (
              <button
                key={st.id + x.key + x.table}
                disabled={!grid}
                onClick={() => {
                  try {
                    if (grid) connect(researchData(st, x.key, x.table, grid))
                  } catch {
                    tell(l(...ui55.visualization.uiCheckSource))
                  }
                }}
              >
                {x.meta.title || x.key}
                {!grid && l(...ui55.visualization.uiLoadInResearch)}
              </button>
            )
          })
      )}
      <h3>{l(...ui55.visualization.uiExportTable)}</h3>
      <div className="dv-row">
        {(['csv', 'xlsx', 'json'] as const).map((f) => (
          <button key={f} onClick={() => save(f)}>
            {f.toUpperCase()}
          </button>
        ))}
      </div>
    </>
  )
}
