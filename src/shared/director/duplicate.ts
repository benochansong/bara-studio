import type { Project, Sequence } from '../project'
import { validateAudioAutomationPlan } from '../duck/plan'
import { mediaRevision, revision } from '../duck/model'

// cloneSequence rekeys clips and transitions. Keep references in the auxiliary
// analysis records inside the new sequence, preserving the original take IDs.
export function linkCopy(p: Project, before: Sequence, copy: Sequence) {
  const ids = new Map<string, string>([[before.id, copy.id]])
  before.tracks.forEach((t, i) => {
    const clone = copy.tracks[i]
    ids.set(t.id, clone.id)
    t.clips.forEach((c, j) => ids.set(c.id, clone.clips[j].id))
  })
  before.markers.forEach((m, j) => ids.set(m.id, copy.markers[j].id))
  function link<T>(v: T): T {
    if (!v) return v
    return JSON.parse(
      JSON.stringify(v, (key, value) =>
        typeof value === 'string' &&
        /^(?:\d+|source|target|track|clip|sequence|linked|audio|marker|id|.+Id)$/i.test(key)
          ? (ids.get(value) ?? value)
          : value
      )
    )
  }
  if (before.sync) copy.sync = link(before.sync)
  if (before.transcript) copy.transcript = link(before.transcript)
  if (before.narration) copy.narration = link(before.narration)
  if (before.captions) copy.captions = link(before.captions)
  if (before.mixer) copy.mixer = link(before.mixer)
  if (before.autoMix) {
    const mix = link(before.autoMix)
    if (mix.config.enabled) {
      validateAudioAutomationPlan(before.autoMix, before)
      if (mix.mediaRevision) mix.mediaRevision = mediaRevision(p)
      mix.sourceRevision = revision(copy)
      validateAudioAutomationPlan(mix, copy)
    }
    copy.autoMix = mix
  }
}
