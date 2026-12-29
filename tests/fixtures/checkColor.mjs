import { inspect } from './continuity.mjs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { writeFileSync, readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder = 'verification/color/',
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const run = (path, args) =>
  execFileSync(ff, ['-v', 'error', '-y', '-i', path, ...args], {
    windowsHide: true,
    maxBuffer: 48 * 1024 ** 2
  })
const results = [],
  out = { results }
for (const [key, n] of [
  ['GRADING_DEMO', 1800],
  ['PRESET_SHOWCASE', 2400],
  ['MATCH_100', 15000],
  ['STRESS_TEST', 500],
  ['VIDEO', 60]
]) {
  const name = 'BARA_COLOR_' + key,
    root = join('test-output', name, 'Exports')
  for (const file of readdirSync(root).filter((x) => x.endsWith('.mp4'))) {
    const path = join(root, file),
      streams = JSON.parse(
        execFileSync(
          ff.replace('ffmpeg.exe', 'ffprobe.exe'),
          ['-v', 'error', '-show_streams', '-of', 'json', path],
          { windowsHide: true }
        )
      ).streams
    const {
      width,
      height,
      nb_frames,
      avg_frame_rate,
      duration,
      color_primaries,
      color_space,
      color_transfer,
      color_range,
      pix_fmt
    } = streams.find((v) => v.codec_type === 'video')
    const row = {
      file,
      width,
      height,
      nb_frames,
      avg_frame_rate,
      duration,
      color_primaries,
      color_space,
      color_transfer,
      color_range,
      pix_fmt,
      audio: streams.find((v) => v.codec_type === 'audio')?.duration
    }
    console.log(JSON.stringify(row))
    if (file === name + '.mp4') {
      const c = inspect(name, n, n === 1800)
      Object.assign(row, c)
      assert(!c.blacks.length)
      if (n === 1800) assert(c.lags.every((x) => Math.abs(x.offset) < 5 && x.peak > 0.94))
      if (n === 60) {
        const a = run(path, [
          '-an',
          '-vf',
          'scale=128:72:in_color_matrix=bt709:out_range=full,format=rgb24',
          '-f',
          'rawvideo',
          '-'
        ])
        let err = 0
        for (let i = 0; i < a.length; i += 3)
          err += Math.max(a[i], a[i + 1], a[i + 2]) - Math.min(a[i], a[i + 1], a[i + 2])
        row.chroma = (err * 3) / a.length
        console.log('Mean channel spread', row.chroma)
        assert(row.chroma < 2)
      }
      if (n === 1800 || n === 2400) {
        run(path, [
          '-an',
          '-vf',
          `select='eq(mod(n,${n === 1800 ? 150 : 30}),${n === 1800 ? 75 : 15})',scale=in_color_matrix=bt709:out_range=full,format=rgb24,scale=${n === 1800 ? 480 : 240}:-1,tile=${n === 1800 ? '3x4' : '8x10'}`,
          '-frames:v',
          '1',
          folder + (n === 1800 ? 'scenes' : 'looks') + '.png'
        ])
      }
      if (n === 15000) {
        const bytes = run(path, [
          '-an',
          '-vf',
          "select='eq(mod(n,150),75)',scale=192:108:in_color_matrix=bt709:out_range=full,format=rgb24",
          '-fps_mode',
          'passthrough',
          '-f',
          'rawvideo',
          '-'
        ])
        const { before, ref } = JSON.parse(readFileSync(folder + 'match.json', 'utf8'))
        const s = Array.from({ length: 256 }, (_, i) => {
          let x = i / 255
          x = x < 0.081 ? x / 4.5 : ((x + 0.099) / 1.099) ** (1 / 0.45)
          return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
        })
        assert.equal(bytes.length, 100 * 192 * 108 * 3)
        const after = before.map((_, i) => {
          let y = 0,
            n = 0
          for (let p = i * 192 * 108 * 3; p < (i + 1) * 192 * 108 * 3; p += 3) {
            const r = s[bytes[p]],
              g = s[bytes[p + 1]],
              b = s[bytes[p + 2]]
            if (Math.max(r, g, b) < 5 / 255) continue
            n++
            y += r * 0.2126 + g * 0.7152 + b * 0.0722
          }
          return y / n
        })
        const metric = (a) => {
          const avg = a.reduce((s, v) => s + v, 0) / a.length
          return {
            avg,
            sd: Math.sqrt(a.reduce((s, v) => s + (v - avg) ** 2, 0) / a.length),
            mae: a.reduce((s, v) => s + Math.abs(v - ref.mean), 0) / a.length
          }
        }
        out.match = { before: metric(before), after: metric(after) }
        console.log(out.match)
      }
    }
    const count =
      file === name + '.mp4'
        ? n
        : { '4K': 48, QHD: 50, vertical: 100, square: 120, fraction: 150 }[
            file.split('_').pop().split('.')[0]
          ]
    assert.equal(+row.nb_frames, count)
    assert(Math.abs(+row.audio - +row.duration) < 0.025)
    results.push(row)
  }
}
writeFileSync(folder + 'outputs.json', JSON.stringify(out, null, 2))
assert(
  results.every(
    (x) =>
      x.color_space === 'bt709' &&
      x.color_primaries === 'bt709' &&
      x.color_transfer === 'bt709' &&
      x.color_range === 'tv'
  )
)
assert(out.match.before.mae > out.match.after.mae)
