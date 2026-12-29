import { create } from 'zustand'
import {
  cachePrefs,
  resolvePreview,
  sourceStamp,
  type Link,
  type CachePrefs
} from '../../../shared/proxy/model'
import { assetUrl } from '../../../shared/media'
import type { Layer } from '../preview/provider'
import { program, source } from '../preview/transport'
import { frameCache } from '../preview/render'
type State = {
  settings: CachePrefs
  links: Map<string, Link[]>
  exceptions: Set<string>
  show?: Link
  inspect: boolean
  issue: string
}
export const useProxy = create<State>(() => ({
  settings: cachePrefs.parse({}),
  links: new Map(),
  exceptions: new Set(),
  inspect: false,
  issue: ''
}))
const leases = new Map<object, string[]>()
export function holdEditing(owner: object, keys: string[]) {
  if (!keys.length && !leases.has(owner)) return
  if (keys.length) leases.set(owner, keys)
  else leases.delete(owner)
  void window.studio
    ?.engine({ op: 'proxyHold', keys: [...new Set([...leases.values()].flat())] })
    .catch(() => {})
}
export function refreshPlayers() {
  for (const p of [source, program]) if (p.get().count) p.set({ retry: p.get().retry + 1, error: null })
}
export function connect(links: Link[], settings?: CachePrefs) {
  const map = new Map<string, Link[]>()
  for (const item of links) {
    const group = map.get(item.id) ?? []
    group.push(item)
    map.set(item.id, group)
  }
  const prev = useProxy.getState()
  const changed = new Set([...prev.links.keys(), ...map.keys()])
  for (const k of changed)
    if (JSON.stringify(prev.links.get(k)) === JSON.stringify(map.get(k))) changed.delete(k)
  useProxy.setState({ links: map, ...(settings ? { settings } : {}) })
  if (changed.size) {
    frameCache.invalidate(changed)
    refreshPlayers()
  }
}
export function choose(layer: Layer, missing: boolean, playing: boolean) {
  const { settings, links, exceptions, inspect } = useProxy.getState()
  const a = layer.asset
  let list = links.get(a.id)
  if (list)
    list = list.filter(
      (l) => l.status === 'ready' && l.revision === sourceStamp(a) && (!layer.audioOnly || l.audio)
    )
  const offline = missing || !!list?.some((x) => x.offline)
  let link = list?.findLast((l) => l.size === settings.profile.size) ?? list?.at(-1)
  if (list && list.length > 1 && a.type === 'image') {
    const scale = Math.max(layer.transform?.scaleX ?? 100, layer.transform?.scaleY ?? 100) / 100
    const width = (program.get().width * scale) / Math.max(1, program.get().divisor)
    const sorted = list.slice().sort((a, b) => a.width - b.width)
    link = sorted.find((x) => x.width >= width) ?? sorted.at(-1)
  }
  const precise =
    inspect ||
    exceptions.has(a.id) ||
    !!layer.proxy ||
    !!layer.color ||
    a.type === 'audio' ||
    (layer.audioOnly && !offline)
  const kind = resolvePreview(settings.mode, offline, !!link, playing, settings, precise)
  const proxy = kind === 'proxy' || kind === 'offline' ? link : undefined
  return {
    proxy,
    missing: kind === 'missing',
    url: proxy
      ? assetUrl(a.id, proxy.key, 'editing')
      : assetUrl(
          a.id,
          a.thumbnailKey,
          precise || settings.mode === 'original' || settings.mode === 'inspect' ? 'original' : 'asset'
        )
  }
}
export function damaged(link: Link) {
  const { links } = useProxy.getState()
  const copy = new Map(links)
  copy.set(
    link.id,
    (links.get(link.id) ?? []).map((x) => (x.key === link.key ? { ...x, status: 'damaged' } : x))
  )
  useProxy.setState({ links: copy, issue: 'damaged' })
  refreshPlayers()
}

export function unavailable(ids: string[]) {
  const { settings, links } = useProxy.getState()
  return settings.offline
    ? ids.filter((id) => !links.get(id)?.some((x) => x.offline && x.status === 'ready'))
    : ids
}
