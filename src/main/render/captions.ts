import { writeFile, rename, unlink, lstat } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { serialize } from '../../shared/subtitles/formats'
import { outputTracks } from '../../shared/subtitles/renderer'
import type { RenderPlan } from '../../shared/render'
import { run, flags, restricted, Fault } from '../engine/runner'
import { commit, exists } from '../engine/output'
export function sidecars(p: RenderPlan, target: string) {
  const b = p.captions,
    mode = b?.mode
  if (!b || !mode || mode === 'burn' || mode === 'off') return []
  const tracks = outputTracks(b).filter((t) =>
    t.cues.some(
      (c) => c.text.trim() && !c.disabled && c.startFrame < p.range.end && c.endFrame > p.range.start
    )
  )
  return tracks.map((t, i) => {
    const lang = t.languageCode.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 20) || 'und'
    const ext = mode === 'vtt' ? 'vtt' : 'srt'
    const file =
      target.slice(0, -extname(target).length) +
      (tracks.length > 1 ? '.' + (i + 1) + '.' + lang : '') +
      '.' +
      ext
    const record = {
      ...t,
      cues: t.cues.map((c) => {
        const speaker = b.speakers.find((s) => s.id === c.speakerId)
        return speaker ? { ...c, metadata: { ...c.metadata, voice: speaker.name } } : c
      })
    }
    return { lang, file, ext, text: serialize(record, ext, p.settings.frameRate, p.range) }
  })
}
export async function publishCaptions(
  p: RenderPlan,
  ff: string,
  work: string,
  out: string,
  target: string,
  signal: AbortSignal
) {
  const refs = sidecars(p, target)
  const files = [] as { file: string; temp: string }[]
  for (const [i, s] of refs.entries()) {
    const temp = join(work, 'part_' + String(i).padStart(6, '0') + '.' + s.ext)
    await writeFile(temp, s.text, { flag: 'wx' })
    files.push({ file: s.file, temp })
  }
  if (refs.length && p.captions?.mode === 'embed') {
    const dest = join(work, 'part_999999.' + p.output.format)
    await run(
      ff,
      [
        ...flags,
        ...restricted,
        '-i',
        out,
        ...files.flatMap((s) => [...restricted, '-f', 'srt', '-i', s.temp]),
        '-map',
        '0',
        ...refs.flatMap((_, i) => ['-map', i + 1 + ':s:0']),
        '-c',
        'copy',
        '-c:s',
        p.output.format === 'mkv' ? 'srt' : 'mov_text',
        ...refs.flatMap((v, i) => [
          '-metadata:s:s:' + i,
          'language=' +
            ({ ko: 'kor', en: 'eng', fr: 'fra', ja: 'jpn', zh: 'zho', de: 'deu', es: 'spa' }[
              v.lang.split('-')[0]
            ] ?? (v.lang.length === 3 ? v.lang : 'und'))
        ]),
        dest
      ],
      { signal }
    )
    await rename(dest, out)
    return []
  }
  return files
}
export async function publishMovie(
  out: string,
  target: Parameters<typeof commit>[1],
  files: { file: string; temp: string }[]
) {
  const done: { file: string; ino: number; mtime: number }[] = []
  try {
    for (const s of files) {
      if (await exists(s.file)) throw new Fault('collision')
      await commit(s.temp, { file: s.file })
      const info = await lstat(s.file)
      done.push({ file: s.file, ino: info.ino, mtime: info.mtimeMs })
    }
    await commit(out, target)
  } catch (e) {
    for (const f of done) {
      const stat = await lstat(f.file).catch(() => undefined)
      if (stat?.ino === f.ino && stat.mtimeMs === f.mtime) await unlink(f.file).catch(() => {})
    }
    throw e
  }
}
