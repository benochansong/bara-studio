import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { active } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
import { readFile, writeFile, cp, stat } from 'node:fs/promises'
import { launch } from './helpers'
import { quit, picker } from './studio'
const shoot = (p: Page, id: string) => p.screenshot({ path: 'verification/time/' + id + '.png' })
// Proxy generation waits for the media engine's codec probes on a cold profile.
const slow = process.env.BARA_SLOW_UI === '1'
const proxyWait = (normal: number) => (slow ? 125000 : normal)
const demo = 'BARA_TIME_REMAP_DEMO',
  match = 'BARA_DURATION_MATCH_TEST'
async function sample(root: string, id: string) {
  const dir = resolve('test-output', id),
    dst = join(root, 'Media')
  const src = id === match ? resolve('verification/time/before.barastudio') : join(dir, id + '.barastudio')
  test.skip(!existsSync(src))
  await cp(join(dir, 'Media'), dst, { recursive: true, preserveTimestamps: true })
  const project = decode(await readFile(src, 'utf8'))
  for (const a of project.mediaAssets) {
    a.absolutePath = join(dst, a.originalName)
    a.modifiedAt = (await stat(a.absolutePath)).mtime.toISOString()
  }
  const file = join(root, 'Time.barastudio')
  await writeFile(file, encode(rebase(project, file)))
  const { page: p, app, errors } = await launch(join(root, 'profile'))
  await picker(app, [file])
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_w, o?: Electron.MessageBoxOptions) => {
      if (o?.buttons?.[1] !== 'Allow and Remember') throw Error('dialog')
      return { response: 1, checkboxChecked: false }
    }
  })
  await p.setViewportSize({ width: 1680, height: 970 })

  await p.keyboard.press('Control+o')
  await expect(p.getByTestId('duration')).toContainText(
    id === match ? '00:01:05:00' : id === demo ? '00:01:00:00' : '00:00:40:00',
    {
      timeout: 20000
    }
  )
  const panel = p.locator('[data-time]')
  const btn = (name: string) => panel.getByRole('button', { name, exact: true })
  const first = p.locator('[data-track=V1] [data-clip]').first()
  const press = async (key: string) => {
    await p.locator('#timeline').focus()
    await p.keyboard.press(key)
  }
  const read = async () =>
    active(decode(await readFile(file, 'utf8'))).tracks.find((t) => t.id === 'V1')!.clips
  return { p, app, errors, read, press, first, panel, btn }
}
test('Time remap video scrubbing, ramp, preview, reset and reverse', async ({}, info) => {
  test.setTimeout(slow ? 360000 : 160000)
  const { p, app, errors, read, press, first, panel, btn } = await sample(info.outputPath('copy'), demo)
  try {
    await expect
      .poll(
        () =>
          p
            .locator('#program-monitor video')
            .first()
            .evaluate((v: HTMLVideoElement) => v.readyState),
        { timeout: proxyWait(25000) }
      )
      .toBeGreaterThan(1)
    await first.click()
    await press('Shift+r')
    await expect(panel).toBeVisible()
    await btn('Speed ramp').click()
    await expect(panel.locator('[data-curve] circle')).toHaveCount(2)
    await panel.locator('[data-curve]').click({ position: { x: 185, y: 119 } })
    await expect(panel.locator('[data-curve] circle')).toHaveCount(3)
    await btn('Fit speed to source').click()
    await shoot(p, 'ramp')
    await btn('Time curve').click()
    await shoot(p, 'curve')
    await btn('Constant').click()
    await panel.getByLabel('Playback speed', { exact: true }).fill('2')
    await btn('Preview source timing · 3 s').click()
    await expect
      .poll(() => panel.locator('video').evaluateAll((v) => (v[0] as HTMLVideoElement)?.readyState ?? 0), {
        timeout: proxyWait(30000)
      })
      .toBeGreaterThan(1)
    await shoot(p, 'speed')
    await btn('Apply').click()
    await expect(first).toHaveAttribute('data-length', '75')
    await press('Control+z')
    await expect(first).toHaveAttribute('data-length', '150')
    await press('Control+Shift+z')
    await expect(first).toHaveAttribute('data-length', '75')
    await press('Alt+r')
    await press('Control+s')
    await expect.poll(async () => (await read())[0].remap?.reverse).toBe(true)
    const v = p.locator('#program-monitor video').first()
    const frame = () =>
      v.evaluate((v: HTMLVideoElement) => {
        const c = document.createElement('canvas')
        c.width = 640
        c.height = 360
        const ctx = c.getContext('2d')!
        ctx.drawImage(v, 0, 0, 640, 360)
        let x = 0
        for (let j = 0; j < 10; j++) if (ctx.getImageData(42 + 24 * j, 116, 1, 1).data[0] > 120) x += 1 << j
        return x
      })
    await expect.poll(frame, { timeout: proxyWait(28000) }).toBe(149)
    await press('Space')
    await expect.poll(frame, { timeout: 15000 }).toBeLessThan(145)
    await press('Space')
    await shoot(p, 'playback')
    await press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 1280, height: 720 })
    await press('Shift+r')
    await expect(panel.getByText('재생 배속')).toBeVisible()
    await shoot(p, 'korean')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('Time match narration review and one undo', async ({}, info) => {
  test.setTimeout(100000)
  const { p, app, errors, read, press, first, panel, btn } = await sample(info.outputPath('copy'), match)
  try {
    await first.click()
    await press('Shift+r')
    await btn('Match narration').click()
    await panel.getByLabel('Target range').selectOption('0')
    await expect(btn('Apply')).toBeEnabled()
    await shoot(p, 'match')
    await btn('Apply').click()
    await expect(p.getByTestId('duration')).toContainText('00:01:00:00')
    await press('Control+z')
    await expect(p.getByTestId('duration')).toContainText('00:01:05:00')
    await press('Control+Shift+z')
    await press('Control+s')
    await expect.poll(async () => (await read()).reduce((s, c) => s + c.durationFrames, 0)).toBe(1800)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})

test('Time proxy plays mapped picture and audio together', async ({}, info) => {
  test.setTimeout(slow ? 200000 : 90000)
  const { p, app, errors, press } = await sample(info.outputPath('copy'), 'BARA_SPEED_AUDIO_TEST')
  try {
    const host = p.locator('#program-monitor')
    await expect
      .poll(
        () =>
          host.evaluate((el) =>
            Math.min(el.querySelector('audio')?.readyState ?? 0, el.querySelector('video')?.readyState ?? 0)
          ),
        { timeout: proxyWait(35000) }
      )
      .toBeGreaterThan(1)
    // The monitor replaces both proxy elements on every segment boundary.
    // Measure within the renderer from the first playing frame to avoid IPC latency.
    const recording = await host.evaluateHandle((el) => {
      const offsets: number[] = []
      let a = 0,
        v = 0
      const tick = () => {
        const sound = el.querySelector('audio'),
          picture = el.querySelector('video')
        if (sound && picture && !sound.paused && !picture.paused) {
          a = sound.currentTime
          v = picture.currentTime
          offsets.push(Math.abs(v - a) * 1000)
        }
        if (offsets.length < 40 || Math.min(a, v) <= 0.25) id = requestAnimationFrame(tick)
      }
      let id = requestAnimationFrame(tick)
      return (finish: boolean) => {
        if (finish) cancelAnimationFrame(id)
        return { offsets, a, v }
      }
    })
    await press('Space')
    await expect
      .poll(
        () =>
          recording.evaluate((read) => {
            const { offsets, a, v } = read(false)
            return offsets.length >= 40 && Math.min(a, v) > 0.25
          }),
        { timeout: 12000 }
      )
      .toBe(true)
    const samples = await recording.evaluate((read) => read(true))
    await recording.dispose()
    samples.offsets.sort((a, b) => a - b)
    await press('Space')
    const n = samples.offsets.length,
      p95 = samples.offsets[Math.floor(n * 0.95)]
    console.log('TIME_PROXY', { n, p95, a: samples.a, v: samples.v })
    expect(n).toBeGreaterThan(10)
    expect(Math.min(samples.a, samples.v)).toBeGreaterThan(0.1)
    expect(p95).toBeLessThan(150)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
