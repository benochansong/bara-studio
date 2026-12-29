import type { Project } from '../../../shared/project'

// Background media analysis replaces the asset array, even for thumbnails
// unrelated to the gesture. Never carry the drag across a timeline edit.
export function sameDragSource(before: Project, after: Project, assetIds: readonly string[]) {
  if (before === after) return true
  if (
    before.id !== after.id ||
    before.activeSequenceId !== after.activeSequenceId ||
    before.sequences !== after.sequences ||
    before.settings !== after.settings ||
    before.mediaAssets === after.mediaAssets ||
    before.mediaAssets.length !== after.mediaAssets.length
  )
    return false
  const selected = new Set(assetIds)
  return before.mediaAssets.every((a, i) => {
    const b = after.mediaAssets[i]
    if (a.id !== b.id) return false
    return (
      a === b ||
      !selected.has(a.id) ||
      (a.type === b.type &&
        a.absolutePath === b.absolutePath &&
        a.modifiedAt === b.modifiedAt &&
        a.bytes === b.bytes &&
        a.metadata.width === b.metadata.width &&
        a.metadata.height === b.metadata.height &&
        b.preview !== 'unsupported')
    )
  })
}
