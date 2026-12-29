import { analyze } from '../korean/analyze'
import { DictionaryIndex } from '../korean/dictionary'
import { current, type Draft } from '../tts/model'
import { changed, timing } from '../tts/script'
import { type Doc, type Sentence, type Settings } from './model'

export function voiceClock(s: Settings, voice?: Draft) {
  const dict = voice?.korean && new DictionaryIndex(voice.korean.entries)
  const samples = new Map<number, { text: string; seconds: number }>()
  let chars = 0,
    duration = 0
  if (voice && !voice.pendingSplit) {
    const profile = voice.speakers[0]?.settings
    const active = voice.segments.filter((v) => current(v) && !changed(voice, v))
    const spans = active.length && active.length === voice.segments.length ? timing(voice) : []
    for (const [i, v] of active.entries()) {
      const take = current(v)!
      if (
        !profile?.locale.startsWith(s.language) ||
        JSON.stringify(profile) !== JSON.stringify(take.settings)
      )
        continue
      if (take.quality.samples > 0) {
        chars += units(take.spoken)
        duration += take.quality.samples / 48000
        const slot = spans[i]
        if (slot) samples.set(i, { text: v.text, seconds: (slot.end - slot.start + slot.gap) / 48000 })
      }
    }
  }
  function units(text: string) {
    return (
      (text.match(/[가-힣]/g)?.length ?? 0) +
      (text.match(/[a-z]+/gi) ?? []).reduce((n, w) => n + Math.max(1, w.length / 3), 0) +
      (text.match(/[^\s가-힣a-z\p{P}]/giu)?.length ?? 0)
    )
  }
  const calibrated = duration > 0 && chars > 0
  function measure(v: Sentence, index?: number) {
    const spoken = s.language === 'ko' ? analyze(v.text, voice?.korean?.options, dict, v.id).spoken : v.text
    const punctuation = (spoken.match(/[,，:…]/g)?.length ?? 0) * 0.16
    const estimate = (units(spoken) / s.speed) * (v.emphasis ? 1.16 : 1) + s.pause + punctuation + v.pause
    const match = samples.get(index ?? -1)
    const actual = match?.text === v.text ? match.seconds : undefined
    const adjusted = calibrated ? (units(spoken) * duration) / chars + v.pause : estimate
    return {
      id: v.id,
      spoken,
      estimate,
      actual,
      seconds: actual ?? adjusted,
      source: actual !== undefined ? 'measured' : calibrated ? 'calibrated' : 'estimated'
    }
  }
  return measure
}
export function duration(d: Doc, voice?: Draft) {
  const measure = voiceClock(d.settings, voice),
    rows = new Map<string, ReturnType<typeof measure>>()
  let estimate = 0,
    seconds = 0,
    measured = true
  const chapters = d.chapters.map((c) => {
    let length = 0
    for (const [i, p] of c.paragraphs.entries()) {
      let gap = i ? d.settings.gap : 0
      for (const v of p.sentences) {
        const m = measure(v, rows.size)
        rows.set(v.id, m)
        measured &&= m.actual !== undefined
        length += m.seconds + (m.actual === undefined ? gap : 0)
        estimate += m.estimate + gap
        gap = 0
      }
    }
    seconds += length
    return { id: c.id, seconds: length }
  })
  const delta = seconds - d.settings.target
  return {
    rows,
    chapters,
    seconds,
    estimate,
    measured: measured && rows.size > 0 && rows.size === voice?.segments.length ? seconds : undefined,
    delta,
    within: Math.abs(delta) * 100 <= d.settings.target * d.settings.tolerance
  }
}
export const clock = (n: number) =>
  Math.floor(Math.round(n) / 60) + ':' + String(Math.round(n) % 60).padStart(2, '0')
