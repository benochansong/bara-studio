import { type Doc } from './model'
import { type Scope } from './revise'
import { scenePlan } from './review'
import { type Draft, empty, type Voice } from '../tts/model'
import { segment } from '../tts/script'
import { type Project, sequenceSettings } from '../project'

export function selection(d: Doc, scope?: Scope) {
  if (d.status !== 'approved') throw Error('incomplete')
  const chapters = d.chapters
    .filter((c) => !scope || scope.chapters.includes(c.id))
    .map((c) =>
      c.paragraphs
        .filter((p) => !scope?.paragraph || scope.paragraph === p.id)
        .map((p) =>
          p.sentences
            .filter((v) => !scope?.sentence || v.id === scope.sentence)
            .map((s) => s.text)
            .join(' ')
        )
        .filter(Boolean)
        .join('\n')
    )
    .filter(Boolean)
  if (!chapters.length) throw Error('invalid')
  return chapters.join('\n\n')
}
export function sendScript(text: string, prior?: Draft, voice?: Voice) {
  if (prior?.original.trim()) {
    // Stage the text. Preserve all locked takes and timing until the user explicitly re-segments.
    return { ...prior, original: text, pendingSplit: true }
  }
  if (!prior && !voice) throw Error('voice')
  return segment(prior ?? empty(voice!), text)
}
export function appendScenes(p: Project, d: Doc) {
  if (d.status !== 'approved') throw Error('incomplete')
  const rate = sequenceSettings(p).frameRate
  const scenes = scenePlan(d).map((x) => ({
    id: x.paragraphId,
    script: x.narration,
    durationFrames: Math.max(1, Math.round((x.estimatedDuration * rate.num) / rate.den))
  }))
  if (scenes.some((x) => p.scriptScenes.some((c) => c.id === x.id))) throw Error('duplicate')
  return [...p.scriptScenes, ...scenes]
}
