import { test, expect } from '@playwright/test'
import { resolve, join, dirname } from 'node:path'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { decode } from '../../src/main/services/files'
import { quit, picker, setup } from './studio'

test('open the editable production in the local studios, switch workspaces and seek', async ({}, info) => {
  test.setTimeout(600000)
  const directory = resolve('test-output/Phase50')
  const fixture =
    existsSync(directory) &&
    readdirSync(directory)
      .filter(
        (n) => /^Smoke-[a-zA-Z0-9]+$/.test(n) && existsSync(join(directory, n, 'preview-comparison.json'))
      )
      .sort((a, b) => statSync(join(directory, b)).mtimeMs - statSync(join(directory, a)).mtimeMs)[0]
  test.skip(!fixture, 'Requires npm run test:smoke')
  if (!fixture) throw Error('Missing production project')
  const root = info.outputPath('Tour'),
    source = join(directory, fixture, 'Offline/Offline.barastudio')
  const before = await readFile(source, 'utf8')
  const screens = process.env.BARA_QA_REPORT ? resolve('reports/screenshots/Tour') : root
  await mkdir(screens, { recursive: true })
  const t = performance.now()
  const files = decode(before).mediaAssets.map((x) => resolve(x.absolutePath))
  const roots = [resolve('test-output/Graphics43/Graphics_Growth/Media'), join(directory, fixture, 'Input')]
  if (!files.every((file) => roots.includes(dirname(file)))) throw Error('Unexpected test media')
  const { app, page, errors } = await setup(root, 'Tour', files)
  const elapsed = () => performance.now() - t
  const setupMs = elapsed()
  const samples: { name: string; at: number; memory: number }[] = []
  const snap = async (name: string) => {
    await page.waitForTimeout(350)
    await page.screenshot({
      path: join(screens, name + '.png'),
      mask: [page.getByText(/[A-Z]:[\\/]Users[\\/]/i)]
    })
    samples.push({
      name,
      at: elapsed(),
      memory: await app.evaluate(
        ({ app }) => app.getAppMetrics().reduce((v, x) => v + x.memory.workingSetSize, 0) / 1024
      )
    })
    console.log('studio', name)
  }
  const nav = async (name: string) => {
    const b = page.locator('nav').getByRole('button', { name, exact: true }).first()
    await b.click()
    await expect(b).toHaveAttribute('aria-pressed', 'true')
  }
  const id = (s: string) => page.getByTestId(s)
  const press = (s: string) => page.keyboard.press(s)
  try {
    page.on('dialog', (d) => d.accept())
    await page.setViewportSize({ width: 1440, height: 900 })
    // Trust only the known files of this read-only test fixture, within this disposable profile.
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
        if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('unexpected dialog')
        return { response: 1, checkboxChecked: false }
      }
    })
    await picker(app, [source])
    const open = elapsed()
    await press('Control+o')
    await expect(id('duration')).toContainText('00:01:00:00', { timeout: 60000 })
    const canvas = page.locator('#program-monitor [data-testid=canvas] canvas')
    await expect(canvas).toHaveAttribute('data-presented-frame', /\d+/, { timeout: 60000 })
    const ready = elapsed()
    await snap('Editor')
    const seek = []
    for (const frame of [120, 900, 419, 1400, 16, 812]) {
      const panel = page.locator('#program-monitor')
      await panel.getByRole('button', { name: 'Current Timecode' }).click()
      await panel
        .getByRole('textbox')
        .fill([0, 0, Math.floor(frame / 30), frame % 30].map((n) => String(n).padStart(2, '0')).join(':'))
      const mark = elapsed()
      await press('Enter')
      await expect(canvas).toHaveAttribute('data-presented-frame', String(frame), { timeout: 30000 })
      seek.push(elapsed() - mark)
    }
    await page.locator('#timeline').focus()
    await press('Space')
    const frames = await canvas.evaluate(async (el) => {
      const start = performance.now(),
        rows: { at: number; frame: number }[] = []
      const collect = () =>
        rows.push({ at: performance.now() - start, frame: Number(el.getAttribute('data-presented-frame')) })
      const observer = new MutationObserver(collect)
      observer.observe(el, { attributes: true, attributeFilter: ['data-presented-frame'] })
      collect()
      await new Promise((ok) => setTimeout(ok, 4000))
      observer.disconnect()
      return rows
    })
    await press('Space')
    await writeFile(
      join(screens, 'session.json'),
      JSON.stringify({ setupMs, open: ready - open, seek, frames, samples }, null, 2)
    )
    expect(new Set(frames.map((v) => v.frame)).size).toBeGreaterThan(1)
    for (const workspace of ['Media', 'Motion', 'Captions', 'Audio', 'Export', 'Home', 'Edit']) {
      await nav(workspace)
      await snap(workspace)
    }
    for (const [key, attr, name] of [
      ['g', 'gc', 'Graphics'],
      ['d', 'dv', 'Chart'],
      ['r', 'rk', 'Ranking'],
      ['e', 'rd', 'Editing'],
      ['s', 'ss', 'Shorts'],
      ['t', 'th', 'Thumbnail'],
      ['v', 'oc', 'Creator']
    ]) {
      await page.locator('#timeline').focus()
      await press('Control+Alt+Shift+' + key)
      await expect(id(attr + '-close')).toBeVisible({ timeout: 60000 })
      await snap(name)
      await id(attr + '-close').click({ timeout: 60000 })
      await expect(id(attr + '-close')).not.toBeVisible()
    }
    for (const [key, attr, name] of [
      ['a', 'ai-space', 'Script'],
      ['b', 'storyboard', 'Storyboard'],
      ['i', 'ig', 'ImageStudio'],
      ['u', 'production', 'Production'],
      ['d', 'director', 'Director']
    ]) {
      await nav('Edit')
      await page.locator('#timeline').focus()
      await press('Control+Alt+' + key)
      await expect(id(attr).first()).toBeVisible({ timeout: 60000 })
      if (key === 'a') {
        await id('ai-writer').click()
        await expect(id('writer-topic')).toBeVisible()
      }
      await snap(name)
    }
    await id('cc-open').click()
    await expect(id('cc-close')).toBeVisible()
    await snap('Camera')
    await id('cc-close').click()
    await writeFile(
      join(screens, 'session.json'),
      JSON.stringify({ setupMs, open: ready - open, seek, frames, samples }, null, 2)
    )
    expect(errors).toEqual([])
    expect(await readFile(source, 'utf8')).toBe(before)
  } finally {
    await quit(app)
  }
})
