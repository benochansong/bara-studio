import { roleOf, type Role } from '../audio/model'
import { active } from '../project'
import type { RenderInput } from '../render'
import type { Stage } from './schema'
export const stemNames = [
  '01_Narration',
  '02_Background_Music',
  '03_Sound_Effects',
  '04_Ambient',
  '05_Master_Mix'
] as const
const groups: Role[][] = [
  ['narration', 'voiceOver', 'dialogue', 'interview'],
  ['music'],
  ['soundEffects', 'foley', 'design', 'effects'],
  ['ambience']
]
// Leave custom channels in the full mix. Never treat a missing role as a master tap.
export function stemPack(input: RenderInput, stage: Stage): RenderInput[] {
  const tracks = active(input.project).tracks.filter((t) => t.kind === 'audio' && t.enabled !== false)
  const pack: RenderInput[] = []
  groups.forEach((roles, i) => {
    const ids = tracks.filter((t) => roles.includes(roleOf(t))).map((t) => t.id)
    if (ids.length)
      pack.push({
        ...input,
        tracks: ids,
        mixerTap: { ids, stage },
        output: { ...input.output, name: stemNames[i] }
      })
  })
  pack.push({ ...input, tracks: [], mixerTap: undefined, output: { ...input.output, name: stemNames[4] } })
  return pack
}
