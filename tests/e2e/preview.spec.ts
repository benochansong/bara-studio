import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { join, resolve } from 'node:path'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { imageSize } from 'image-size'
import { active, initialTransform } from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { launch } from './helpers'
const snapDir = 'verification/preview'
async function choose(app: ElectronApplication, paths: string[]) {
  await app.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = async () => ({ filePaths, canceled: false })
  }, paths)
}
async function close(app: ElectronApplication) {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
}
async function add(page: Page, app: ElectronApplication, files: string[]) {
  await choose(app, files)
  await page.keyboard.press('Control+i')
  await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
  await expect(page.getByTestId('progress')).toContainText('Completed', { timeout: 40000 })
  await page.getByRole('button', { name: 'Close', exact: true }).first().click()
}
test('Source and Program • numbered H264, marks, independent clocks, clean snapshots and cuts', async ({}, info) => {
  const root = info.outputPath('프로젝트 04'),
    name = 'BARA Preview Engine Test'
  await mkdir(root, { recursive: true })
  const video = join(root, '프레임 신호.mp4')
  await copyFile('tests/fixtures/frames.mp4', video)
  const { app, page, button, errors } = await launch(root)

  const press = (key: string) => page.keyboard.press(key)
  const shot = async (n: string) => {
    await page.waitForTimeout(140)
    await page.screenshot({ path: join(snapDir, n + '.png') })
  }
  const src = page.locator('#source-monitor'),
    pg = page.locator('#program-monitor')
  const v = src.locator('video')
  const read = async (id = 'source') =>
    page.locator('#' + id + '-monitor canvas').evaluate((c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!
      return Array.from(
        { length: 8 },
        (_, i) =>
          Number(
            data.getImageData(
              Math.round(((20 + 40 * i) * c.width) / 640),
              Math.round((330 * c.height) / 360),
              1,
              1
            ).data[0] > 128
          ) *
          2 ** i
      ).reduce((a, b) => a + b)
    })
  const tc = async (value: string) => {
    await button('Current Timecode').click()
    await page.getByRole('textbox', { name: 'Current Timecode' }).fill(value)
    await press('Enter')
  }
  try {
    await page.setViewportSize({ width: 1600, height: 900 })
    await press('Control+n')
    await button('Browse').click()
    await page.getByLabel('Project Name').fill(name)
    await button('Create').click()
    await expect(page.getByText(name, { exact: true })).toBeVisible()
    await add(page, app, [
      video,
      ...['portrait.mp4', 'alpha.png', 'tone.wav', 'bars.mp4'].map((n) => resolve('tests/fixtures', n))
    ])
    await press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    const path = join(root, name + '.barastudio'),
      project = decode(await readFile(path, 'utf8'))
    const [movie, portrait, img, sound, bars] = project.mediaAssets
    expect([movie.metadata.frameRate, portrait.metadata.frameRate, bars.metadata.frameRate]).toEqual([
      30, 60, 24
    ])
    expect(movie.metadata.hasAudio).toBe(true)
    expect(portrait.metadata.hasAudio).toBe(false)
    await button(movie.name).dblclick()
    await expect(button('Save Snapshot')).toBeEnabled()
    await shot('source')
    await src.focus()
    await page.evaluate(() => {
      for (let i = 0; i < 25; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    })
    await expect.poll(() => read()).toBe(25)
    for (const f of [1, 2, 10, 29, 30, 31, 53, 91, 116, 149, 0]) {
      await tc([0, 0, Math.floor(f / 30), f % 30].map((n) => String(n).padStart(2, '0')).join(':'))
      await expect.poll(() => read()).toBe(f)
    }
    await tc('00990099')
    await expect(page.locator('[aria-invalid=true]')).toBeVisible()
    await press('Escape')
    await press('Shift+ArrowRight')
    await press('i')
    await press('Shift+ArrowRight')
    await press('o')
    await press('Control+l')
    await expect(button('Loop playback')).toHaveAttribute('aria-pressed', 'true')
    await press('Space')
    await page.waitForTimeout(1200)
    const time = await v.evaluate((el: HTMLVideoElement) => el.currentTime)
    expect(time).toBeGreaterThanOrEqual(0.33)
    expect(time).toBeLessThan(0.8)
    await shot('loop')
    await press('k')
    await press('Shift+i')
    await expect.poll(() => read()).toBe(10)
    await press('Shift+o')
    await expect.poll(() => read()).toBe(20)
    await press('Control+l')
    await press('Control+Shift+x')
    await press('l')
    await press('l')
    await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.playbackRate)).toBe(2)
    await press('m')
    await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.muted)).toBe(true)
    await press('m')
    await src.getByLabel('Playback Speed').selectOption('1')
    const el = await v.elementHandle()
    await press('Control+Enter')
    await expect(page.locator('footer')).toBeHidden()
    await shot('fullscreen')
    await press('Escape')
    await expect(page.locator('footer')).toBeVisible()
    expect(await el!.evaluate((e) => e.isConnected)).toBe(true)
    await press('k')
    await tc('0200')
    await expect.poll(() => read()).toBe(60)
    await press('j')
    await expect.poll(() => read()).toBeLessThan(60)
    await press('k')
    await page.getByLabel('Preview Quality').selectOption('quarter')
    await expect(src.locator('canvas')).toHaveAttribute('width', '160')
    await button('Monitor Settings').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('checkbox', { name: 'Action safe' }).check()
    await dialog.getByRole('checkbox', { name: 'Title safe' }).check()
    await dialog.getByRole('checkbox', { name: 'Rule of thirds' }).check()
    await shot('quality')
    await press('Escape')
    await tc('0100')
    await expect.poll(() => read()).toBe(30)
    await shot('safe')
    for (const [format, size, w] of [
      ['png', 'original', 640],
      ['jpg', 'projectSize', 1920],
      ['webp', 'currentPreview', 160]
    ] as const) {
      const dest = join(root, '원본 캡처.' + format)
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ filePath, canceled: false })
      }, dest)
      await press('Control+Alt+s')
      await dialog.getByLabel('Image format').selectOption(format)
      await dialog.getByLabel('Snapshot size').selectOption(size)
      await dialog.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(dialog).toBeHidden()
      expect(imageSize(await readFile(dest))).toMatchObject({ width: w, type: format })
      if (format === 'png') await copyFile(dest, join(snapDir, 'snapshot.png'))
    }
    await page.getByLabel('Preview Quality').selectOption('full')
    await page.getByRole('menuitem', { name: 'View', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Playback Statistics' }).click()
    await press('Space')
    await expect.poll(() => src.locator('[data-metric=presented] b').innerText()).not.toBe('N/A')
    await shot('playback')
    await button(img.name).dblclick()
    await expect(src.locator('img')).toBeVisible()
    await page.getByRole('menuitem', { name: 'View', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Playback Statistics' }).click()
    await page.getByLabel('Zoom', { exact: true }).selectOption('150')
    await shot('image')
    await button(sound.name).dblclick()
    await button('Play').click()
    await expect
      .poll(() => src.locator('audio').evaluate((e: HTMLAudioElement) => e.currentTime))
      .toBeGreaterThan(0.15)
    await shot('audio')
    await button(portrait.name).dblclick()
    await expect(src.locator('audio')).toHaveCount(0)
    await expect(src).toContainText('No audio')
    await shot('portrait')
    const tracks = active(project).tracks
    const clip = {
      id: 'numbered',
      assetId: movie.id,
      trackId: 'V1',
      name: movie.name,
      type: 'video' as const,
      enabled: true,
      startFrame: 15,
      durationFrames: 90,
      sourceInFrame: 12,
      sourceOutFrame: 102,
      transform: initialTransform,
      effects: [],
      keyframes: []
    }
    tracks[3].clips.push(clip, {
      ...clip,
      id: 'alpha',
      assetId: img.id,
      name: img.name,
      type: 'image',
      startFrame: 110,
      durationFrames: 40
    })
    tracks[4].clips.push({
      ...clip,
      id: 'sound',
      assetId: sound.id,
      trackId: 'A1',
      type: 'audio',
      name: sound.name,
      sourceInFrame: 0,
      sourceOutFrame: 36,
      durationFrames: 36,
      audio: { gainDb: 0, pan: 0, muted: false }
    })
    const file = join(root, 'sequence.barastudio')
    await writeFile(file, encode(project))
    await press('Space')
    await choose(app, [file])
    await press('Control+o')
    await expect(src.locator('video')).toHaveCount(0)
    await expect(pg).toBeVisible()
    await tc('0015')
    await expect.poll(() => read('program')).toBe(12)
    // Start observing before playback. A1 lasts 1.2 seconds and the monitor can
    // replace both elements when it refreshes the layers at a cut.
    const direct = await pg.evaluateHandle((host) => {
      const offsets: number[] = []
      const tick = () => {
        const video = host.querySelector('video')
        const audio = host.querySelector('audio')
        if (video && audio && !video.paused && !audio.paused && !audio.seeking && !video.seeking)
          offsets.push(Math.abs(video.currentTime - 0.4 - audio.currentTime) * 1000)
        id = requestAnimationFrame(tick)
      }
      let id = requestAnimationFrame(tick)
      return () => {
        cancelAnimationFrame(id)
        return offsets
      }
    })
    await press('Space')
    await expect
      .poll(() => pg.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15000 })
      .toBeGreaterThan(1.25)
    await press('k')
    const directSync = await direct.evaluate((stop) => stop())
    await direct.dispose()
    console.log('SEPARATE_AUDIO', directSync.length, await pg.locator('audio').count())
    expect(directSync.length).toBeGreaterThan(5)

    // Panning selects the Web Audio mixer. Observe its first scheduled buffer
    // with the real start time and offset.
    const soundClip = tracks[4].clips[0]
    if (soundClip.type !== 'audio') throw Error('missing A1')
    soundClip.audio.pan = 0.1
    const mixedFile = join(root, 'sequence-mixed.barastudio')
    await writeFile(mixedFile, encode(project))
    await choose(app, [mixedFile])
    await press('Control+o')
    await expect.poll(() => read('program')).toBe(0)
    await tc('0015')
    await expect.poll(() => read('program')).toBe(12)
    const measuring = await pg.evaluateHandle((host) => {
      const original = AudioBufferSourceNode.prototype.start
      const samples: number[] = []
      let started = false
      AudioBufferSourceNode.prototype.start = function (...args) {
        original.apply(this, args)
        if (started || !this.buffer || this.buffer.duration < 0.2 || this.buffer.numberOfChannels !== 2)
          return
        started = true
        const [when = 0, offset = 0] = args
        const tick = () => {
          const elapsed = (this.context.currentTime - when) * this.playbackRate.value + offset
          if (elapsed > 1.1) return
          const video = host.querySelector('video')
          if (elapsed >= 0 && video && !video.paused && !video.seeking)
            samples.push(Math.abs(video.currentTime - 0.4 - elapsed) * 1000)
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }
      return () => {
        AudioBufferSourceNode.prototype.start = original
        return samples
      }
    })
    await press('Space')
    await expect
      .poll(() => pg.locator('video').evaluate((el: HTMLVideoElement) => el.currentTime), { timeout: 15000 })
      .toBeGreaterThan(1.25)
    const sync = await measuring.evaluate((stop) => stop())
    await measuring.dispose()
    const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
    console.log('MEDIAN_AUDIO_MS', { direct: median(directSync), mixed: median(sync) })
    expect(sync.length).toBeGreaterThan(5)
    expect(median(directSync)).toBeLessThan(150)
    expect(median(sync)).toBeLessThan(150)
    await press('k')
    await tc('0200')
    await expect.poll(() => read('program')).toBe(57)
    await expect(page.locator('footer time')).toHaveText('00:00:02:00')
    await shot('program')
    await tc('0315')
    await expect(pg.locator('video')).toHaveCount(0)
    await expect.poll(() => read('program')).toBe(0)
    await tc('0200')
    await expect.poll(() => read('program')).toBe(57)
    await button(movie.name).dblclick()
    await page.getByLabel('Monitor layout').selectOption('dual')
    await src.focus()
    await press('Space')
    await expect.poll(() => v.evaluate((e: HTMLVideoElement) => e.currentTime)).toBeGreaterThan(0.1)
    await pg.focus()
    await press('Space')
    await expect.poll(() => v.evaluate((e: HTMLVideoElement) => e.paused)).toBe(true)
    await press('k')
    for (const [width, height] of [
      [1366, 768],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      await page.setViewportSize({ width, height })
      await shot('dual-' + width)
    }
    await page.getByLabel('Monitor layout').selectOption('stacked')
    await shot('stacked')
    expect(errors).toEqual([])
  } finally {
    await close(app)
  }
})

test('measure local synthetic H264 playback', async ({}, info) => {
  test.skip(!existsSync('.tools/bench/3840x2160-60.mp4'), 'Optional local benchmark media')
  await mkdir(snapDir, { recursive: true })
  test.setTimeout(150000)
  const names = ['1280x720-30', '1920x1080-30', '1920x1080-60', '3840x2160-30', '3840x2160-60'].map(
    (n) => n + '.mp4'
  )
  const { app, page, errors } = await launch(info.outputPath('bench'))
  try {
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.locator('nav').getByRole('button', { name: 'Media', exact: true }).click()
    await add(
      page,
      app,
      names.map((n) => resolve('.tools/bench', n))
    )
    const rows = []
    for (const name of names) {
      const b = page.getByRole('button', { name, exact: true })
      await b.scrollIntoViewIfNeeded()
      const result = await b.evaluate(async (button) => {
        const start = performance.now()
        button.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
        const wait = async (ok: () => boolean) => {
          while (!ok()) {
            if (performance.now() - start > 18000) throw Error('load timeout')
            await new Promise(requestAnimationFrame)
          }
        }
        const host = () => document.getElementById('source-monitor')!
        await wait(
          () =>
            !!host()?.innerText.includes(button.getAttribute('aria-label')!) &&
            !!host()?.querySelector('video') &&
            host().querySelector('video')!.readyState >= 2
        )
        const video = host().querySelector('video')!
        const load = performance.now() - start
        const run = async () => {
          const t = performance.now(),
            q = video.getVideoPlaybackQuality()
          let callbacks = 0
          let id = 0
          const count = () => {
            callbacks++
            id = video.requestVideoFrameCallback(count)
          }
          id = video.requestVideoFrameCallback(count)
          const ready = new Promise<number>((r) =>
            video.addEventListener('playing', () => r(performance.now()), { once: true })
          )
          ;(host().querySelector('[aria-label="Play"]') as HTMLButtonElement).click()
          const first = await ready
          await new Promise((r) => setTimeout(r, 2100))
          video.cancelVideoFrameCallback(id)
          const fps = (callbacks * 1000) / (performance.now() - first)
          const end = video.getVideoPlaybackQuality()
          ;(host().querySelector('[aria-label="Pause"]') as HTMLButtonElement).click()
          const seek = performance.now()
          const seeked = new Promise<void>((r) => video.addEventListener('seeked', () => r(), { once: true }))
          ;(host().querySelector('[aria-label="Stop"]') as HTMLButtonElement).click()
          await seeked
          return {
            play: Math.round(first - t),
            fps: +fps.toFixed(1),
            drops: end.droppedVideoFrames - q.droppedVideoFrames,
            total: end.totalVideoFrames - q.totalVideoFrames,
            seek: Math.round(performance.now() - seek),
            width: host().querySelector('canvas')!.width
          }
        }
        const quality = document.querySelector('[aria-label="Preview Quality"]') as HTMLSelectElement
        const change = (s: string) => {
          quality.value = s
          quality.dispatchEvent(new Event('change', { bubbles: true }))
        }
        change('full')
        const full = await run()
        change('quarter')
        const quarter = await run()
        change('full')
        return { load: Math.round(load), full, quarter }
      })
      const memory = await app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .filter((m) => m.type === 'Tab')
          .map((m) => Math.round(m.memory.workingSetSize / 1024))
      )
      rows.push({ name, ...result, memory })
      console.log('BENCH', JSON.stringify(rows.at(-1)))
    }
    await writeFile(join(snapDir, 'bench.json'), JSON.stringify(rows, null, 2))
    expect(errors).toEqual([])
  } finally {
    await close(app)
  }
})
