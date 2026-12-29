import { usePanel } from '../../library/panel'
import { Sounds } from '../../library/Sounds'
import { Panel as AutoPanel } from '../../duck/Panel'
import { useDock } from '../../duck/state'
import { Mixer } from '../../mixer/Mixer'
import { useMixer } from '../../mixer/session'
import { Sources } from '../../audio/Sources'
import { Detail } from '../../audio/Detail'
import { AudioInspector } from '../../audio/Inspector'
import { useProjectStore, useWorkspaceStore } from '../../stores/editor'
import { PanelBoundary } from '../common/PanelBoundary'
import { useLayoutEffect, useRef, useState } from 'react'
import { useLayoutStore, resetLayout } from '../../stores/preferences'

import { useT } from '../../i18n'
import { clamp } from '../../features/time'
import { Monitor } from '../preview/Monitor'
import { HistoryPanel } from '../history/Panel'
import { useHistoryUI } from '../../history/actions'
import { Inspector } from '../inspector/Inspector'
import { Library } from '../media/Library'
import { Timeline } from '../timeline/Timeline'
import { Button } from '../common/UI'

type SizeKey = 'leftWidth' | 'rightWidth' | 'height'
function Split({ name, size, max }: { name: SizeKey; size: number; max: number }) {
  const t = useT()
  const start = useRef(0)
  const vertical = name === 'height'
  const sign = name === 'leftWidth' ? 1 : -1
  return (
    <div
      className={vertical ? 'split row' : 'split'}
      role="separator"
      aria-label={t('resize')}
      data-tip={t('resize')}
      data-testid={name}
      onPointerDown={(e) => {
        start.current = vertical ? e.clientY : e.clientX
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.dataset.size = String(size)
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const scale =
          document.getElementById('studio')!.getBoundingClientRect().width /
          document.getElementById('studio')!.offsetWidth
        const raw =
          Number(e.currentTarget.dataset.size) +
          (sign * ((vertical ? e.clientY : e.clientX) - start.current)) / scale
        useLayoutStore.setState({ [name]: clamp(Math.round(raw), vertical ? 160 : 240, max) })
      }}
      onDoubleClick={() => useLayoutStore.setState({ [name]: vertical ? 280 : 300 })}
    />
  )
}
export function Editor() {
  const audio = useWorkspaceStore((s) => s.space === 'audio')
  const history = useHistoryUI((s) => s.shown)
  const layout = useLayoutStore(),
    t = useT()

  const ref = useRef<HTMLDivElement>(null)
  const [{ w, h }, measure] = useState({ w: 1500, h: 780 })
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([entry]) =>
      measure({ w: entry.contentRect.width, h: entry.contentRect.height })
    )
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [])
  const projectKey = useProjectStore((s) => s.project.id + '/' + s.project.activeSequenceId)
  const auto = useDock((s) => s.open) && audio
  const sounds = usePanel((s) => s.open) && audio && !auto
  useLayoutEffect(() => {
    if (!audio && usePanel.getState().open) usePanel.setState({ open: false })
  }, [audio])
  const mixing = useMixer((s) => s.open) && audio && !sounds && !auto,
    docked = useMixer((s) => s.dock)
  const upper = auto || sounds || mixing || layout.left || layout.right || layout.preview
  const maxHeight = Math.min(1080, Math.max(160, h - 224))
  const height = auto
    ? Math.min(layout.height, Math.max(124, h * 0.28))
    : sounds
      ? Math.min(layout.height, Math.max(130, h * 0.36))
      : Math.min(layout.height, audio ? Math.min(maxHeight, Math.round(h * 0.43)) : maxHeight)
  const available = w - (layout.preview ? 364 : 0) - 8
  const left = Math.min(layout.leftWidth, available - (layout.right ? 240 : 0))
  const right = Math.min(layout.rightWidth, available - (layout.left ? left : 0))
  return (
    <div className="editor" data-audio={audio} ref={ref}>
      <>
        {auto && (
          <PanelBoundary>
            <AutoPanel key={projectKey} />
          </PanelBoundary>
        )}
        {mixing && (
          <PanelBoundary>
            <Mixer />
          </PanelBoundary>
        )}
        {sounds && (
          <PanelBoundary>
            <Sounds />
          </PanelBoundary>
        )}
        {!auto && !sounds && !mixing && upper && (
          <div className="panels">
            {layout.left && (
              <>
                <div style={layout.preview ? { width: left } : { flex: 1 }}>
                  <PanelBoundary>{audio ? <Sources /> : <Library />}</PanelBoundary>
                </div>
                {layout.preview && (
                  <Split
                    name="leftWidth"
                    size={left}
                    max={Math.min(560, available - (layout.right ? right : 0))}
                  />
                )}
              </>
            )}
            {layout.preview && (
              <div style={{ flex: 1 }}>
                <PanelBoundary>{audio ? <Detail /> : <Monitor />}</PanelBoundary>
              </div>
            )}
            {layout.right && (
              <>
                {layout.preview && (
                  <Split
                    name="rightWidth"
                    size={right}
                    max={Math.min(560, available - (layout.left ? left : 0))}
                  />
                )}
                <div style={layout.preview ? { width: right } : { flex: 1 }}>
                  <PanelBoundary>
                    {history ? <HistoryPanel /> : audio ? <AudioInspector /> : <Inspector />}
                  </PanelBoundary>
                </div>
              </>
            )}
          </div>
        )}
        {(auto || sounds || (mixing ? docked : layout.timeline)) && (
          <>
            {upper && <Split name="height" size={height} max={maxHeight} />}
            <div style={upper ? { height, display: 'grid' } : { flex: 1, minHeight: 0, display: 'grid' }}>
              <PanelBoundary>
                <Timeline />
              </PanelBoundary>
            </div>
          </>
        )}
        {!layout.timeline && !upper && (
          <div className="empty">
            <p>{t('noPanels')}</p>
            <Button label="resetLayout" className="primary" onClick={resetLayout} />
          </div>
        )}
      </>
    </div>
  )
}
