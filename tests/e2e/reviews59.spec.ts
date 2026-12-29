import { test, expect } from '@playwright/test'
import { readFile, writeFile, mkdir, mkdtemp, readdir, stat, copyFile, realpath } from 'node:fs/promises'
import { join, resolve, basename, sep } from 'node:path'
import { decode, encode, rebase } from '../../src/main/services/files'
import { launch } from './helpers'
import { picker, quit } from './studio'
const videos = resolve('qa-results/videos')
const logdir = resolve('qa-results/production')
const allowed = async (f: string) => {
  const path = await realpath(f)
  if (
    ![videos, resolve('test-output')].some((base) => path.toLowerCase().startsWith(base.toLowerCase() + sep))
  )
    throw Error('Unexpected asset')
  return path
}
for (const name of ['Kido', 'Mechanics', 'Newssue', 'Growth', 'Career']) {
  test('review ' + name, async () => {
    const sources = []
    for (const folder of await readdir(videos)) {
      if (!folder.startsWith(name + '-')) continue
      const file = join(videos, folder, name, name + '.barastudio')
      const checked = await stat(join(videos, folder, name, 'validation.json')).catch(() => undefined)
      if (checked) sources.push({ file, time: checked.mtimeMs })
    }
    if (!sources.length) throw Error('Full export must complete first')
    const from = sources.sort((a, b) => b.time - a.time)[0].file
    const bytes = await readFile(from, 'utf8')
    const p = decode(bytes)
    await mkdir(logdir, { recursive: true })
    const dir = await mkdtemp(join(logdir, name + '-'))
    const file = join(dir, name + '.barastudio')
    for (const [i, a] of p.mediaAssets.entries()) {
      const src = await allowed(a.absolutePath)
      const folder = join(dir, 'Media', String(i))
      await mkdir(folder, { recursive: true })
      const copy = join(folder, basename(src))
      await copyFile(src, copy, 1)
      a.absolutePath = copy
      a.modifiedAt = (await stat(copy)).mtime.toISOString()
    }
    const original = encode(rebase(p, file))
    await writeFile(file, original, { flag: 'wx' })
    const profile = join(dir, 'Profile')
    const rows = []
    for (const reopen of [false, true]) {
      const start = Date.now()
      const { app, page, button, errors } = await launch(profile)
      const boot = Date.now() - start
      try {
        await page.setViewportSize({ width: 1680, height: 980 })
        await app.evaluate(({ dialog }) => {
          dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
          dialog.showMessageBoxSync = () => 1
        })
        if (!reopen) {
          await page.keyboard.press('Control+,')
          await button('Auto Save & Recovery').click()
          await page.getByTestId('recovery-interval').selectOption('custom')
          const box = page.getByRole('spinbutton', { name: 'Custom seconds' })
          await box.fill('5')
          await box.blur()
          await page.keyboard.press('Escape')
        }
        await picker(app, [file])
        const then = Date.now()
        await page.keyboard.press('Control+o')
        await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
        await expect(page.getByRole('dialog', { name: 'Missing Media' })).toHaveCount(0)
        const monitor = page.locator('#program-monitor [data-testid=canvas] canvas')
        await expect(monitor).toHaveAttribute('data-presented-frame', '0', { timeout: 90000 })
        const ms = Date.now() - then
        await page.locator('#timeline').focus()
        const mark = 'QA 59 ' + name
        if (!reopen) {
          await page.keyboard.press('m')
          const field = page.getByLabel('Marker name')
          await field.fill(mark)
          await button('Apply').click()
          await expect(page.getByTestId('recovery-status')).toContainText('Recovery copy saved', {
            timeout: 60000
          })
          expect(await readFile(file, 'utf8')).toBe(original)
          await page.keyboard.press('Control+s')
          await expect
            .poll(async () =>
              decode(await readFile(file, 'utf8')).sequences.some((s) =>
                s.markers.some((m) => m.name === mark)
              )
            )
            .toBe(true)
        } else {
          await button('Project performance').click()
          await page.getByTestId('large-search').fill(mark)
          await expect(page.getByTestId('large-result').first()).toContainText(mark)
          await page.keyboard.press('Escape')
        }
        await page.screenshot({ path: join(dir, reopen ? 'Reopened.png' : 'Edited.png') })
        rows.push({ boot, ms, reopen, errors })
        await writeFile(join(dir, 'review.json'), JSON.stringify(rows, null, 2))
        expect(errors).toEqual([])
      } catch (e) {
        await page.screenshot({ path: join(dir, 'failure.png') })
        console.log(dir, errors, (await page.locator('body').innerText()).slice(-300))
        throw e
      } finally {
        await quit(app)
      }
    }
    expect(await readFile(from, 'utf8')).toBe(bytes)
  })
}
