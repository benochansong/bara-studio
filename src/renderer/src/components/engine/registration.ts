import { frameCache } from '../../preview/render'
import { source, program } from '../../preview/transport'
import { useProcessing, pickMedia } from '../../features/media'
import type { Job } from '../../../../shared/engine'
import { useProjectStore as store } from '../../stores/editor'
import { request, session, useEngine } from './state'
async function activateCopy(j: Job) {
  if (j.session !== session()) return
  const reply = await request(j.active ? { op: 'original', id: j.asset } : { op: 'use', id: j.id })
  if (reply.issue || j.session !== session()) return
  source.pause()
  program.pause()
  frameCache.invalidate(new Set([j.asset]))
  const v = j.probe?.streams.find((x) => x.type === 'video' && !x.cover)

  useProcessing.setState((s) => ({
    tasks: {
      ...s.tasks,
      [j.asset]: j.active && originals.get(j.asset) === 'unsupported' ? 'failed' : 'ready'
    }
  }))
  store.setState((s) => ({
    offline: [...s.offline],
    project: {
      ...s.project,
      mediaAssets: s.project.mediaAssets.map((a) =>
        a.id === j.asset
          ? {
              ...a,
              metadata: {
                ...a.metadata,
                duration: a.metadata.duration ?? j.probe?.duration ?? null,
                width: a.metadata.width ?? v?.width ?? null,
                height: a.metadata.height ?? v?.height ?? null,
                hasAudio: a.metadata.hasAudio ?? !!j.probe?.streams.some((x) => x.type === 'audio')
              },
              preview: j.active ? (originals.get(a.id) ?? a.preview) : 'supported'
            }
          : a
      )
    }
  }))
  useEngine.setState((s) => ({ version: s.version + 1 }))
}
const originals = new Map<string, 'unknown' | 'supported' | 'unsupported'>()
let owner = ''
export function remember(j: Job) {
  if (j.session !== session()) return
  if (j.session !== owner) {
    originals.clear()
    owner = j.session
  }
  const a = store.getState().project.mediaAssets.find((x) => x.id === j.asset)
  if (a && !j.active && !originals.has(a.id)) originals.set(a.id, a.preview)
  void activateCopy(j)
}
export async function register(j: Job) {
  if (j.session !== session()) return
  const r = await request({ op: 'import', id: j.id })
  if (r.files && j.session === session()) await pickMedia(false, undefined, undefined, r.files)
}
