import { expect, test } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { decode, encode } from '../src/main/services/files'
import { active, contentLength, sequenceSettings } from '../src/shared/project'
import { cameraForClip } from '../src/shared/cinematic/clock'
import { calculateCameraTransform, calculateVisibleBounds } from '../src/shared/camera/optics'
import { snapshotForRender } from '../src/shared/render'
import { options } from '../src/shared/engine'
import { plan } from '../src/main/render/plan'
const cases = [
  ['Original', 300, 0],
  ['Cinematic', 300, 1],
  ['Parallax', 300, 1],
  ['Tracking', 300, 1],
  ['Shorts', 1800, 1],
  ['Growth', 16860, 90],
  ['Career_Safe', 27000, 131],
  ['Documentary', 36000, 150]
] as const
for (const [name, count, n] of cases)
  test.runIf(process.env.BARA_CAMERA_EXPORT === '1')(
    'Final input • ' + name,
    () => {
      const id = 'Camera_' + name,
        root = resolve('test-output/Camera42', id)
      const p = decode(readFileSync(join(root, id + '.barastudio'), 'utf8')),
        copy = decode(encode(p)),
        s = active(copy),
        f = sequenceSettings(copy),
        fps = f.frameRate.num / f.frameRate.den
      expect(contentLength(s)).toBe(count)
      const visuals = s.tracks.flatMap((t) => t.clips).filter((c) => c.type === 'image' || c.type === 'video')
      expect(visuals.filter((c) => c.camera?.direction).length).toBe(n)
      const excerpt = name === 'Growth' || name === 'Career_Safe',
        end = excerpt ? 300 : count
      const report = JSON.parse(
        readFileSync(join(root, 'Reports', excerpt ? id + '_Excerpt.json' : 'Render_Report.json'), 'utf8')
      )
      expect(report).toMatchObject({ status: 'completed', frames: end, validation: 'full' })
      expect(existsSync(join(root, 'Exports', id + (excerpt ? '_Excerpt' : '') + '.mp4'))).toBe(true)
      const render = plan(
        snapshotForRender({
          project: copy,
          output: options.parse({ name: id, width: f.width, height: f.height, fps: '30' }),
          range: { start: 0, end }
        })
      )
      expect(render.errors).toEqual([])
      for (const c of visuals) {
        const m = copy.mediaAssets.find((m) => m.id === c.assetId)!
        expect(existsSync(m.absolutePath)).toBe(true)
        if (!c.camera) continue
        const cam = cameraForClip(c, fps)!,
          src = { width: m.metadata.width!, height: m.metadata.height! }
        expect(cam.poses.length).toBeGreaterThan(0)
        expect(cam.direction?.clipId).toBe(c.id)
        if (c.startFrame < end)
          expect(render.video.some((item) => item.clip.camera?.id === cam.id)).toBe(true)
        for (const frame of [
          0,
          Math.floor(c.durationFrames / 2),
          c.durationFrames - 1,
          ...cam.poses.map((p) => p.frame)
        ]) {
          const t = calculateCameraTransform(c.transform, cam, frame, fps, src, f)
          expect(calculateVisibleBounds(t, src, f).covered).toBe(true)
        }
      }
    },
    120000
  )
