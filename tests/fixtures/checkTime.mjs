import { resolve, join } from 'node:path'
import { readdirSync, writeFileSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
const root = resolve('verification/time')
const run = (args, probe = false) =>
  execFileSync(
    resolve('resources/ffmpeg/win32-x64', probe ? 'ffprobe.exe' : 'ffmpeg.exe'),
    ['-v', 'error', ...args],
    { windowsHide: true, maxBuffer: 380000000 }
  )
const result = {}
for (const id of [
  'BARA_TIME_REMAP_DEMO',
  'BARA_DURATION_MATCH_TEST',
  'BARA_SPEED_AUDIO_TEST',
  'BARA_TIME_LONGFORM'
]) {
  const dir = resolve('test-output', id, 'Exports')
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mp4'))) {
    const file = join(dir, f)
    const meta = JSON.parse(run(['-show_streams', '-of', 'json', file], true))
    const [v, a] = meta.streams
    const pcm = run(['-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'])
    const wave = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4)
    const r = (result[f] = {
      width: v.width,
      height: v.height,
      fps: v.avg_frame_rate,
      frames: +v.nb_frames,
      codec: v.codec_name,
      video: +v.duration,
      audio: +a.duration,
      v0: v.start_time,
      a0: a.start_time,
      hz: a.sample_rate,
      channels: a.channels,
      decodedSamples: wave.length,
      padding: wave.length - Math.round(a.duration * 48000)
    })
    const packets = JSON.parse(
      run(
        ['-show_packets', '-show_entries', 'packet=stream_index,pts_time,duration_time', '-of', 'json', file],
        true
      )
    ).packets
    r.pts = [0, 1].map((k) => {
      const list = packets.filter((x) => x.stream_index === k).sort((a, b) => a.pts_time - b.pts_time)
      let gap = 0
      for (let j = 1; j < list.length; j++)
        gap = Math.max(gap, Math.abs(list[j].pts_time - list[j - 1].pts_time - list[j - 1].duration_time))
      return {
        start: +list[0].pts_time,
        end: +list.at(-1).pts_time + +list.at(-1).duration_time,
        gap,
        count: list.length
      }
    })
    if (f === id + '.mp4') {
      const decoder = spawn(
        resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
        [
          '-v',
          'error',
          '-i',
          file,
          '-an',
          '-vf',
          'scale=160:90:flags=area',
          '-pix_fmt',
          'gray',
          '-f',
          'rawvideo',
          '-'
        ],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] }
      )
      const done = new Promise((resolve) => decoder.once('close', resolve))
      let tail = Buffer.alloc(0)
      const frames = []
      let black = 0
      for await (const part of decoder.stdout) {
        const buf = Buffer.concat([tail, part])
        let k = 0
        for (; k + 14400 <= buf.length; k += 14400) {
          let val = 0
          for (let j = 0; j < 10; j++) if (buf[k + 29 * 160 + 10 + j * 6] > 120) val += 1 << j
          frames.push(val)
          if (!buf.subarray(k, k + 14400).some((x) => x > 32)) black++
        }
        tail = buf.subarray(k)
      }
      if ((await done) !== 0 || tail.length) throw Error('decode')
      r.black = black
      r.decoded = frames.length
      r.first = frames[0]
      r.last = frames.at(-1)
      writeFileSync(join(root, id + '.json'), JSON.stringify(frames))
      if (id === 'BARA_TIME_REMAP_DEMO') {
        r.scenes = Array.from({ length: 12 }, (_, i) =>
          [0, 1, 2, 29, 30, 45, 74, 75, 76, 105, 149].map((n) => frames[i * 150 + n])
        )
        run([
          '-y',
          '-i',
          file,
          '-vf',
          'select=eq(mod(n\\,150)\\,73),scale=480:270,tile=3x4',
          '-frames:v',
          '1',
          join(root, 'scenes.png')
        ])
      }
      if (id === 'BARA_SPEED_AUDIO_TEST') {
        r.frequency = Array.from({ length: 8 }, (_, i) => {
          const hz = []
          for (const s of [0.2, 2.2, 3.6]) {
            let z = 0,
              power = 0
            const start = Math.round((i * 5 + s) * 48000)
            for (let k = start; k < start + 24000; k++) {
              power += wave[k] ** 2
              if (wave[k] <= 0 && wave[k + 1] > 0) z++
            }
            let peak = 0,
              frequency = 0
            for (let f = 100; f <= 1100; f += 2) {
              const c = 2 * Math.cos((Math.PI * 2 * f) / 48000)
              let a = 0,
                b = 0
              for (let j = start; j < start + 24000; j++) {
                const next = wave[j] + c * a - b
                b = a
                a = next
              }
              const intensity = a * a + b * b - c * a * b
              if (intensity > peak) {
                peak = intensity
                frequency = f
              }
            }
            hz.push({ dominant: frequency, zeroCrossingHz: 2 * z, rms: Math.sqrt(power / 24000) })
          }
          return hz
        })
      } else {
        const points = []
        for (const t of [
          1,
          5,
          Math.round(v.duration * 0.5),
          Math.round(v.duration) - 2,
          Math.round(v.duration) - 1
        ]) {
          const origin = t * 48000
          let top = -Infinity,
            shift = 0
          for (let d = -1800; d <= 1800; d++) {
            let sum = 0
            for (let j = 0; j < 1200; j += 3)
              sum += wave[origin + j + d] * Math.sin((2 * Math.PI * 1800 * j) / 48000)
            if (sum > top) {
              top = sum
              shift = d
            }
          }
          points.push({ t, shift, top })
        }
        r.sync = points
      }
    }
    console.log(f, r.frames, r.last, r.padding, r.black)
    writeFileSync(join(root, 'outputs.json'), JSON.stringify(result, null, 2))
  }
}
