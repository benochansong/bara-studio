import { test, expect } from '@playwright/test'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { newProject, initialTransform } from '../../src/shared/project'
import { inspectMedia } from '../../src/main/media/analysis'
import { encode, rebase } from '../../src/main/services/files'
import { example57 } from '../fixture57'
const shots = resolve('reports/screenshots/Scene57')
async function fixture(root: string, path: string) {
  await mkdir(join(root, 'Media'))
  const wav = join(root, 'Media/Sync.wav'),
    bytes = 48000 * 4 * 60,
    b = Buffer.alloc(44 + bytes)
  b.write('RIFF')
  b.writeUInt32LE(bytes + 36, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(2, 22)
  b.writeUInt32LE(48000, 24)
  b.writeUInt32LE(192000, 28)
  b.writeUInt16LE(4, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(bytes, 40)
  for (const sec of [5, 15, 25, 35, 45, 55])
    for (let i = 0; i < 1440; i++) {
      const value = Math.round(800 * Math.sin((i * Math.PI) / 24) * Math.sin((Math.PI * i) / 1440))
      const at = 44 + 4 * (48000 * sec + i)
      b.writeInt16LE(value, at)
      b.writeInt16LE(value, at + 2)
    }
  await writeFile(wav, b)
  const p = newProject('Kinetic'),
    asset = await inspectMedia(wav)
  p.mediaAssets.push(asset)
  const t = p.sequences[0].tracks.find((t) => t.kind === 'audio')!
  t.clips.push({
    id: crypto.randomUUID(),
    assetId: asset.id,
    name: 'Sync',
    trackId: t.id,
    type: 'audio',
    startFrame: 0,
    durationFrames: 1800,
    sourceInFrame: 0,
    sourceOutFrame: 1800,
    transform: initialTransform,
    audio: { gainDb: 0, muted: false, pan: 0 },
    effects: [],
    keyframes: [],
    enabled: true
  })
  await writeFile(path, encode(rebase(p, path)))
  await writeFile(join(root, 'manifest.json'), JSON.stringify(example57()))
}
test('57 • offline 3D frame recovery, real timeline and 60 s delivery', async ({}, info) => {
  test.setTimeout(2400000)
  await mkdir(shots, { recursive: true })
  const root = process.env.BARA57_RESUME ?? (await mkdtemp(resolve('test-output/Studio57-')))
  console.log(root)
  const path = join(root, 'Kinetic.barastudio'),
    profile = process.env.BARA57_PROFILE ?? info.outputPath('profile')
  if (!process.env.BARA57_RESUME) await fixture(root, path)
  const { page, app, errors } = await launch(profile)
  const key = (k: string) => page.keyboard.press(k)
  const ui = (k: string) => page.getByTestId('scene-' + k)
  const now = Date.now(),
    metrics: Record<string, string | number> = {}
  try {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [path])
    await key('Control+o')
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
    if (!process.env.BARA57_FINAL) {
      await key('Control+Alt+3')
      await expect(ui('studio')).toBeVisible()
      metrics.moduleMs = Date.now() - now
      await picker(app, [join(root, 'manifest.json')])
      const start = Date.now()
      await ui('pick').click()
      await expect(ui('add')).toBeVisible({ timeout: 30000 })
      metrics.openMs = Date.now() - start
      await ui('add').click()
      await page.screenshot({ path: join(shots, 'Kinetic.png') })
      await ui('tab-output').click()
      metrics.gpu = await page.locator('.scRight small').last().innerText()
      if (!process.env.BARA57_RESUME) {
        await ui('render').click()
        await expect(ui('progress')).toHaveText(/\d+ \/ 1800/, { timeout: 30000 })
        await ui('pause').click()
        await ui('cancel').click()
        await expect(ui('render')).toBeEnabled({ timeout: 30000 })
      }
      const began = Date.now()
      await ui('render').click()
      await expect(ui('progress')).toHaveText(/\d+ \/ 1800/, { timeout: 30000 })
      metrics.resumeMs = Date.now() - began
      metrics.resumed = await ui('progress').innerText()
      await expect(ui('render')).toBeEnabled({ timeout: 1700000 })
      metrics.bakeMs = Date.now() - began
      await expect(page.locator('.scMessage')).toContainText('.mp4', { timeout: 4000 })
      await writeFile(join(root, 'metrics.json'), JSON.stringify(metrics, null, 2))
      await ui('close').click()
      await key('Control+s')
      await expect
        .poll(async () => JSON.parse(await readFile(path, 'utf8')).project.sceneLibrary?.[0].takes.length, {
          timeout: 30000
        })
        .toBe(1)
    }
    const monitor = page.locator('#program-monitor canvas[data-presented-frame]').first()
    await expect(monitor).toHaveAttribute('data-presented-frame', '0', { timeout: 30000 })
    await writeFile(
      join(root, 'Preview.png'),
      Buffer.from(await monitor.evaluate((c) => (c as HTMLCanvasElement).toDataURL().split(',')[1]), 'base64')
    )
    await page.screenshot({ path: join(shots, 'Timeline.png') })
    const final = Date.now()
    await key('Control+m')
    await page.getByLabel('File name', { exact: true }).fill('Kinetic')
    await page.getByTestId('render-now').click()
    const row = page.locator('[data-job][aria-pressed=true]')
    await expect(row).toHaveAttribute('data-status', /completed|failed/, { timeout: 1000000 })
    if ((await row.getAttribute('data-status')) !== 'completed')
      throw Error((await page.getByRole('dialog').innerText()).slice(-800))
    metrics.deliveryMs = Date.now() - final
    await writeFile(join(root, 'delivery.json'), JSON.stringify(metrics, null, 2))
    console.log(metrics)
    expect(errors).toEqual([])
  } catch (ex) {
    console.log(errors, (await page.locator('.scMessage').allInnerTexts()).join(' ').slice(-300), metrics)
    await page.screenshot({ path: join(root, 'error.png') })
    throw ex
  } finally {
    await quit(app)
  }
})
