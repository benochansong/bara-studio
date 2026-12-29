import { active, type Project } from '../project'
import { emptyBook, makeCue, freshTrack } from '../subtitles/model'
import { estimateWords, validWords } from '../subtitles/timing'
import { preset, animate } from '../subtitles/styles'
import type { Options, Segment, Candidate } from './schema'
import type { Context } from './context'
export function wrap(text: string, limit = 15) {
  const result: string[] = []
  for (const line of text.normalize('NFC').trim().split('\n')) {
    let row = ''
    for (const t of line.match(
      /\d[\d,.]*(?:\s*(?:만 원|억 원|만원|억원|원|점|%|명|년|위))?[^\s]*|[^\s]+/gu
    ) ?? []) {
      if (
        row &&
        Array.from(row + t).length > limit &&
        !/^(은|는|을|를|에서|까지|보다|입니다)[.!?]?$/.test(t)
      ) {
        result.push(row)
        row = ''
      }
      row += (row ? ' ' : '') + t
    }
    if (row) result.push(row)
  }
  return result.join('\n')
}
export function captions(p: Project, a: Context, o: Options, c: Candidate, rows: Segment[]) {
  if (!o.caption) return
  const s = active(p),
    b = emptyBook(s),
    t = freshTrack(s.id, 1, o.language, 'S1'),
    fmt = p.settings,
    fps = fmt.frameRate.num / fmt.frameRate.den
  b.tracks = [t]
  b.dictionary.terms = c.keywords.filter((x) => x.length <= 255)
  b.dictionary.color = o.accent
  const recipe = preset(
    [1, 2, 42, 48, 19, 38, 45, 46, 8, 17, 11, 28, 4, 7, 22, 26, 43, 47, 6, 50, 41][o.caption]
  )
  const f = recipe.f
  f.size = o.fontSize
  f.design.align = 'center'
  Object.assign(f.design.box, { maxLines: 4, w: 1 - o.safe[0] - o.safe[2], min: 24, pad: 6 })
  t.custom = f
  t.animation = { enter: animate(o.pace >= 3 ? 3 : 1, 4), exit: animate(1, 3) }
  t.highlight = {
    ...recipe.highlight,
    mode:
      o.caption === 4
        ? 'current'
        : o.caption === 5
          ? 'karaoke'
          : [6, 8, 16, 17].includes(o.caption)
            ? 'keyword'
            : recipe.highlight.mode,
    words: 0,
    active: o.caption === 6 ? '#134c87' : o.accent
  }
  const add = (text: string, start: number, end: number, original?: Context['subs'][number]) => {
    if (!text.trim() || end <= start) return
    const cue = makeCue(t.id, wrap(text, Math.max(10, Math.floor(830 / o.fontSize))), start, end, 'Estimated')
    cue.position = {
      x: (1 + o.safe[0] - o.safe[2]) / 2,
      y: o.mode === 'Quiz' ? Math.min(o.captionY, 0.681) : o.captionY
    }
    cue.sourceCueId = original?.id
    cue.keywords = [6, 8, 16, 17].includes(o.caption)
    if (original?.wordTimings?.length && original.text === text && validWords(original, a.r.sourceRate)) {
      cue.text = text
      cue.wordTimings = original.wordTimings.map((w) => ({
        ...w,
        startTime: w.startTime - original.startFrame / a.fps + start / fps,
        endTime: w.endTime - original.startFrame / a.fps + start / fps
      }))
      if (validWords(cue, fmt.frameRate)) cue.timingSource = original.timingSource
      else cue.wordTimings = undefined
    }
    cue.wordTimings ??= estimateWords(cue, fmt.frameRate)
    t.cues.push(cue)
  }
  for (const x of rows) {
    const original = a.subs.find((y) => y.startFrame === x.from)
    const end = x.offset + x.span
    if (x.caption) {
      const len = x.voice ? p.mediaAssets.find((v) => v.id === x.voice)?.metadata.duration : undefined
      add(x.caption, x.offset, len ? Math.min(end, x.offset + Math.ceil(len * fps) + 5) : end, original)
    } else if (x.kind === 'Source') {
      for (const sub of a.subs.filter((y) => y.startFrame >= x.from && y.endFrame <= x.to))
        add(
          sub.text,
          x.offset + Math.round(((sub.startFrame - x.from) * fps) / a.fps),
          Math.min(end, x.offset + Math.round(((sub.endFrame - x.from) * fps) / a.fps)),
          sub
        )
    }
  }
  if (t.cues.length) s.captions = b
}
