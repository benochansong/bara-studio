import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { stat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { detect, engineRoot } from '../src/main/engine/binary'
import { fingerprint } from '../src/main/proxy/library'
test('decode, probe and inspect long exports', async () => {
  const caps = await detect(engineRoot(process.cwd(), false)),
    ff = caps.ffmpeg!.path,
    fp = caps.ffprobe!.path
  const folder = 'reports/screenshots/Large/Frames'
  await mkdir(folder, { recursive: true })
  const file = 'reports/large-project-export.json'
  const previous = JSON.parse(await readFile(file, 'utf8')).slice(0, 5)
  expect(previous[0].hash).toBe(previous[1].hash)
  expect(previous[0].hash).toBe(previous[4].hash)
  for (const [id, name, start, end] of [
    ['Newssue_Economic_Test', 'Newssue_Economic_30min', 0, 54000],
    ['Balanced_Growth_LongForm_Test', 'Growth_Sample', 107820, 108000],
    ['KidoSong_Multi_Sequence_Test', 'Episodes_Sample', 5490, 5670]
  ] as const) {
    const path = join('test-output/Phase53', id, 'Exports', name + '.mp4')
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
    previous.push({
      file: path,
      start,
      end,
      hash: await fingerprint(path),
      bytes: (await stat(path)).size,
      frames: +v.nb_read_frames,
      duration: v.duration,
      audio: a?.duration ?? null,
      width: v.width,
      height: v.height,
      rate: v.avg_frame_rate,
      decoded: true
    })
  }
  for (const row of previous) {
    const frames = [0, row.frames / 2 - 1, row.frames / 2, row.frames - 1]
    for (const f of frames)
      execFileSync(
        ff,
        [
          '-v',
          'error',
          '-ss',
          String(f / 30),
          '-i',
          row.file,
          '-frames:v',
          '1',
          '-vf',
          'scale=384:216',
          '-y',
          join(folder, row.file.split('\\').at(-1) + '_' + String(f).padStart(5, '0') + '.png')
        ],
        { windowsHide: true }
      )
  }
  await writeFile(file, JSON.stringify(previous, null, 2))
}, 900000)
