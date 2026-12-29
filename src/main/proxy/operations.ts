import { dialog, shell } from 'electron'
import { options, done, type EngineReply, type Job } from '../../shared/engine'
import type { SmartRequest } from '../../shared/proxy/model'
import type { Engine } from '../engine/service'
import { Fault } from '../engine/runner'
import type { Context } from '../engine/process'
export async function proxyOperation(engine: Engine, r: SmartRequest): Promise<EngineReply> {
  const { media, queue, proxies: lib } = engine
  if (!lib) throw new Fault('access', 'Proxy cache unavailable')
  const refs = () => media.proxyRefs()
  switch (r.op) {
    case 'proxyHold':
      if (r.keys) lib.inUse = new Set(r.keys)
      if (r.playing === undefined) return {}
      queue.holdProxies = r.playing && lib.settings.pausePlayback
      if (!queue.holdProxies) queue.pump()
      return {}
    case 'proxyCreate': {
      const generation = media.generation
      const { asset, revision } = await media.source(r.asset)
      if (generation !== media.generation) throw new Fault('expired')
      if (!['video', 'image'].includes(asset.type)) throw new Fault('unsupported')
      if (asset.type === 'video' && (!engine.caps.ffmpeg || engine.testing || engine.checking))
        throw new Fault('missing')
      const prev = queue.jobs.find(
        (j) =>
          j.asset === asset.id &&
          j.revision === revision &&
          JSON.stringify(j.proxyProfile) === JSON.stringify(r.profile) &&
          !done(j.status) &&
          engine.tickets.get(j.id)?.generation === generation
      )
      if (prev) return { id: prev.id }
      if (queue.jobs.length >= 300) engine.prune()
      if (queue.jobs.length >= 300) throw new Fault('busy')
      const j = queue.enqueue(
        {
          op: 'add',
          kind: 'proxy',
          project: r.project,
          session: r.session,
          asset: r.asset,
          ko: r.ko,
          start: false,
          settings: options.parse({ name: 'Editing proxy' })
        },
        asset.originalName,
        revision
      )
      j.proxyProfile = r.profile
      engine.tickets.set(j.id, { generation, folder: '', ko: r.ko })
      j.status = 'queued'
      queue.pump()
      return { id: j.id, state: engine.state() }
    }
    case 'proxyScan':
      return { proxySettings: lib.settings, proxyLinks: await lib.links(refs()) }
    case 'proxyConfig':
      await lib.configure(r.value)
      if (!lib.settings.pausePlayback) {
        queue.holdProxies = false
        queue.pump()
      }
      return { proxySettings: lib.settings }
    case 'proxyCache':
      if (r.action === 'open') {
        if (await shell.openPath(lib.directory)) throw new Fault('access')
      }
      if (r.action === 'move') {
        if (queue.running.size) throw new Fault('busy')
        const pick = await dialog.showOpenDialog(engine.win, { properties: ['openDirectory'] })
        if (!pick.canceled && pick.filePaths[0]) await lib.serial(() => lib.relocate(pick.filePaths[0]))
      }
      if (r.action === 'verify')
        return { proxyLinks: await lib.links(refs(), true), proxyInfo: await lib.dashboard() }
      break
    case 'proxyDelete':
      if (queue.running.size) throw new Fault('busy')
      await lib.serial(async () => {
        await lib.links(refs())
        await lib.cleanup(r.keys)
      })
      return { proxyLinks: await lib.links(refs()), proxyInfo: await lib.dashboard() }
    case 'proxyPin':
      await lib.serial(() => lib.pin(r.key, r.value))
      break
  }
  return { proxyInfo: await lib.dashboard() }
}
export async function proxyWork(
  engine: Engine,
  j: Job,
  ctx: Context,
  signal: AbortSignal,
  update: (p: Partial<Job>) => void
) {
  const lib = engine.proxies
  if (!lib || !j.proxyProfile) throw new Fault('access')
  const profile = j.proxyProfile
  await lib.serial(async () => {
    await ctx.beforeCommit()
    const { asset } = await engine.media.source(j.asset)
    const { record, path, reused } = await lib.build(asset, profile, j.project, {
      caps: ctx.caps,
      signal,
      update,
      device: ctx.prefs?.device === 'cpu' ? 'auto' : (ctx.prefs?.device ?? 'auto'),
      fallback: ctx.prefs?.cpuFallback ?? true,
      preview: ctx.preview
    })
    await ctx.beforeCommit()
    update({
      output: path,
      encoder: reused ? 'cache' : record.encoder,
      bytes: record.bytes,
      proxyKey: record.key,
      frames: record.timing?.count
    })
  })
}
