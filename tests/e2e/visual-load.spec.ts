import { test, expect } from '@playwright/test'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { initialTransform, active, newProject, clipSchema } from '../../src/shared/project'
import { inspectMedia } from '../../src/main/media/analysis'
import { rebase, encode } from '../../src/main/services/files'
import { launch } from './helpers'
import { picker, quit } from './studio'
test('real paused redraw with five video and ten image layers', async ({}, info) => {
  test.setTimeout(85000)
  const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
  const movies = resolve('test-output/BARA_STUDIO_TRANSFORM_TEST/Exports'),
    prefix = 'BARA_STUDIO_TRANSFORM_TEST'
  test.skip(!existsSync(join(movies, prefix + '_4K.mp4')) || !existsSync(ff), 'Requires render fixtures')
  const folder = info.outputPath('Media'),
    project = info.outputPath('load.barastudio')
  await mkdir(folder, { recursive: true })
  const p = newProject('Visual layers'),
    s = active(p),
    track = s.tracks[0]
  s.tracks = []
  for (const [i, file] of ['HD.mp4', 'UHD.mp4', 'Card.png', 'Card UHD.png'].entries()) {
    const target = join(folder, file),
      uhd = i % 2 === 1
    if (i < 2) await copyFile(join(movies, prefix + (uhd ? '_4K' : '') + '.mp4'), target)
    else {
      const png = resolve('test-output/BARA_STUDIO_TRANSFORM_TEST/Media/Card 2.png')
      if (uhd)
        execFileSync(
          ff,
          ['-v', 'error', '-n', '-i', png, '-vf', 'scale=3840:2160', '-frames:v', '1', target],
          { windowsHide: true }
        )
      else await copyFile(png, target)
    }
    const asset = await inspectMedia(target)
    Object.assign(asset.metadata, {
      width: uhd ? 3840 : 1920,
      height: uhd ? 2160 : 1080,
      ...(i < 2 ? { duration: 2, frameRate: 30, hasAudio: true } : {})
    })
    asset.preview = 'supported'
    p.mediaAssets.push(asset)
  }
  for (let i = 0; i < 15; i++) {
    const img = i >= 5,
      asset = p.mediaAssets[img ? (i === 14 ? 3 : 2) : i === 4 ? 1 : 0]
    const id = 'V' + (i + 1)
    const t = {
      ...initialTransform,
      scaleX: img ? 72 : 20,
      scaleY: img ? 72 : 20,
      x: 384 * ((i % 5) - 2),
      y: img ? Math.floor(i / 5) * 300 - 620 : 300,
      rotation: img ? (i - 9) * 3 : 0
    }
    const clip = clipSchema.parse({
      id: 'c' + i,
      name: asset.name,
      type: asset.type,
      enabled: true,
      transform: t,
      trackId: id,
      assetId: asset.id,
      sourceInFrame: 0,
      sourceOutFrame: 60,
      startFrame: 0,
      durationFrames: 60,
      effects: [],
      keyframes: []
    })
    s.tracks.unshift({ ...track, id, clips: [clip] })
  }
  await writeFile(project, encode(rebase(p, project)))
  const { app, page, errors } = await launch(info.outputPath('profile'))
  try {
    await picker(app, [project])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
        return { response: 1, checkboxChecked: false }
      }
    })
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.keyboard.press('Control+o')
    const canvas = page.locator('[data-testid=canvas] canvas')
    await expect(page.locator('[data-testid=canvas] video')).toHaveCount(5, { timeout: 15000 })
    await expect
      .poll(
        () =>
          canvas.evaluate(
            (el: HTMLCanvasElement) => el.getContext('2d')!.getImageData(192, 220, 1, 1).data[1]
          ),
        { timeout: 18000 }
      )
      .toBeGreaterThan(50)
    const box = (await canvas.boundingBox())!
    const x = box.x + box.width * 0.1,
      y = box.y + box.height * 0.2
    await page.mouse.click(x, y)
    await expect(page.locator('.tfTitle')).toContainText('Card')
    const start = performance.now()
    for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowRight')
    const ms = performance.now() - start
    await expect(page.locator('[data-transform-field=x]')).toHaveValue('217')
    const memory = await app.evaluate(({ app }) =>
      app.getAppMetrics().map((p) => ({ kind: p.type, workingSet: p.memory.workingSetSize }))
    )
    await writeFile('verification/transform/load.json', JSON.stringify({ ms, steps: 25, memory }, null, 2))
    await page.screenshot({ path: 'verification/transform/load.png' })
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
