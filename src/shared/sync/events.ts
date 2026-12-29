import { stable, type Block, type Config } from './model'
import { hits, nearest } from './timing'
import { base, type Draft } from './draft'
import { template } from '../titles/templates'
import { baseCounter } from '../titles/model'
import { cuts, place, keyOf } from '../transitions/timing'
import { standard } from '../transitions/registry'
import { sampleToFrame } from '../audio/clock'
export type Event = { at: number; type: Config['event']; block: Block }
export function graphics(d: Draft, b: Block, beats: { at: number; strong: boolean }[]) {
  const { scene: s, link } = b,
    c = d.c,
    r = d.clock.frameRate,
    hz = d.clock.sampleRate
  const terms = link?.keyword
    ? [link.keyword]
    : c.terms
        .split(/[|\n]/)
        .map((v) => v.trim())
        .filter(Boolean)
  const keys = hits(b, terms, r, hz)
  const events: Event[] = [{ at: s.start, type: 'scene', block: b }]
  if (link?.effect) events.push({ at: keys[0]?.start ?? s.start, type: link.effect, block: b })
  for (const x of keys) events.push({ at: x.start, type: 'keyword', block: b })
  if (s.type === 'Outro') events.push({ at: s.start, type: 'outro', block: b })
  if (!d.target.has(s.id) || !c.motion) return events
  const list = keys.length
    ? keys
    : link?.label
      ? [{ key: link.label, line: b.lines[0], start: s.start, end: s.end, estimated: false }]
      : []
  let until = s.start
  for (const [i, x] of list.entries()) {
    const a = x.line,
      at = (n: number) => Math.round(sampleToFrame(n, r, hz))
    const positions = {
      keyword: x.start,
      endKeyword: x.end,
      scene: s.start,
      endScene: s.end - 1,
      sentence: at(a.start),
      endSentence: at(a.end),
      word: at(a.words[0]?.start ?? a.start),
      endWord: at(a.words.at(-1)?.end ?? a.end),
      marker: c.pins.find((n) => n >= s.start && n < s.end) ?? s.start
    }
    let start = positions[c.anchor] + Math.round((c.offset * d.fps) / 1000)
    if (c.anchor === 'endScene') start -= Math.floor(2 * d.fps)
    if (c.beat) start = nearest(beats, start, Math.round(d.fps * c.beat * 0.14))
    start = Math.max(start, s.start)
    const length = Math.min(
      s.end - start,
      Math.round(2.5 * d.fps),
      Math.max(1, (list[i + 1]?.start ?? s.end) - start)
    )
    if (start < until || length < 2) {
      d.log('graphic', start, x.key, 'warning', s.id)
      continue
    }
    if (x.estimated) d.log('estimate', start, x.key, 'info', s.id)
    const label = link?.label ?? x.key,
      face = template(c.template, label, d.fps),
      design = face.design,
      graphic = design.graphic
    face.size = Math.min(56, Math.round(face.size))
    design.box.x = 0.5
    design.box.y = 0.22
    design.box.w = 0.68
    design.box.h = 0.18
    design.align = 'center'
    if (graphic.kind === 'ranking') graphic.rank = Number(label.match(/\d+/)?.[0] ?? 0)
    const numeric = /^([0-9][\d,]*(?:\.\d+)?)\s*(.*)$/.exec(label)
    if (c.counter && numeric && numeric[1].replaceAll(',', '').length <= 18) {
      const to = numeric[1].replaceAll(',', '')
      face.value = numeric[2] || ' '
      design.counter = {
        ...baseCounter,
        to,
        places: to.split('.')[1]?.length ?? 0,
        duration: Math.max(1, Math.round(length * 0.6))
      }
      events.push({ at: start, type: 'number', block: b })
    }
    if (c.chart !== 'none' && c.values.length) {
      if (!c.values.some((v) => v > 0)) d.log('graphic', start, label)
      else {
        graphic.chart = { type: c.chart, values: c.values, frames: Math.max(1, Math.floor(length * 0.65)) }
        design.counter = undefined
        events.push({ type: 'graph', at: start, block: b })
      }
    }
    if (length < 0.45 * d.fps) {
      design.entrance = undefined
      design.exit = undefined
      design.emphasis = undefined
    }
    for (const anim of [design.entrance, design.exit])
      if (anim) {
        anim.duration = Math.max(1, Math.min(anim.duration, Math.floor(length * 0.35)))
        anim.delay = 0
        anim.stagger = 0
      }
    const id = stable(s.id, 'graphic', x.line.id, i)
    if (
      d.put(
        { ...base('V4', id, label, start, length), type: 'text', assetId: null, text: face },
        s,
        'MoveAnimation',
        x.key
      )
    ) {
      s.animations.push(id)
      events.push({ at: start, type: 'title', block: b })
      until = start + length
      if (graphic.kind === 'ranking') events.push({ at: start, type: 'ranking', block: b })
      if (graphic.kind === 'card') events.push({ at: start, type: 'info', block: b })
    }
  }
  return events
}
export function transitions(d: Draft, blocks: Block[], events: Event[]) {
  const c = d.c,
    s = d.s,
    byStart = new Map(blocks.map((x) => [x.scene.start, x])),
    list = (s.transitions ??= [])
  const edges = [9, 10].includes(c.transition)
  for (const cut of cuts(s, edges)) {
    if (cut.track.id !== 'V1') continue
    const b = byStart.get(cut.frame) ?? (cut.frame === blocks.at(-1)?.scene.end ? blocks.at(-1) : undefined)
    if (!b || !d.target.has(b.scene.id) || !c.transition || !c.transitionTime) continue
    if (edges && (c.transition === 9 ? !!cut.out : !!cut.into)) continue
    if (!edges && (!cut.out || !cut.into)) continue
    if (cut.track.locked || list.some((a) => keyOf(a) === cut.key) || s.excludedCuts?.includes(cut.key))
      continue
    if (![cut.out, cut.into].some((x) => x?.metadata?.sync)) continue
    const recipe = standard(c.transition, d.fps)
    recipe.durationFrames = Math.max(1, Math.round(c.transitionTime * d.fps))
    const id = stable(b.scene.id, 'transition', cut.key)
    try {
      const x = place(d.p, cut, recipe, list, id, 'director')
      if (x.durationFrames !== recipe.durationFrames)
        d.log('transition', cut.frame, String(x.durationFrames), 'info', b.scene.id)
      if (x.durationFrames < 2) continue
      list.push(x)
      d.remember(id, b.scene.id, 'transition', x)
      d.ops.push({
        id,
        type: 'AdjustTransition',
        scene: b.scene.id,
        at: x.startFrame,
        length: x.durationFrames,
        track: cut.track.id
      })
      events.push({ type: 'transition', at: cut.frame, block: b })
    } catch {
      d.log('transition', cut.frame, 'Cut', 'warning', b.scene.id)
    }
  }
}
