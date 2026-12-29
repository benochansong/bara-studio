import type { Stage } from './stage'
import { project, send, useStudio } from './controller'
import { publish } from '../stores/editor'
import { program } from '../preview/transport'
import { place } from '../../../shared/scene3d/timeline'
import { sequenceSettings } from '../../../shared/project'
import type { Link } from '../../../shared/scene3d/model'
import type { Job } from '../../../shared/scene3d/ipc'
import { mapFrame, fps } from '../../../shared/scene3d/model'
export type Work = { paused: boolean; cancel: boolean }
// Explicit encoding avoids Chromium's background-tab idle scheduling.
export const encode = async (c: HTMLCanvasElement) => {
  const data = atob(c.toDataURL('image/png').split(',')[1])
  const bytes = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i)
  return bytes
}
export async function render(
  stage: Stage,
  l: Link,
  start: number,
  end: number,
  width: number,
  height: number,
  mode: Job['mode'] | 'canvas',
  control: Work,
  progress: (n: number, total: number, skipped: number) => void,
  replace = false
) {
  const { project: p, revision } = project(),
    here = program.get().frame,
    out = document.createElement('canvas')
  const s = stage.b.scene,
    e = l.current.edit,
    src = fps(s),
    rate = sequenceSettings(p).frameRate
  for (const o of Object.values(e.overrides))
    if (o.texture) {
      const tex = stage.w.maps.get('canvas:' + o.texture)
      if (!tex || tex.userData.hash !== o.textureHash) throw Error('missing')
    }
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width % 2 ||
    height % 2 ||
    Math.min(width, height) < 32 ||
    Math.max(width, height) > 4096 ||
    width * height > 8847360
  )
    throw Error('budget')
  const first = Math.round(mapFrame(start, src, rate)),
    count =
      mode === 'image' || mode === 'canvas' ? 1 : Math.max(1, Math.round(mapFrame(end - start, src, rate)))
  const check = () => {
    if (control.cancel || !useStudio.getState().visible) throw Error('cancelled')
    if (project().project !== p) throw Error('stale')
  }
  if (mode === 'canvas') {
    stage.draw(out, e, start, width, height)
    const bytes = await encode(out)
    const r = await window.studio!.exchange({
      op: 'frame',
      frame: here,
      monitor: 'program',
      projectId: p.id,
      sequenceId: p.activeSequenceId,
      revision,
      timecode: '3D / ' + start,
      bytes,
      launch: false
    })
    if (!r.sheet) throw Error(r.cancelled ? 'cancelled' : 'badSource')
    return r.sheet.source
  }
  if (e.transparent && mode === 'movie') throw Error('alpha')
  const job: Job = {
    digest: l.current.digest,
    edit: e,
    from: first,
    to: first + count,
    rate,
    width,
    height,
    backend: stage.backend + ' / r187 / ' + start + ' / ' + end,
    version: 1,
    mode
  }
  const res = await send({ op: 'start', job })
  const handle = res.handle!,
    done = new Set(res.done)
  try {
    for (let i = 0; i < count; i++) {
      check()
      while (control.paused) {
        await new Promise((r) => setTimeout(r, 120))
        check()
      }
      if (!done.has(first + i)) {
        stage.draw(out, e, start + mapFrame(i, rate, src), width, height)
        const png = await encode(out)
        await send({ op: 'frame', handle, frame: first + i, png })
      }
      progress(i + 1, count, done.size)
    }
    check()
    const { assets, signature } = await send({ op: 'finish', handle })
    check()
    const next: Link = {
      ...l,
      takes: [
        ...l.takes,
        ...assets!.map((a, i) => ({
          assetId: a.id,
          digest: l.current.digest,
          from: assets!.length === 1 ? start : start + i,
          to: assets!.length === 1 ? end : start + i + 1,
          signature: signature!,
          edit: e
        }))
      ]
    }
    const result = place(p, assets!, here, count, rate, next, replace)
    if (!publish({ ...result, updatedAt: new Date().toISOString() }, { type: 'batch', label: 'scStudio' }))
      throw Error('conflict')
    return assets![0].absolutePath
  } catch (err) {
    await send({ op: 'cancel', handle }).catch(() => {})
    throw err
  }
}
