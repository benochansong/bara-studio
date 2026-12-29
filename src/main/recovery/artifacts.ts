import { fingerprint } from '../proxy/library'
import { keyOf, localPath } from '../services/files'
import { regular } from './disk'
import { stale } from '../../shared/imageGen/plan'
import type { Project } from '../../shared/project'
export type Output = { id: string; input: string; path: string; checksum: string }
export async function reusable(expected: Map<string, string>, completed: Output[], granted: string[]) {
  const verified = new Set<string>(),
    allowed = new Set(granted.map(keyOf))
  for (const row of completed) {
    if (
      expected.get(row.id) !== row.input ||
      verified.has(row.id) ||
      !localPath(row.path) ||
      !allowed.has(keyOf(row.path))
    )
      continue
    try {
      await regular(row.path)
      if ((await fingerprint(row.path)) === row.checksum) verified.add(row.id)
    } catch {
      /* Missing or changed assets need user review. */
    }
  }
  return { verified: [...verified], review: [...expected.keys()].filter((k) => !verified.has(k)) }
}
export async function reviewImages(p: Project, granted: string[]) {
  const expected = new Map<string, string>(),
    done: Output[] = []
  const lib = p.ai?.images
  for (const j of lib?.jobs ?? []) {
    const key = JSON.stringify([j.digest, j.prompt, j.negative, j.settings])
    expected.set(j.id, key)
    if (stale(p, j)) continue
    const result = lib?.results.find((r) => r.job === j.id)
    const asset = p.mediaAssets.find((a) => a.id === result?.media)
    if (!result || !asset || asset.type !== 'image') continue
    done.push({ id: j.id, input: key, path: asset.absolutePath, checksum: result.hash })
  }
  return reusable(expected, done, granted)
}
