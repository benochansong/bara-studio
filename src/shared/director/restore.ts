import { active, projectSchema, type Project, type Sequence } from '../project'
import { outputKey } from '../production/pipeline'
import { revision } from '../duck/model'
import { validateAudioAutomationPlan } from '../duck/plan'
import { version, type Version } from './model'
import { linkCopy } from './duplicate'
import { uid } from './plan'

// Recover the previous cut on a separate sequence. No inverse operation can
// touch a live edit or take effect unless it recovers the exact input digest.
export function restore(p: Project, item: Version, duplicate: (s: Sequence) => Sequence) {
  const v = version.parse(item)
  if (
    !v.input ||
    v.project !== p.id ||
    v.sequence !== active(p).id ||
    !v.applied ||
    v.output !== outputKey(p) ||
    !v.receipt?.length
  )
    throw Error('stale')
  const before = structuredClone(p),
    s = active(before)
  for (const q of v.receipt) {
    const id = uid([v.id, q.id]),
      target = s.tracks.find((t) => t.id === q.target),
      clip = s.tracks.flatMap((t) => t.clips).find((c) => c.id === q.target)
    switch (q.method) {
      case 'camera':
        if (clip?.camera?.id === id) delete clip.camera
        break
      case 'graphic':
      case 'sfx':
        if (target) target.clips = target.clips.filter((c) => c.id !== id)
        break
      case 'transition':
        s.transitions = s.transitions?.filter((t) => t.id !== id)
        break
      case 'music':
        if (target?.strip) {
          target.strip.lanes = target.strip.lanes.filter((l) => l.path !== 'fader')
          if (!v.hadStrip) delete target.strip
        }
        break
      case 'media': {
        const old = before.mediaAssets.find((m) => m.id === q.dependencies[2])
        if (clip?.type === 'image' && old) {
          clip.assetId = old.id
          clip.name = q.before
        }
        break
      }
      case 'caption': {
        const cap = s.captions?.tracks
          .find((t) => t.id === q.dependencies[0])
          ?.cues.find((c) => c.id === q.target)
        if (cap) delete cap.highlight
        break
      }
      default:
        throw Error('unsupported')
    }
  }
  if (s.autoMix?.config.enabled)
    s.autoMix = validateAudioAutomationPlan({ ...s.autoMix, sourceRevision: revision(s) }, s)
  if (!s.transitions?.length && outputKey(before) !== v.input) delete s.transitions
  if (outputKey(before) !== v.input) throw Error('conflict')
  const copy = duplicate(s)
  const next = { ...p, sequences: [...p.sequences, copy], activeSequenceId: copy.id }
  linkCopy(next, s, copy)
  return projectSchema.parse(next)
}
