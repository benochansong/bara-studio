import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { active, sequenceSettings } from '../src/shared/project'
import { decode } from '../src/main/services/files'
import { calculateCameraTransform, sourcePoint } from '../src/shared/camera/optics'
import { ff, locationAt } from './fixtures/cameraPlate'
test.runIf(process.env.BARA_CAMERA_EXPORT === '1')(
  'Check all decoded frames against shared preview projections',
  () => {
    const frames = new Map<string, Buffer>(),
      report: unknown[] = []
    for (const id of [
      'Camera_Original',
      'Camera_Cinematic',
      'Camera_Parallax',
      'Camera_Tracking',
      'Camera_Shorts'
    ]) {
      const root = resolve('test-output/Camera42', id),
        p = decode(readFileSync(join(root, id + '.barastudio'), 'utf8')),
        s = active(p),
        c = s.tracks.flatMap((t) => t.clips).find((c) => c.type === 'image' || c.type === 'video')!,
        f = sequenceSettings(p)
      const probe = JSON.parse(readFileSync(join(root, 'Reports', 'FFprobe_Result.json'), 'utf8')),
        v = probe.streams[0],
        audio = probe.streams[1]
      expect([v.codec_name, v.r_frame_rate, v.width, v.height, +v.nb_frames]).toEqual([
        'h264',
        '30/1',
        f.width,
        f.height,
        c.durationFrames
      ])
      expect([audio.codec_name, +audio.sample_rate, +audio.duration, +v.duration]).toEqual([
        'aac',
        48000,
        c.durationFrames / 30,
        c.durationFrames / 30
      ])
      const w = f.width / 8,
        h = f.height / 8,
        bytes = w * h * 3
      const media = join(root, 'Exports', id + '.mp4'),
        data = execFileSync(
          ff,
          [
            '-v',
            'error',
            '-xerror',
            '-i',
            media,
            '-vf',
            'scale=' + w + ':' + h + ':flags=area',
            '-f',
            'rawvideo',
            '-pix_fmt',
            'rgb24',
            'pipe:1'
          ],
          { maxBuffer: bytes * (c.durationFrames + 1), windowsHide: true }
        )
      expect(data.length).toEqual(c.durationFrames * bytes)
      if (c.type === 'image') frames.set(id, data)
      let edge = 0,
        lost = 0,
        max = 0,
        tracking = 0
      const keys = [
        0,
        Math.floor(c.durationFrames / 2),
        c.durationFrames - 1,
        ...(c.camera?.poses ?? []).map((k) => k.frame)
      ]
      const samples = []
      for (let n = 0; n < c.durationFrames; n++) {
        let x = 0,
          y = 0,
          count = 0
        for (let i = 0; i < w * h; i++) {
          const off = n * bytes + i * 3,
            r = data[off],
            g = data[off + 1],
            b = data[off + 2]
          if ((i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) && r + g + b < 15) edge++
          if (r > 165 && g > 70 && r - g > 42 && g - b > 30) {
            x += (i % w) + 0.5
            y += Math.floor(i / w) + 0.5
            count++
          }
        }
        if (!count) {
          lost++
          continue
        }
        x /= count * w
        y /= count * h
        const src = { width: 1280, height: 720 },
          pt = locationAt(c.type === 'video' ? n : 75),
          tr = c.camera ? calculateCameraTransform(c.transform, c.camera, n, 30, src, f) : c.transform,
          expected = sourcePoint(tr, src, f, pt)
        const err = Math.hypot(x - expected.x / f.width, y - expected.y / f.height)
        max = Math.max(max, err)
        tracking = Math.max(tracking, Math.abs(x - 0.5))
        if (keys.includes(n)) samples.push({ n, x, y, err })
      }
      report.push({ id, max, edge, lost, tracking, samples })
      console.log(id, max, edge, lost, tracking)
      expect(edge).toBe(0)
      expect(lost).toBe(0)
      expect(max).toBeLessThan(id === 'Camera_Parallax' ? 0.025 : 0.012)
      if (id === 'Camera_Shorts') expect(tracking).toBeLessThan(0.12)
    }
    const delta = (a: Buffer, b: Buffer) => {
      let s = 0
      for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i])
      return s / a.length
    }
    const cinematic = frames.get('Camera_Cinematic')!,
      motion = delta(frames.get('Camera_Original')!, cinematic),
      depth = delta(cinematic, frames.get('Camera_Parallax')!)
    writeFileSync('test-output/Camera42/Checks.json', JSON.stringify({ report, motion, depth }, null, 2))
    expect(motion).toBeGreaterThan(1)
    expect(depth).toBeGreaterThan(0.025)
  },
  600000
)
