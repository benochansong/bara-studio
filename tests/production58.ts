import { join, resolve } from 'node:path'
import { copyFile, writeFile, readFile, stat } from 'node:fs/promises'
import { example } from './e2e/bilingual'
import { decode, encode, rebase } from '../src/main/services/files'
import { upsert } from '../src/shared/animation/commands'
import { empty } from '../src/shared/animation/model'
export async function production58(root: string) {
  const p = decode(await readFile(await example(root), 'utf8'))
  const path = join(root, '편집 검증.barastudio')
  const demo = decode(
    await readFile(
      resolve(process.env.BARA58_SCENE ?? 'test-output/Studio57-FKKpUO/Kinetic.barastudio'),
      'utf8'
    )
  )
  const seq = p.sequences[0]
  p.name = '편집 검증'
  const title = seq.tracks.find((t) => t.id === 'V4')!.clips[0]
  title.animation = empty()
  upsert(title.animation, 'rotation', 0, -1)
  upsert(title.animation, 'rotation', 90, 0)
  for (const chart of seq.tracks.find((t) => t.id === 'V3')!.clips)
    Object.assign(chart.transform, { scaleX: 72, scaleY: 72, y: -115 })
  const sync = seq.tracks.find((t) => t.id === 'A1')!
  sync.clips = []
  for (const asset of demo.mediaAssets) {
    const dest = join(root, 'Media', asset.type === 'audio' ? '동기 신호.wav' : '동력 전달.mp4')
    await copyFile(asset.absolutePath, dest)
    asset.absolutePath = dest
    asset.modifiedAt = (await stat(dest)).mtime.toISOString()
    p.mediaAssets.push(asset)
    const c = demo.sequences[0].tracks.flatMap((t) => t.clips).find((c) => c.assetId === asset.id)!
    if (asset.type === 'video') {
      c.startFrame = 900
      c.durationFrames = 900
      c.sourceInFrame = 900
      c.sourceOutFrame = 1800
      c.trackId = 'V1'
      seq.tracks.find((t) => t.id === 'V1')!.clips.push(c)
    } else sync.clips.push(c)
  }
  const content = encode(rebase(p, path))
  decode(content)
  await writeFile(path, content)
  return path
}
