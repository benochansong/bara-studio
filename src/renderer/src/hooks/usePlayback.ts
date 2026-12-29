import { stopScrub, useAudio } from '../audio/playback'
import { useEffect } from 'react'
import { useLibrary } from '../features/media'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { useLayoutStore, usePreferencesStore } from '../stores/preferences'
import { program, source } from '../preview/transport'
import { frameCache } from '../preview/render'

export function usePlayback() {
  const frameMB = usePreferencesStore((p) => p.frameMB),
    audioMB = usePreferencesStore((p) => p.audioMB)
  useEffect(() => {
    frameCache.resize(frameMB * 1048576)
  }, [frameMB])
  useEffect(() => {
    void window.studio?.audio({ op: 'budget', mb: audioMB })
  }, [audioMB])
  useEffect(() => {
    const pause = () => {
      source.pause()
      program.pause()
    }
    const hide = () => {
      if (document.hidden) pause()
    }
    const active = () => {
      if (
        useLayoutStore.getState().monitorMode === 'single' ||
        useWorkspaceStore.getState().space === 'media'
      )
        (useLibrary.getState().source ? program : source).pause()
    }
    const library = useLibrary.subscribe((s, p) => {
      if (s.source !== p.source) active()
    })
    const layout = useLayoutStore.subscribe(active)
    const projects = useProjectStore.subscribe((s, p) => {
      if (
        s.project.id !== p.project.id ||
        s.project.activeSequenceId !== p.project.activeSequenceId ||
        s.history.sessionId !== p.history.sessionId
      ) {
        stopScrub()
        useAudio.setState({ limit: null })
        void window.studio?.audio({ op: 'reset' })
      }
      if (s.project.mediaAssets === p.project.mediaAssets) return
      const revisions = new Map(s.project.mediaAssets.map((a) => [a.id, a.thumbnailKey]))
      const stale = new Set<string>()
      for (const a of p.project.mediaAssets)
        if (revisions.get(a.id) !== a.thumbnailKey) {
          source.forget(a.id)
          stale.add(a.id)
        }
      frameCache.invalidate(stale)
    })
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', pause)
    return () => {
      library()
      layout()
      projects()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', pause)
      pause()
    }
  }, [])
}
