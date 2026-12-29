import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { decode, encode, rebase } from '../../src/main/services/files'
import { empty } from '../../src/shared/animation/model'
import { upsert } from '../../src/shared/animation/commands'
import { makeCue } from '../../src/shared/subtitles/model'
import { languages } from '../../src/shared/i18n/model'
export async function example(root: string) {
  const file = join(root, 'Language.barastudio')
  const read = async (name: string, folder = '') =>
    decode(await readFile(resolve('test-output', folder, name, name + '.barastudio'), 'utf8'))
  const p = await read('BARA_SUBTITLE_DEMO')
  p.name = 'Language'
  p.contentLanguages = languages('ko-KR', 'en-US')
  p.mediaAssets = p.mediaAssets.filter((a) => a.name !== 'Music.wav')
  await mkdir(join(root, 'Media'))
  for (const a of p.mediaAssets) {
    const path = join(root, 'Media', a.originalName)
    await copyFile(a.absolutePath, path)
    a.absolutePath = path
    a.modifiedAt = (await stat(path)).mtime.toISOString()
  }
  const s = p.sequences[0]
  for (const t of s.tracks) {
    t.clips = t.clips.filter((c) => c.startFrame < 900 && t.id !== 'A2')
    for (const c of t.clips)
      if (c.startFrame + c.durationFrames > 900) {
        c.durationFrames = 900 - c.startFrame
        c.sourceOutFrame = c.sourceInFrame + c.durationFrames
      }
  }
  s.transitions = s.transitions?.slice(0, 5)
  const image = s.tracks.find((t) => t.id === 'V1')!.clips[0]
  image.animation = empty()
  upsert(image.animation, 'rotation', 0, -1)
  upsert(image.animation, 'rotation', 149, 1)
  for (const [i, name] of ['Data_BarChart', 'Data_NumberCounter'].entries()) {
    const g = (await read(name, 'Data44')).sequences[0].tracks.find((t) => t.id === 'V3')!.clips[0]
    g.startFrame = 300 * (i + 1)
    s.tracks.find((t) => t.id === 'V3')!.clips.push(g)
  }
  const b = s.captions!
  b.dual = 'secondaryAbove'
  const [ko, en] = b.tracks
  ko.cues = ko.cues.slice(0, 6)
  en.cues = ko.cues.map((c, i) => {
    delete c.linkedCueIds
    return makeCue(en.id, 'Editing in two languages · ' + (i + 1), c.startFrame, c.endFrame)
  })
  ko.visible = en.visible = true
  const data = encode(rebase(p, file))
  decode(data)
  await writeFile(file, data)
  return file
}
