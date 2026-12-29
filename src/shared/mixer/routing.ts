import { source, target } from '../duck/model'
import { dependencies, enhance } from '../duck/runtime'
import { latency, autoKeys, tail as fxTail } from '../fx/model'
import { limits, type Board, type Channel } from './schema'
const unique = (ids: string[]) => {
  if (new Set(ids).size !== ids.length) throw Error('duplicate')
}
export type Graph = ReturnType<typeof compile>
export function compile(b: Board) {
  if (b.channels.reduce((sum, c) => sum + c.inserts.filter((f) => f.type === 'delay').length, 0) > 128)
    throw Error('depth')
  const nodes = new Map(b.channels.map((c) => [c.id, c]))
  if (nodes.size !== b.channels.length) throw Error('duplicate')
  if (nodes.get('MASTER')?.type !== 'master' || b.channels.filter((c) => c.type === 'master').length !== 1)
    throw Error('master')
  if (b.channels.filter((c) => c.type !== 'track').length > 65) throw Error('depth')
  const edges = new Map<string, string[]>(),
    incoming = new Map<string, string[]>()
  for (const c of b.channels) {
    const main = c.type === 'master'
    if (main ? c.output !== null || c.sends.length || !c.enabled || c.solo : !c.output) throw Error('master')
    const targets = c.output ? [c.output, ...c.sends.map((s) => s.target)] : []
    unique(targets)
    unique(c.sends.map((s) => String(s.slot)))
    unique(c.lanes.map((l) => l.path))
    unique([...c.sends, ...c.inserts].map((x) => x.id))
    for (const f of c.inserts) {
      const [lo, hi] = limits('fx/' + f.id, c)
      if (f.value < lo || f.value > hi || !Number.isFinite(f.value)) throw Error('effect')
    }
    for (const l of c.lanes) {
      if (
        (l.path.startsWith('send/') && !c.sends.some((s) => 'send/' + s.id === l.path)) ||
        (l.path.startsWith('fx/') &&
          !c.inserts.some(
            (f) => 'fx/' + f.id === l.path || autoKeys(f).some((k) => 'fx/' + f.id + ':' + k === l.path)
          ))
      )
        throw Error('missing')
      const [lo, hi] = limits(l.path, c)
      if (l.points.some((p) => p.valueDb < lo || p.valueDb > hi)) throw Error('range')
    }
    edges.set(c.id, targets)
    for (const target of targets) {
      if (!nodes.has(target) || nodes.get(target)?.type === 'track') throw Error('missing')
      const list = incoming.get(target) ?? []
      list.push(c.id)
      incoming.set(target, list)
    }
  }
  unique(b.groups.map((g) => g.id))
  for (const g of b.groups) {
    unique(g.members)
    if (g.members.some((x) => !nodes.has(x))) throw Error('missing')
  }
  for (const x of b.sidechains)
    if (x.source === x.target || !nodes.has(x.source) || !nodes.has(x.target)) throw Error('missing')
  const control = new Map<string, string[]>()
  const p = b.autoMix
  if (p?.config.enabled) {
    const roles = p.config.roles
    for (const r of roles) {
      if (r.id === '@estimate' && p.config.mode === 'offline') continue
      if ((r.kind !== 'off' || r.trim) && (!nodes.has(r.id) || r.id === 'MASTER')) throw Error('missing')
      for (const k of p.config.mode === 'internal'
        ? dependencies(p, r.id)
        : p.duckingRelationships
            .filter((l) => l.target === r.id && l.source !== '@estimate')
            .map((l) => l.source))
        if (k !== r.id) control.set(k, [...(control.get(k) ?? []), r.id])
    }
    unique(p.generatedEnvelopes.map((e) => e.targetTrackId))
    unique(p.duckingRelationships.map((l) => JSON.stringify([l.source, l.target])))
    const targets = new Set(roles.filter(target).map((r) => r.id))
    for (const l of p.duckingRelationships)
      if (!roles.some((r) => r.id === l.source && source(r)) || !targets.has(l.target)) throw Error('missing')
    for (const id of targets) {
      if (
        nodes.get(id)?.lanes.some((l) => l.path === 'duck') &&
        (p.config.mode === 'external' ||
          p.config.mode === 'internal' ||
          p.generatedEnvelopes.some((e) => e.enabled && e.targetTrackId === id))
      )
        throw Error('duplicate')
      const seen = new Set<string>(),
        pending = [...(edges.get(id) ?? [])]
      while (pending.length) {
        const k = pending.pop()!
        if (seen.has(k)) continue
        seen.add(k)
        if (targets.has(k) || p.duckingRelationships.some((l) => l.target === id && l.source === k))
          throw Error('duplicate')
        pending.push(...(edges.get(k) ?? []))
      }
    }
  }
  const seen = new Set<string>(),
    pending = new Set<string>(),
    order: string[] = [],
    depth = new Map<string, number>()
  function visit(id: string): number {
    if (pending.has(id)) throw Error('cycle')
    if (seen.has(id)) return depth.get(id)!
    pending.add(id)
    const d = 1 + Math.max(0, ...edges.get(id)!.map(visit), ...(control.get(id) ?? []).map(visit))
    if (d > 16) throw Error('depth')
    pending.delete(id)
    seen.add(id)
    depth.set(id, d)
    order.push(id)
    return d
  }
  for (const c of b.channels) visit(c.id)
  order.reverse()
  return { order, nodes, edges, incoming }
}
export function processingGraph(b: Board) {
  const graph = compile(b)
  const p = b.autoMix
  if (p?.config.enabled && !b.bypass) for (const c of b.channels) graph.nodes.set(c.id, enhance(c, p))
  return graph
}
export function soloPolicy(g: Graph, ignore = false) {
  const solos = [...g.nodes.values()].filter((c) => c.solo && c.enabled)
  if (!solos.length || ignore) return { allows: () => true, edge: () => true }
  const up = new Set<string>(),
    down = new Set<string>()
  const walk = (id: string, set: Set<string>, map: Map<string, string[]>) => {
    if (set.has(id)) return
    set.add(id)
    for (const n of map.get(id) ?? []) walk(n, set, map)
  }
  for (const c of solos) {
    walk(c.id, up, g.incoming)
    walk(c.id, down, g.edges)
  }
  for (const c of g.nodes.values()) if (c.soloSafe) walk(c.id, down, g.edges)
  return {
    allows: (id?: string) => !!id && (up.has(id) || down.has(id)),
    edge: (src?: string, dst?: string) => !!src && !!dst && (down.has(src) || up.has(dst))
  }
}
export function latencyPlan(
  g: Graph,
  reported: (c: Channel) => number = (c) =>
    c.bypass ? 0 : c.inserts.reduce((n, f) => n + latency(f, 48000), 0),
  adjust?: (id: string, base: number, end: Map<string, number>) => number
) {
  const end = new Map<string, number>(),
    compensation = new Map<string, number>()
  for (const id of g.order) {
    const inputs = g.incoming.get(id) ?? [],
      base = Math.max(0, ...inputs.map((i) => end.get(i)!))
    for (const from of inputs) compensation.set(JSON.stringify([from, id]), base - end.get(from)!)
    const delay = reported(g.nodes.get(id)!)
    if (!Number.isSafeInteger(delay) || delay < 0) throw Error('range')
    end.set(id, adjust?.(id, base + delay, end) ?? base + delay)
  }
  return { total: end.get('MASTER')!, compensation, end }
}
export function tailSamples(g: Graph, hz: number) {
  const tail = new Map<string, number>()
  for (const id of g.order) {
    const c = g.nodes.get(id)!
    const n =
      c.inserts.reduce((sum, f) => {
        if (c.bypass || !f.enabled || f.bypass) return sum
        if (f.type !== 'delay') return sum + fxTail(f, hz)
        const max =
          c.lanes
            .find((l) => l.path === 'fx/' + f.id)
            ?.points.reduce((m, p) => Math.max(m, p.valueDb), f.value) ?? f.value
        return sum + Math.round((max * hz) / 1000)
      }, 0) + Math.max(0, ...(g.incoming.get(id) ?? []).map((x) => tail.get(x)!))
    if (n > 32 * hz) throw Error('tail')
    tail.set(id, n)
  }
  return tail.get('MASTER') ?? 0
}
