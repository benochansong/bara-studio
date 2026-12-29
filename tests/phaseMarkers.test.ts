import { test, expect } from 'vitest'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { frameToSample, sampleToFrame } from '../src/shared/audio/clock'
import { ff } from './ttsRun'
const production = process.env.BARA_MARKER_PHASE === '40'
const folder = resolve(production ? 'test-output/Phase4_Markers' : 'test-output/Phase3_Markers'),
  silent = ['-v', 'error', '-nostdin']
const fp = resolve('resources/ffmpeg/win32-x64/ffprobe.exe')
test('Decode all 24 H264 + AAC marker clocks over twenty minutes', async () => {
  mkdirSync(folder, { recursive: true })
  const results = []
  for (const [num, den] of [
    [24000, 1001],
    [24, 1],
    [25, 1],
    [30000, 1001],
    [30, 1],
    [50, 1],
    [60000, 1001],
    [60, 1]
  ])
    for (const hz of [44100, 48000, 96000]) {
      const rate = { num, den },
        n = Math.round((1200 * num) / den),
        total = frameToSample(n, rate, hz)
      const frames = [0, ...(production ? [1] : []), 10, 30, 60, 180, 300, 600, 900]
        .map((s) => Math.round((s * num) / den))
        .concat(n - 2)
      const samples = frames.map((f) => frameToSample(f, rate, hz))
      const dest = join(folder, num + '-' + den + '-' + hz + '.mp4')
      if (!existsSync(dest)) {
        const proc = spawn(
          ff,
          [
            ...silent,
            '-f',
            'lavfi',
            '-i',
            'color=black:s=64x36:r=' + num + '/' + den,
            '-f',
            's16le',
            '-ar',
            String(hz),
            '-ac',
            '1',
            '-i',
            'pipe:0',
            '-vf',
            "drawbox=c=white:t=fill:enable='" +
              frames.map((f) => 'eq(n,' + f + ')').join('+') +
              "',trim=end_frame=" +
              n,
            '-c:v',
            'libx264',
            '-threads',
            '2',
            '-preset',
            'ultrafast',
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-n',
            dest
          ],
          { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] }
        )
        const end = once(proc, 'close')
        const blank = Buffer.alloc(hz * 2)
        for (let offset = 0; offset < total; offset += hz) {
          const length = Math.min(total - offset, hz)
          let data = blank.subarray(0, length * 2)
          for (const at of samples) {
            const i = at - offset
            if (i >= length || i + 300 <= 0) continue
            data = Buffer.from(data)
            for (let j = Math.max(-i, 0); j < 300 && j + i < length; j++)
              data.writeInt16LE(Math.round(23500 * Math.cos((2 * Math.PI * 1800 * j) / hz)), (i + j) * 2)
          }
          if (!proc.stdin.write(data)) await once(proc.stdin, 'drain')
        }
        proc.stdin.end()
        expect((await end)[0]).toBe(0)
      }
      const video = execFileSync(
        ff,
        [
          ...silent,
          '-i',
          dest,
          '-map',
          '0:v:0',
          '-vf',
          'scale=1:1,format=gray',
          '-fps_mode',
          'passthrough',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true }
      )
      const markers = Array.from(video).flatMap((v, i) => (v > 180 ? [i] : []))
      expect(video.length).toBe(n)
      expect(markers).toEqual(frames)
      const audio = spawn(ff, [...silent, '-i', dest, '-map', '0:a:0', '-f', 's16le', '-'], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'inherit']
      })
      const end = once(audio, 'close')
      let pos = 0
      const hits: number[] = []
      for await (const block of audio.stdout) {
        const data = block as Buffer
        for (const at of samples) {
          const i = at - pos
          if (i > data.length / 2 + hz / 10 || i < -hz / 10) continue
          for (let j = Math.max(0, i - hz / 10); j < Math.min(data.length / 2, i + hz / 10); j++)
            if (
              Math.abs(data.readInt16LE(2 * j)) > 8000 &&
              (!hits.length || pos + j - hits.at(-1)! > hz / 4)
            ) {
              hits.push(pos + j)
              break
            }
        }
        pos += data.length / 2
      }
      expect((await end)[0]).toBe(0)
      const timing = JSON.parse(
        execFileSync(
          fp,
          [
            '-v',
            'error',
            '-select_streams',
            'a',
            '-read_intervals',
            '%+#1',
            '-show_packets',
            '-show_streams',
            '-of',
            'json',
            dest
          ],
          { windowsHide: true }
        ).toString()
      )
      expect(hits).toHaveLength(frames.length)
      const deltas = hits.map((x, i) => sampleToFrame(x, rate, hz) - markers[i])
      const max = Math.max(...deltas.map(Math.abs))
      const row = {
        rate,
        hz,
        n,
        total,
        frames,
        hits,
        deltas,
        max,
        extraSamples: pos - total,
        firstPts: timing.packets[0].pts,
        skip: timing.packets[0].side_data_list?.[0].skip_samples,
        audioDuration: timing.streams[0].duration
      }
      results.push(row)
      console.log(num, den, hz, max, row.extraSamples)
      writeFileSync(join(folder, 'Results.json'), JSON.stringify(results, null, 2))
      expect(max).toBeLessThanOrEqual(1)
    }
}, 7200000)
