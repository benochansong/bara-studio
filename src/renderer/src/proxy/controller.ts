import { useEffect } from 'react'
import { active, type MediaAsset } from '../../../shared/project'
import { recommend } from '../../../shared/proxy/recommend'
import type { CachePrefs, Profile } from '../../../shared/proxy/model'
import { telemetry } from '../performance/telemetry'
import { ko, request, useEngine } from '../components/engine/state'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { program } from '../preview/transport'
import { connect, refreshPlayers, useProxy } from './state'
export function advice(a: MediaAsset, space = Infinity) {
  const { caps, system } = useEngine.getState().state
  return recommend(
    a,
    telemetry.get(a),
    Object.entries(caps.runtime).some(([k, v]) => k.startsWith('decode_') && v === 'supported'),
    system?.free ?? 4096,
    space
  )
}
export async function create(a: MediaAsset, profile = useProxy.getState().settings.profile) {
  const { project, history } = useProjectStore.getState()
  const size = profile.size === 'automatic' ? advice(a).size : profile.size
  return request({
    op: 'proxyCreate',
    profile: { ...profile, size },
    asset: a.id,
    project: project.id,
    session: history.sessionId,
    ko: ko()
  })
}
let config = Promise.resolve()
export function setPrefs(patch: Partial<CachePrefs>, profile?: Partial<Profile>) {
  config = config.then(async () => {
    const p = useProxy.getState().settings
    const r = await request({
      op: 'proxyConfig',
      value: { ...p, ...patch, ...(profile ? { profile: { ...p.profile, ...profile } } : {}) }
    })
    if (!r.proxySettings) return
    useProxy.setState({ settings: r.proxySettings })
    if (p.mode !== r.proxySettings.mode || profile || 'offline' in patch || 'originalPaused' in patch)
      refreshPlayers()
  })
  return config
}
let scanId = 0
export async function scan() {
  const n = ++scanId
  const result = await window.studio?.engine({ op: 'proxyScan' }).catch(() => undefined)
  if (n !== scanId || !result?.proxyLinks) return
  connect(result.proxyLinks, result.proxySettings)
}
export function useProxyEvents() {
  const assets = useProjectStore((s) => s.project.mediaAssets)
  const offline = useProjectStore((s) => s.offline)
  const session = useProjectStore((s) => s.history.sessionId)
  const seq = useProjectStore((s) => active(s.project))
  const completed = useEngine((s) =>
    s.state.jobs
      .filter((j) => j.proxyProfile && j.status === 'completed')
      .map((x) => x.id)
      .join()
  )
  const ready = useEngine((s) => s.state.caps.status === 'ready')
  const auto = useProxy((s) => s.settings.auto)
  const repair = useProxy((s) => s.settings.autoRepair)
  const grading = useWorkspaceStore((s) => s.space === 'grading')
  useEffect(() => {
    if (useProxy.getState().inspect !== grading) {
      useProxy.setState({ inspect: grading })
      if (useProxy.getState().links.size) refreshPlayers()
    }
  }, [grading])
  useEffect(() => {
    useProxy.setState({ links: new Map(), exceptions: new Set(), show: undefined, issue: '' })
  }, [session])
  useEffect(() => {
    void scan()
  }, [session, assets, offline, completed])
  useEffect(
    () =>
      program.use.subscribe((s, prev) => {
        if (s.playing !== prev.playing)
          void window.studio?.engine({ op: 'proxyHold', playing: s.playing }).catch(() => {})
      }),
    []
  )
  useEffect(() => {
    if (!ready || (auto === 'off' && !repair)) return
    const timer = setTimeout(async () => {
      const { links } = useProxy.getState()
      const used =
        auto === 'timeline' ? new Set(seq.tracks.flatMap((t) => t.clips.map((c) => c.assetId))) : null
      for (const a of assets) {
        if (useProjectStore.getState().history.sessionId !== session) return
        const prior = links.get(a.id) ?? []
        if (offline.includes(a.id) || prior.some((x) => x.status === 'ready')) continue
        if (
          (auto !== 'off' && (!used || used.has(a.id)) && advice(a).context.proxyRecommended) ||
          (repair && prior.some((x) => x.status === 'missing' || x.status === 'damaged'))
        ) {
          const result = await create(a)
          if (result.issue) break
        }
      }
    }, 800)
    return () => clearTimeout(timer)
  }, [assets, auto, repair, ready, offline, session, seq, completed])
}
