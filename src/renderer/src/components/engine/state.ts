import { session as colorSession } from '../../color/runtime'
import { create } from 'zustand'
import { useEffect } from 'react'
import {
  idle,
  prefs,
  defaultsFor,
  type Operation,
  type EngineState,
  type EngineRequest,
  type EngineReply,
  type Options
} from '../../../../shared/engine'
import { assetUrl } from '../../../../shared/media'
import {
  openDialog,
  useProjectStore as store,
  useSelectionStore,
  useWorkspaceStore
} from '../../stores/editor'
import { usePreferencesStore } from '../../stores/preferences'
import type { Key } from '../../i18n'
export const engineMenus: Partial<Record<Key, Operation>> = {
  engVideo: 'conversion',
  engSound: 'audio',
  engFrame: 'frame',
  engThumb: 'thumbnail',
  engPreview: 'preview',
  engProxy: 'proxy',
  streamInfo: 'probe',
  engCheck: 'verify'
}
export const ko = () => usePreferencesStore.getState().lang === 'ko'
export function useLabel() {
  usePreferencesStore((s) => s.region)
  const lang = usePreferencesStore((s) => s.lang)
  return (en: string, kr: string) => (lang === 'ko' ? kr : en)
}
export const initial: EngineState = {
  jobs: [],
  caps: idle,
  folder: '',
  temp: '',
  prefs: prefs.parse({}),
  cache: {},
  paused: false
}
export const useEngine = create(() => ({
  state: initial,
  asset: '',
  kind: 'conversion' as Operation,
  selected: '',
  issue: '',
  detail: '',
  validation: '',
  version: 0
}))
export function validateProject() {
  useEngine.setState({ validation: crypto.randomUUID() })
  useWorkspaceStore.setState({ space: 'export' })
}
export const useNative = () => useEngine((s) => s.state)
export async function request(
  r: EngineRequest | import('../../../../shared/render').ExportRequest
): Promise<EngineReply> {
  const reply: EngineReply = (await window.studio?.engine(r).catch(() => ({ issue: 'access' }))) ?? {
    issue: 'access'
  }
  useEngine.setState({
    issue: reply.issue ?? '',
    detail: reply.detail ?? '',
    ...(reply.state ? { state: reply.state } : {})
  })
  return reply
}
export function useEngineEvents() {
  useEffect(() => {
    const studio = window.studio
    if (!studio?.onEngine) return
    const off = studio.onEngine((state) => useEngine.setState({ state }))
    const decode = studio.onDecode(
      (id) =>
        new Promise<boolean>((resolve) => {
          const el = document.createElement('video')
          el.muted = true
          el.preload = 'auto'
          const finish = (ok: boolean) => {
            clearTimeout(timer)
            el.onplaying = null
            el.onerror = null
            el.pause()
            el.removeAttribute('src')
            el.load()
            resolve(ok)
          }
          const timer = setTimeout(() => finish(false), 10000)
          el.onplaying = () => finish(el.videoWidth > 0 && el.duration > 0)
          el.onerror = () => finish(false)
          el.src = assetUrl(id, null, 'sample')
          void el.play().catch(() => finish(false))
        })
    )
    const profile = useEngine.subscribe((now, prev) => {
      const { prefs: p } = now.state
      colorSession.layers = p.gpuLayers
      colorSession.budgetMiB = p.previewMB
      if (
        prev.state.prefs.gpuColor !== p.gpuColor ||
        (p.profile51 === 'cpu' && prev.state.prefs.profile51 !== 'cpu')
      ) {
        colorSession.gpu = p.gpuColor
        colorSession.refresh?.()
      }
    })
    window.dispatchEvent(new CustomEvent('studio-start', { detail: 2 }))
    void request({ op: 'state' })
    return () => {
      off()
      profile()
      decode()
    }
  }, [])
}
export const session = () => store.getState().history.sessionId
export function add(kind: Operation, asset: string, settings = defaultsFor(kind), start = true) {
  const { project, history } = store.getState()
  return request({
    op: 'add',
    asset,
    project: project.id,
    session: history.sessionId,
    kind,
    settings,
    start,
    ko: ko()
  })
}
export function converter(kind: Operation = 'conversion', id?: string) {
  const p = store.getState().project
  const a =
    p.mediaAssets.find((a) => a.id === (id ?? useSelectionStore.getState().mediaId)) ?? p.mediaAssets[0]
  useEngine.setState({
    asset: a?.id ?? '',
    kind: a?.type === 'audio' && kind === 'conversion' ? 'audio' : kind,
    issue: ''
  })
  openDialog(kind === 'probe' ? 'streamInfo' : 'mediaConverter')
}
export const ext = (f: string) =>
  f
    .replace(/\.[^.]+$/, '')
    .replace(/[<>:"/\\|?*%]/g, '_')
    .slice(0, 96)
export function make(kind: Operation, name: string, streams?: { v: number; a: number }): Options {
  return {
    ...defaultsFor(kind),
    device: useEngine.getState().state.prefs.device,
    ...streams,
    name: ext(name) + '_' + kind
  }
}
export function sampleFrame(asset: string, time: number, signal: AbortSignal, width = 160, height = 90) {
  return new Promise<string>((resolve, reject) => {
    let id = '',
      settled = false
    const stop = () => {
      unsub()
      clearTimeout(timer)
      if (id) void window.studio?.engine({ op: 'drop', id })
      reject()
    }
    const timer = setTimeout(stop, 20000)
    const update = () => {
      if (!id || settled) return
      const j = useEngine.getState().state.jobs.find((j) => j.id === id)
      if (j?.status === 'completed') {
        settled = true
        clearTimeout(timer)
        unsub()
        resolve(assetUrl(j.id, null, 'sample'))
      } else if (j?.status === 'failed' || j?.status === 'cancelled') stop()
    }
    const unsub = useEngine.subscribe(update)
    signal.addEventListener('abort', stop, { once: true })
    void add('filmstrip', asset, { ...defaultsFor('filmstrip'), width, height, start: time }).then((r) => {
      id = r.id ?? ''
      if (!id || signal.aborted) stop()
      else update()
    })
  })
}
