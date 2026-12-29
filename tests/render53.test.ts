import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { join, resolve, relative } from 'node:path'
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { active, newProject, contentLength, type Project } from '../src/shared/project'
import { inspectMedia } from '../src/main/media/analysis'
import { engineRoot, detect } from '../src/main/engine/binary'
import { decode, encode, rebase } from '../src/main/services/files'
import { collect } from '../src/main/large/archive'
import { compound, nest } from '../src/renderer/src/large/sequences'
import { makeSequence } from '../src/renderer/src/timeline/commands'
import { place } from '../src/renderer/src/timeline/factory'
import { captions } from './fixture53'
import { example } from './examplePipeline'
import { fingerprint } from '../src/main/proxy/library'
const parent = 'test-output/Phase53'
test('product render of chapters, compound, synced boundary, archive and restored media', async () => {
  const caps = await detect(engineRoot(process.cwd(), false)),
    ff = caps.ffmpeg!.path,
    fp = caps.ffprobe!.path
  const reports: Record<string, unknown>[] = []
  async function render(p: Project, id: string, output: string, start: number, end: number) {
    const dir = resolve(parent, id)
    await mkdir(dir, { recursive: true })
    const file = join(dir, id + '.barastudio')
    if (!existsSync(file)) await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
    const saved = decode(await readFile(file, 'utf8'))
    expect(contentLength(active(saved))).toBe(contentLength(active(p)))
    await example(
      id,
      () => {},
      [[output, { width: 1920, height: 1080, fps: '30', speed: 'veryfast' }, end, [], start]],
      false,
      undefined,
      parent,
      { hardware: false }
    )
    const path = join(dir, 'Exports', output + '.mp4')
    const entries = JSON.parse(
      execFileSync(fp, ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', path], {
        windowsHide: true,
        encoding: 'utf8'
      })
    ).streams
    const v = entries.find((x: { codec_type: string }) => x.codec_type === 'video')
    const a = entries.find((x: { codec_type: string }) => x.codec_type === 'audio')
    expect(+v.nb_read_frames).toBe(end - start)
    expect([v.width, v.height, v.avg_frame_rate]).toEqual([1920, 1080, '30/1'])
    execFileSync(ff, ['-loglevel', 'error', '-xerror', '-i', path, '-f', 'null', '-'], { windowsHide: true })
    const hash = await fingerprint(path)
    reports.push({
      file: relative('.', path),
      hash,
      bytes: (await stat(path)).size,
      start,
      end,
      frames: +v.nb_read_frames,
      duration: v.duration,
      audio: a?.duration,
      width: v.width,
      height: v.height,
      rate: v.avg_frame_rate,
      decoded: true
    })
    await writeFile('reports/large-project-export.json', JSON.stringify(reports, null, 2))
    return hash
  }
  const root = resolve(parent, 'Large_Project_Archive_Test')
  await mkdir(root, { recursive: true })
  let p = newProject('Timeline Virtualization')
  for (let i = 0; i < 2; i++) {
    const dir = join(root, 'Source' + i)
    await mkdir(dir, { recursive: true })
    const path = join(dir, 'same.mp4')
    if (!existsSync(path))
      execFileSync(
        ff,
        [
          '-v',
          'error',
          '-f',
          'lavfi',
          '-i',
          'testsrc2=s=1280x720:r=30:d=3',
          '-f',
          'lavfi',
          '-i',
          'aevalsrc=if(lt(mod(t\\,1)\\,0.01)\\,0.1\\,0):s=48000:d=3',
          '-vf',
          'hue=h=' + i * 155,
          '-c:v',
          'libx264',
          '-c:a',
          'aac',
          path
        ],
        { windowsHide: true }
      )
    const asset = await inspectMedia(path)
    Object.assign(asset.metadata, {
      duration: 3,
      width: 1280,
      height: 720,
      frameRate: 30,
      codec: 'h264',
      hasAudio: true
    })
    asset.id = 'a' + i
    asset.preview = 'supported'
    p.mediaAssets = [...p.mediaAssets, asset]
    for (const c of place(p, {
      start: i * 90,
      mode: 'bothAV',
      video: 'V1',
      audio: 'A1',
      seconds: 3,
      payload: { kind: 'bara-media', projectId: p.id, assetIds: [asset.id] }
    }))
      active(p)
        .tracks.find((t) => t.id === c.trackId)!
        .clips.push(c)
  }
  captions(active(p), 2, 180)
  await render(p, 'Timeline_Virtualization_Test', 'Timeline_Virtualization_Test', 0, 180)
  const c = compound(
    p,
    active(p).tracks.flatMap((t) => t.clips.map((c) => c.id)),
    'Unit'
  )
  await render(c, 'Compound_Clip_Test', 'Compound_Clip_Render_Test', 0, 180)
  const top = makeSequence('Collection', p.settings, 1, 1)
  const base = { ...c, sequences: [...c.sequences, top], activeSequenceId: top.id }
  p = nest(nest(base, active(c).id, 0), active(c).id, 180)
  const hash = await render(p, 'Nested_Sequence_Test', 'Nested_Sequence_Render_Test', 0, 360)
  const archive = await collect(root, p, async (id) => {
    const a = p.mediaAssets.find((a) => a.id === id)!
    return { asset: a, path: a.absolutePath }
  })
  const restored = decode(await readFile(archive, 'utf8'))
  expect(new Set(restored.mediaAssets.map((a) => a.absolutePath)).size).toBe(2)
  expect(await render(restored, 'Archive_Verification', 'Archive_Restore', 0, 360)).toBe(hash)
  const offset = 323820
  const long = { ...c, activeSequenceId: active(c).id }
  const { instanceEdit } = await import('../src/renderer/src/large/sequences')
  const tail = instanceEdit(long, active(c).instances![0].id, 'move', offset)
  active(tail).captions!.tracks[0].cues = active(tail).captions!.tracks[0].cues.map((x) => ({
    ...x,
    startFrame: x.startFrame + offset,
    endFrame: x.endFrame + offset
  }))
  await render(tail, 'Long_Form_Sync_Test', 'Long_Form_Sync_Test', offset, 324000)
}, 1800000)
