import type { Job, Result } from './work'
import { createSubtitlePlan } from '../../../shared/subtitles/plan'
import { search } from '../../../shared/subtitles/search'
import { inspect } from '../../../shared/subtitles/quality'
import { parseFile } from '../../../shared/subtitles/formats'
import { measure } from '../../../shared/subtitles/segment'
import { preset } from '../../../shared/subtitles/styles'
const send = (value: Result) => self.postMessage(value)
self.onmessage = (e: MessageEvent<Job>) => {
  const j = e.data
  try {
    send({ progress: 15 })
    if (j.kind === 'search') {
      send({ rows: search(j.cues, j.query) })
      return
    }
    const ctx = new OffscreenCanvas(2, 2).getContext('2d') as unknown as CanvasRenderingContext2D
    if (j.kind === 'inspect') {
      send({ issues: inspect(j.b, j.size, j.length, j.limits, j.speed, j.fonts, ctx, j.titles) })
      return
    }
    let data = j.source,
      t = j.t,
      invalid: number[] = []
    if (typeof data === 'string' && j.format !== 'script') {
      const parsed = parseFile(data, j.format, t, j.ctx.r, j.timing)
      invalid = parsed.errors
      t = parsed.track
      data = t.cues
    }
    send({ progress: 48 })
    if (!data.length) throw Error('empty')
    const ratio = measure(ctx, t.custom ?? preset(t.defaultStyleId).f, j.settings, j.cfg.options)
    const plan = createSubtitlePlan(j.ctx, t, data, j.cfg, ratio)
    send({ progress: 90 })
    send({ plan, invalid })
  } catch (e) {
    send({ error: e instanceof Error ? e.message : 'invalid' })
  }
}
