import { bank } from '../korean/dictionary'
import { native, sino } from '../korean/numbers'
import type { Entry } from '../korean/model'
import { active, type Project } from '../project'
import { references } from './transcript'
import { confidence, shown, type Transcript, type Segment } from './model'
import { digest } from '../duck/model'

const special = ['AI', 'GPU', 'CPU', 'USB', 'BARA STUDIO', 'BARA ENGINE', 'BARA CANVAS'].map(
  (original, i) => ({
    original,
    spoken: ['에이아이', '지피유', '씨피유', '유에스비', '바라 스튜디오', '바라 엔진', '바라 캔버스'][i]
  })
)
const ordered = [...special, ...bank.filter((x) => x.original !== x.spoken)].sort(
  (a, b) => b.spoken.length - a.spoken.length
)
export function candidate(text: string, dict: Entry[] = []) {
  let out = text
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?。！？])/g, '$1')
    .replace(/\b(cpu|gpu|usb|ai)\b/gi, (s) => s.toUpperCase())
  for (const e of [...ordered, ...dict.filter((x) => x.enabled)])
    if (e.spoken.length > 1 && out.includes(e.spoken)) out = out.replaceAll(e.spoken, () => e.original)
  return out
}
export function normalize(text: string, dict: Entry[] = [], spaces = false, punct = false) {
  let v = candidate(text, dict)
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/(\d+)(?=\s*(?:가지|번째))/g, (n) => native(n))
    .replace(/\d+/g, (n) => sino(n))
    .replaceAll('%', '퍼센트')
  if (!spaces) v = v.replace(/\s+/g, '')
  if (!punct) v = v.replace(/\p{P}/gu, '')
  return v
}
export function distance(a: string, b: string) {
  if (a === b) return 0
  const v = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = v[0]
    v[0] = i
    for (let j = 1; j <= b.length; j++) {
      const top = v[j]
      v[j] = Math.min(v[j - 1] + 1, top + 1, prev + Number(a[i - 1] !== b[j - 1]))
      prev = top
    }
  }
  return v[b.length]
}
export function classify(a: string, b: string): Segment['status'] {
  if (!a) return 'insertion'
  if (!b) return 'omission'
  if (a === b) return 'matched'
  // A single ASR segment may repeat or drop an internal phrase. Locate one contiguous
  // insertion/deletion rather than inferring repetition from repeated letters.
  if (b.length > a.length) {
    const delta = b.length - a.length
    let k = 0
    while (k < a.length && a[k] === b[k]) k++
    if (
      delta >= 2 &&
      k >= delta &&
      b.slice(k, k + delta) === b.slice(k - delta, k) &&
      b.slice(k + delta) === a.slice(k)
    )
      return 'repeat'
  }
  const units = (s: string) =>
    s
      .match(
        /[영일이삼사오육칠팔구십백천만억조]+(?:원|달러|년|월|일|시|분|초|퍼센트|명|개|킬로그램|미터)|[영일이삼사오육칠팔구십백천만억조]*[십백천만억조]/g
      )
      ?.join('/') ?? ''
  if (units(a) !== units(b)) return 'number'
  if (a.length - b.length >= 2) {
    let k = 0
    while (k < b.length && a[k] === b[k]) k++
    if (a.endsWith(b.slice(k))) return 'omission'
  }
  if (/[a-z]/i.test(a + b) && a.match(/[a-z]+/gi)?.join() !== b.match(/[a-z]+/gi)?.join()) return 'terms'
  return 'review'
}
export function compare(p: Project, t: Transcript, spaces = false, punct = false) {
  const dict = active(p).narration?.korean?.entries ?? []
  const norm = (s: string) => normalize(s, dict, spaces, punct)
  const refs = references(p, t).map((x) => ({ ...x, key: norm(x.text), sound: norm(x.spoken) }))
  // With placed narration, one split or missing utterance must not move the
  // search window for every subsequent segment. Keep free scripts sequential.
  const timed =
    t.source.kind === 'narration' &&
    refs.length > 0 &&
    refs.every((r, i) => r.time != null && (!i || r.time >= refs[i - 1].time!))
  let anchor = 0
  const used = new Set<string>()
  let cursor = 0
  const rows = t.segments.map((s, i) => {
    const value = norm(shown(s))
    let best = -1,
      score = Infinity
    if (timed)
      while (
        anchor + 1 < refs.length &&
        Math.abs(refs[anchor + 1].time! - s.start) <= Math.abs(refs[anchor].time! - s.start)
      )
        anchor++
    const center = timed ? anchor : cursor
    for (let j = Math.max(0, center - 3); j < Math.min(refs.length, center + (timed ? 4 : 10)); j++) {
      const ref = refs[j]
      if (used.has(ref.id)) continue
      const n =
        distance(value.slice(0, 512), ref.key.slice(0, 512)) /
        Math.max(1, Math.min(512, Math.max(value.length, ref.key.length)))
      const delta = ref.time == null ? 0 : Math.abs(ref.time - s.start)
      const cost =
        (value === ref.sound ? 0 : n) +
        (timed
          ? Math.min(1.2, delta * 0.14)
          : Math.min(0.25, ref.time == null ? Math.abs(j - cursor) * 0.04 : delta * 0.02))
      if (cost < score) {
        score = cost
        best = j
      }
    }
    let ref = best < 0 || score > (timed ? 0.84 : 1.06) ? undefined : refs[best]
    let covered = ref ? [ref] : []
    for (let start = Math.max(0, best - 2); best >= 0 && start <= best; start++) {
      for (let count = 2; count <= 3; count++) {
        const batch = refs.slice(start, start + count)
        if (batch.length < count || batch.some((a) => used.has(a.id))) continue
        const key = batch.map((a) => a.key).join(spaces ? ' ' : '')
        const sound = batch.map((a) => a.sound).join(spaces ? ' ' : '')
        if (value !== key && value !== sound) continue
        ref = {
          ...batch[0],
          key,
          sound,
          text: batch.map((a) => a.text).join(' '),
          display: batch.map((a) => a.display).join(' '),
          spoken: batch.map((a) => a.spoken).join(' ')
        }
        covered = batch
        best = start
      }
    }
    const status: Segment['status'] =
      i > 0 && value === norm(shown(t.segments[i - 1])) && value !== ref?.key && value !== ref?.sound
        ? 'repeat'
        : !ref
          ? 'insertion'
          : best < cursor
            ? 'order'
            : value === ref.sound
              ? 'matched'
              : classify(ref.key, value)
    if (ref) {
      for (const item of covered) used.add(item.id)
      cursor = Math.max(cursor, best + covered.length)
    }
    return {
      id: s.id,
      linked: covered.map((x) => ({ id: x.id, take: x.take })),
      recognized: s.text,
      normalized: value,
      ref,
      status:
        (s.status === 'low' || (confidence(s) ?? 1) < 0.62) && status === 'matched'
          ? ('low' as const)
          : status,
      at: s.start
    }
  })
  const missing = refs.filter((x) => !used.has(x.id))
  return { rows, missing, revision: digest(refs) }
}
export function reviewed(p: Project, t: Transcript, spaces = false, punct = false) {
  const { rows, revision } = compare(p, t, spaces, punct)
  return {
    ...t,
    scriptRevision: revision,
    segments: t.segments.map((s, i) =>
      s.locked || ['approved', 'ignored'].includes(s.status)
        ? s
        : { ...s, status: rows[i].status, script: rows[i].ref?.id, linked: rows[i].linked }
    )
  }
}
