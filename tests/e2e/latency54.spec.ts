import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { copyFile, readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'

test('10k clips, two automatic writes and a checkpoint retain unsaved edits', async ({}, info) => {
  test.setTimeout(240000)
  const profile = info.outputPath('measure')
  await mkdir(profile, { recursive: true })
  const file = join(profile, 'Large.barastudio')
  await copyFile(resolve('test-output/Phase53/after/Large_Project_10000_Clips.barastudio'), file)
  const original = await readFile(file)
  const { app, page, button, errors } = await launch(profile)
  try {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.keyboard.press('Control+,')
    await button('Auto Save & Recovery').click()
    await page.getByTestId('recovery-interval').selectOption('custom')
    const input = page.getByRole('spinbutton', { name: 'Custom seconds' })
    await input.fill('7')
    await input.blur()
    await page.keyboard.press('Escape')
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.locator('#timeline [data-clip="c0"]').first()).toBeVisible({ timeout: 90000 })
    const output = []
    const dir = join(profile, 'Recovery', 'points')
    const points = async () => (await readdir(dir)).filter((f) => f.endsWith('.brp'))
    for (const title of ['First change', 'Second change']) {
      await button('Project performance').click()
      const tools = page.getByTestId('large-tools')
      await tools.getByRole('button', { name: 'Chapters', exact: true }).click()
      await tools.getByLabel('Name', { exact: true }).fill(title)
      const status = page.getByTestId('recovery-status')
      const sample = status.evaluate(async (el) => {
        const gap: number[] = [],
          idle: number[] = []
        let last = performance.now(),
          start = 0
        const deadline = last + 55000
        while (performance.now() < deadline) {
          await new Promise<number>((r) => requestAnimationFrame(r))
          const now = performance.now()
          if (!start && el.textContent?.includes('Saving recovery copy')) start = last
          if (start) gap.push(now - last)
          else idle.push(now - last)
          last = now
          if (start && el.textContent?.includes('Recovery copy saved')) break
        }
        const stats = (a: number[]) => {
          a.sort((x, y) => x - y)
          return {
            count: a.length,
            mean: a.reduce((s, x) => s + x, 0) / a.length,
            p95: a[Math.ceil(a.length * 0.95) - 1],
            max: a.at(-1)
          }
        }
        return { ms: start ? last - start : 0, during: stats(gap), before: stats(idle) }
      })
      await tools.getByRole('button', { name: 'Add / rename here' }).click()
      await expect(tools.locator('textarea')).toHaveValue(new RegExp(title))
      await page.keyboard.press('Escape')
      await expect.poll(async () => (await points()).length, { timeout: 60000 }).toBe(output.length + 1)
      const measurement = await sample
      const items = await Promise.all(
        (await points()).map(async (f) =>
          JSON.parse((await readFile(join(dir, f), 'utf8')).split('\n', 2)[1])
        )
      )
      const row = items.sort((a, b) => b.revision - a.revision)[0]
      output.push({ revision: row.revision, depth: row.depth, bytes: row.bytes, ...measurement })
      await writeFile('reports/recovery-ui.json', JSON.stringify(output, null, 2))
      expect(measurement.ms).toBeGreaterThan(0)
      expect(row.depth).toBe(output.length - 1)
      await expect(status).toContainText('Recovery copy saved')
    }
    await page.keyboard.press('Control+Alt+Shift+F6')
    await expect(page.getByTestId('recovery-status')).toContainText('Checkpoint created', { timeout: 40000 })
    await page.keyboard.press('Control+Alt+Shift+F8')
    await expect(page.getByTestId('version-row')).toHaveCount(3, { timeout: 30000 })
    await page.keyboard.press('Escape')
    const duplicate = join(profile, 'Duplicate.barastudio')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, duplicate)
    await page.keyboard.press('Control+Alt+Shift+F5')
    await expect
      .poll(async () => (await readdir(profile)).includes('Duplicate.barastudio'), { timeout: 30000 })
      .toBe(true)
    const snapshot = JSON.parse(await readFile(duplicate, 'utf8')).project
    expect(snapshot.sequences[0].chapters[0].name).toBe('Second change')
    expect(snapshot.id).not.toBe(JSON.parse(original.toString()).project.id)
    expect((await readFile(file)).equals(original)).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
