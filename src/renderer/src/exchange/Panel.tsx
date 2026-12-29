import { useState, useEffect } from 'react'
import { FolderOpen, Layers, AppWindow, Camera, MonitorCheck } from 'lucide-react'
import type { AppInfo, appOps } from '../../../shared/exchange/model'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { format } from '../i18n/runtime'
import { useCanvasText } from './labels'
import { openLinked, send, choose, useLinks, patch, capture, edit } from './controller'
import { Importer } from './Importer'
import { Links } from './Links'
import './panel.css'
export function LinkNotice() {
  const changes = useLinks((s) => s.changes)
  const dialog = useWorkspaceStore((s) => s.dialog)
  const links = useProjectStore((s) => s.project.canvasLinks)
  const x = useCanvasText()
  const [dismiss, hide] = useState<typeof changes>()
  const link = links?.find(
    (l) => l.handle && l.mode === 'ask' && ['modified', 'conflict'].includes(changes[l.id])
  )
  if (!link || dialog || dismiss === changes) return null
  return (
    <aside className="bx bxNotice" role="status" data-testid="canvas-notice">
      <span>
        {x('SourceChange')} · {link.current.name}
      </span>
      <button
        type="button"
        className="bxPrimary"
        onClick={() => {
          hide(changes)
          openLinked('compare', link.current.assetId)
        }}
      >
        {x('Compare')}
      </button>
      <button type="button" onClick={() => hide(changes)}>
        {x('Keep')}
      </button>
    </aside>
  )
}
import { send as sceneRequest } from '../scene3d/controller'
import { useT } from '../i18n'
export function Applications() {
  return (
    <div className="bxConnections">
      <Settings engine={false} />
      <Settings engine />
    </div>
  )
}
function Settings({ engine }: { engine: boolean }) {
  const t = useT()
  const x = useCanvasText()
  const [info, set] = useState<AppInfo>(),
    [pending, wait] = useState(false)
  async function action(action: (typeof appOps)[number]) {
    wait(true)
    try {
      set((await (engine ? sceneRequest({ op: 'app', action }) : send({ op: 'app', action }))).app)
    } catch {
      set({ state: 'failed' })
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void action('status')
  }, [])
  return (
    <div className={engine ? 'bx bxEngine' : 'bx bxApps'}>
      <h3>
        <AppWindow size={17} />
        {engine ? 'BARA ENGINE' : 'BARA CANVAS'} {info?.version}
      </h3>
      <b role="status">{info ? x(info.state) : x('Wait')}</b>
      <p>{x('FileOnly')}</p>
      <p>{engine ? t('scSupport') : x('Supported')}</p>
      {info?.path && (
        <>
          <p>
            {x('Path')} · {info.path}
          </p>
          <p>
            {x('Last')} · {info.lastLaunch ? format().dateTime(info.lastLaunch) : '—'}
          </p>
        </>
      )}
      {info?.state === 'available' && <p>{x('Ready')}</p>}
      <fieldset disabled={pending} className="bxActions">
        {(['detect', 'locate', 'test', 'launch', 'reconnect', 'disconnect', 'reset'] as const).map((k) => (
          <button
            type="button"
            data-testid={(engine ? 'engine-' : 'canvas-') + k}
            key={k}
            disabled={k === 'launch' && info?.state !== 'available'}
            onClick={() => void action(k)}
          >
            {x(k === 'locate' ? 'Choose' : k.charAt(0).toUpperCase() + k.slice(1))}
          </button>
        ))}
      </fieldset>
    </div>
  )
}
export function LinkedPanel() {
  const x = useCanvasText(),
    s = useLinks()
  const { project: p, path } = useProjectStore()
  const asset = p.mediaAssets.find((a) => a.id === s.asset && a.type === 'image')
  const link = p.canvasLinks?.find((l) => l.id === s.selected)
  const [captions, include] = useState(true)
  const [launch, start] = useState(false),
    [available, set] = useState(false)
  useEffect(() => {
    void send({ op: 'app', action: 'status' })
      .then((r) => set(r.app?.state === 'available'))
      .catch(() => {})
  }, [])
  return (
    <div className="bx" data-testid="canvas-panel">
      <nav className="bxActions">
        <button
          type="button"
          aria-pressed={s.page === 'links'}
          onClick={() => patch({ page: 'links', issue: '', sheet: undefined })}
        >
          <Layers size={15} />
          {x('Panel')} · {p.canvasLinks?.length ?? 0}
        </button>
        <button
          type="button"
          data-testid="canvas-import"
          aria-pressed={s.page === 'import'}
          onClick={() => choose()}
          disabled={s.pending}
        >
          <FolderOpen size={15} />
          {x('Import')}
        </button>
        <button
          type="button"
          aria-pressed={s.page === 'edit'}
          onClick={() => patch({ page: 'edit', issue: '', sheet: undefined })}
        >
          <MonitorCheck size={15} />
          {x('Edit')}
        </button>
        <button
          type="button"
          aria-pressed={s.page === 'frame'}
          onClick={() => patch({ page: 'frame', issue: '', sheet: undefined })}
        >
          <Camera size={15} />
          {x('Frame')}
        </button>
      </nav>
      {!path && <p className="warn">{x('Save')}</p>}
      {s.issue && <p role="alert">{x(s.issue)}</p>}
      {s.saved && (
        <p role="status">
          {x('Saved')} · {s.saved}
        </p>
      )}
      {s.pending && <p role="status">{x('Wait')}</p>}
      <fieldset disabled={s.pending}>
        {(s.page === 'links' || s.page === 'compare' || s.page === 'relink') && <Links />}
        {s.page === 'import' &&
          (s.sheet ? (
            <Importer key={s.sheet.handle + s.sheet.hash} sheet={s.sheet} />
          ) : (
            <button type="button" onClick={() => choose()}>
              {x('Pick')}
            </button>
          ))}
        {(s.page === 'edit' || s.page === 'frame') && (
          <div className="bxApps">
            <h3>{x(s.page === 'edit' ? 'Edit' : 'Frame')}</h3>
            <p>{x('FileOnly')}</p>
            <label>
              <input
                type="checkbox"
                checked={launch}
                onChange={(e) => start(e.target.checked)}
                disabled={!available}
              />
              {x('LaunchEdit')}
            </label>
            {!available && <p>{x('identity')}</p>}
            {s.page === 'frame' ? (
              <>
                <p>
                  {x('Monitor')} · {x(s.monitor)}
                </p>
                <p>{x('CaptureHint')}</p>
                {s.monitor === 'program' && (
                  <label>
                    <input type="checkbox" checked={captions} onChange={(e) => include(e.target.checked)} />
                    {x('Captions')}
                  </label>
                )}
                <button
                  type="button"
                  className="bxPrimary"
                  data-testid="canvas-capture"
                  onClick={() => capture(launch, captions)}
                >
                  {x('Capture')}
                </button>
              </>
            ) : asset ? (
              <>
                <p>{asset.name}</p>
                <div className="bxActions">
                  <button
                    type="button"
                    className="bxPrimary"
                    onClick={() => edit(asset.id, undefined, launch)}
                  >
                    {x('Prepare')}
                  </button>
                  {link?.handle && link.current.assetId === asset.id && (
                    <button
                      type="button"
                      disabled={!available}
                      onClick={() => edit(asset.id, link.handle!, true)}
                    >
                      {x('Original')}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p>{x('Selected')}</p>
            )}
          </div>
        )}
      </fieldset>
    </div>
  )
}
