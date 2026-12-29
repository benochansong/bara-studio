import { test, expect } from '@playwright/test'
import { mkdir, copyFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { inspectMedia } from '../../src/main/media/analysis'
import { rebase, encode } from '../../src/main/services/files'
import { initialTransform, newProject, active, clipSchema } from '../../src/shared/project'
import { empty } from '../../src/shared/animation/model'
import { upsert } from '../../src/shared/animation/commands'
import { launch } from './helpers'
import { picker, quit } from './studio'
for (const count of [10, 50])
  test(count + ' animated image layers at 1080p', async ({}, info) => {
    const src = resolve('test-output/BARA_STUDIO_ANIMATION_TEST/Media/Beacon.png')
    test.skip(!existsSync(src), 'Requires generated animation example')
    const dir = info.outputPath('Media'),
      file = info.outputPath('layers.barastudio')
    await mkdir(dir, { recursive: true })
    const target = join(dir, 'Beacon.png')
    await copyFile(src, target)
    const media = await inspectMedia(target)
    media.preview = 'supported'
    const p = newProject('Layer load'),
      seq = active(p),
      track = seq.tracks[0]
    p.mediaAssets.push(media)
    seq.tracks = Array.from({ length: count }, (_, i) => {
      const id = 'V' + (i + 1),
        animation = empty()
      upsert(animation, 'rotation', 0, 0)
      upsert(animation, 'rotation', 149, 360 + i * 6, 'ease-in-out')
      const x = ((i % 10) - 4.5) * 183,
        y = (Math.floor(i / 10) - 2) * 186
      upsert(animation, 'x', 0, x)
      upsert(animation, 'x', 149, x + 42)
      const c = clipSchema.parse({
        type: 'image',
        trackId: id,
        assetId: media.id,
        name: media.name,
        id: 'motion' + i,
        startFrame: 0,
        sourceInFrame: 0,
        sourceOutFrame: 150,
        durationFrames: 150,
        enabled: true,
        animation,
        transform: { ...initialTransform, y, scaleX: 36, scaleY: 36 },
        keyframes: [],
        effects: []
      })
      return { ...track, id, clips: [c] }
    })
    await writeFile(file, encode(rebase(p, file)))
    const { app, page, errors } = await launch(info.outputPath('profile'))
    try {
      await picker(app, [file])
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
      })
      await page.setViewportSize({ width: 1920, height: 1080 })
      await page.keyboard.press('Control+o')
      await expect(page.getByTestId('duration')).toContainText('00:00:05:00')
      await page.waitForTimeout(800)
      const canvas = page.locator('[data-testid=canvas] canvas')
      await canvas.evaluate((el: HTMLCanvasElement, n) => {
        const ctx = el.getContext('2d')!,
          paint = ctx.drawImage.bind(ctx),
          clear = ctx.clearRect.bind(ctx)
        const samples: number[] = []
        let layers = 0,
          start = 0
        ctx.clearRect = (...args) => {
          start = performance.now()
          layers = 0
          clear(...args)
        }
        ctx.drawImage = ((...args: Parameters<typeof paint>) => {
          paint(...args)
          if (++layers === n) {
            ctx.getImageData(0, 0, 1, 1)
            samples.push(performance.now() - start)
            el.dataset.renders = JSON.stringify(samples)
          }
        }) as typeof paint
      }, count)
      await page.locator('#timeline').focus()
      await page.keyboard.press('Space')
      await page.waitForTimeout(2550)
      const samples: number[] = JSON.parse((await canvas.getAttribute('data-renders')) ?? '[]')
      expect(samples.length).toBeGreaterThan(4)
      await page.keyboard.press('Space')
      const memory = await app.evaluate(({ app }) =>
        app.getAppMetrics().map((p) => ({ type: p.type, kib: p.memory.workingSetSize }))
      )
      await writeFile('verification/animation/layers' + count + '.json', JSON.stringify({ samples, memory }))
      await page.screenshot({ path: 'verification/animation/layers' + count + '.png' })
      expect(errors).toEqual([])
    } finally {
      await quit(app)
    }
  })
