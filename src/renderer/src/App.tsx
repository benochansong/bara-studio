import { ThumbnailWorkspace } from './thumbnail/Workspace'
import { ShortsWorkspace } from './shorts/Workspace'
import { CreatorWorkspace } from './oneclick/Workspace'
import { RhythmWorkspace } from './rhythm/Workspace'
import { RankingWorkspace } from './ranking/Workspace'
import { DataWorkspace } from './visualization/Workspace'
import { Graphics } from './graphics/Workspace'
import { useProxyEvents } from './proxy/controller'
import { useEngineEvents } from './components/engine/state'
import { useEffect, useState } from 'react'
import { Chrome, StatusBar } from './components/layout/Chrome'
import { Consent } from './ai/Consent'
import { Workspaces } from './components/layout/Workspaces'
import { Dialogs } from './components/dialogs/Dialogs'
import { Tooltip } from './components/common/Tooltip'
import { Progress } from './components/media/Import'
import { ProjectEvents } from './components/dialogs/ProjectEvents'
import { handleShortcut } from './features/commands'
import { persistSettings, usePreferencesStore } from './stores/preferences'
import { showError, useWorkspaceStore } from './stores/editor'
import { LinkNotice } from './exchange/Panel'
import { connectLinks } from './exchange/controller'
import { connectLocale } from './i18n/runtime'
import './i18n/region.css'
import { usePlayback } from './hooks/usePlayback'
import { lazy, Suspense } from 'react'
import { useStudio, changed } from './scene3d/controller'
const Studio3D = lazy(() => import('./scene3d/Studio'))
import { Setup } from './desktop/Setup'
export function App() {
  const d3 = useStudio((s) => s.visible)
  useEffect(changed, [])
  const scale = usePreferencesStore((s) => s.scale)
  const full = useWorkspaceStore((s) => s.fullscreenPreview)
  const [limit, set] = useState(() => Math.min(innerWidth / 1024, innerHeight / 600))
  usePlayback()
  useEngineEvents()
  useProxyEvents()
  useEffect(connectLinks, [])
  useEffect(connectLocale, [])
  useEffect(() => {
    const off = persistSettings(() => showError('storageError'))
    const resize = () => set(Math.min(innerWidth / 1024, innerHeight / 600))
    window.addEventListener('resize', resize)
    window.addEventListener('keydown', handleShortcut)
    return () => {
      off()
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', handleShortcut)
    }
  }, [])
  return (
    <>
      <div id="studio" style={{ zoom: Math.min(scale, limit) }}>
        {!full && <Chrome />}
        <Workspaces />
        {!full && <StatusBar />}
        {!full && <LinkNotice />}
        <Dialogs />
        <Consent />
        <ProjectEvents />
        <Setup />
        <Progress />
      </div>
      <Graphics />
      <DataWorkspace />
      <RankingWorkspace />
      <RhythmWorkspace />
      <CreatorWorkspace />
      <ShortsWorkspace />
      <ThumbnailWorkspace />
      {d3 && (
        <Suspense fallback={null}>
          <Studio3D />
        </Suspense>
      )}
      <Tooltip />
    </>
  )
}
