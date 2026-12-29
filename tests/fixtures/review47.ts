import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Project } from '../../src/shared/project'
import { outputKey } from '../../src/shared/production/pipeline'

// The exact local #43 illustration was reviewed visually for this offline test.
// No storyboard survives on this sequence. Keep the source file and all timeline edits intact.
export function reviewedFactory(input: Project) {
  const p = structuredClone(input)
  const hash = 'ed686145a0ffc1bab3a2fe1888bc1877ab5145ca4cb2bd1a37bb91cf96c0bca5'
  const image = p.ai?.images?.results.find((x) => x.hash === hash)
  const asset = p.mediaAssets.find((m) => m.id === image?.media)
  if (
    !image ||
    !asset ||
    image.status !== 'Review' ||
    image.locked ||
    image.flags.length ||
    asset.source.type !== 'aiGenerated' ||
    createHash('sha256').update(readFileSync(asset.absolutePath)).digest('hex') !== hash
  )
    throw Error('Unreviewed fixture')
  image.notes =
    '47 · 로컬 출력 시험용 삽화 검토. 노란색 설비와 지게차가 있는 공장 내부. 실제 현장 자료가 아님. 게시 권한은 별도 확인.'
  image.status = 'Approved'
  if (outputKey(input) !== outputKey(p)) throw Error('Render inputs changed')
  return p
}
