import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve, basename } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { encode, decode, rebase } from '../../src/main/services/files'
import { newProject } from '../../src/shared/project'
const source = resolve('test-output/Director41/Comparison/Director_Test_Original')
test('Director scene estimates, presets, locks and bilingual review', async ({}, info) => {
  const root = info.outputPath('empty'),
    p = newProject('Director rules'),
    file = join(root, 'Rules.barastudio')
  p.scriptScenes = [
    { id: 'r1', script: 'How does a robot move?', durationFrames: 180 },
    { id: 'r2', script: 'A sensor measures force.', durationFrames: 180 }
  ]
  await mkdir(root, { recursive: true })
  await writeFile(file, encode(p))
  const { app, page, errors } = await launch(root)
  try {
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Control+Alt+d')
    await page.getByTestId('dir-tab-History').click()
    await page.getByTestId('dir-name').fill('')
    await page.getByTestId('dir-name').press('Enter')
    await expect(page.getByTestId('dir-name')).toHaveValue('B')
    await page.getByTestId('dir-name').fill('Test version')
    await page.getByTestId('dir-name').press('Enter')
    await expect(page.getByTestId('dir-name')).toHaveValue('Test version')
    await page.getByTestId('dir-tab-Advice').click()
    await page.getByTestId('dir-C').click()
    await expect(page.getByTestId('dir-style')).toHaveValue('Cinematic Documentary')
    await page.getByRole('button', { name: 'Lock', exact: true }).click()
    await expect(page.getByTestId('dir-scene-0')).toContainText('▣')
    await page.getByTestId('dir-tab-Quality').click()
    await expect(page.locator('.dir-right')).toContainText('Blocked')
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('Director previews real frames, approves, commits once, undoes, persists and exports', async ({}, info) => {
  test.skip(!existsSync(source), 'Requires generated comparison media')
  test.setTimeout(420000)
  const root = info.outputPath('profile'),
    file = join(root, 'Director.barastudio')
  await mkdir(root, { recursive: true })
  await cp(join(source, 'Media'), join(root, 'Media'), { recursive: true })
  const p = decode(await readFile(join(source, 'Director_Test_Original.barastudio'), 'utf8'))
  for (const a of p.mediaAssets) a.absolutePath = join(root, 'Media', basename(a.absolutePath))
  await writeFile(file, encode(rebase(p, file)))
  const { app, page, errors } = await launch(root),
    ui = (k: string) => page.getByTestId('dir-' + k)
  const load = async () => decode(await readFile(file, 'utf8'))
  try {
    await app.evaluate(
      ({ dialog }, media) => {
        dialog.showMessageBox = async (_win, options?: Electron.MessageBoxOptions) => ({
          response: options?.detail?.endsWith(media) ? 1 : 0,
          checkboxChecked: false
        })
      },
      join(root, 'Media')
    )
    await page.setViewportSize({ width: 1560, height: 960 })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible({ timeout: 120000 })
    await page.keyboard.press('Control+Alt+d')
    await ui('scene-3').click()
    console.log('Opened', await ui('status').textContent())
    await page.screenshot({ path: evidencePath('verification/ai/Director41-open.png') })
    if (process.env.BARA_LOCAL_TEST) {
      await ui('model').locator('summary').click()
      await ui('analyze').click()
      await expect(ui('analyze')).toBeEnabled({ timeout: 200000 })
      console.log('Response', await ui('status').textContent())
      await expect(ui('status')).toContainText(process.env.BARA_LOCAL_TEST, { timeout: 200000 })
      await ui('model').locator('summary').click()
    }
    await ui('approve').click()
    await ui('approved').click()
    console.log('Preview', await ui('status').textContent())
    await expect(ui('apply')).toBeEnabled()
    await ui('play').click()
    await expect(page.locator('.dir-surfaces canvas')).toHaveCount(2)
    await page.waitForTimeout(1400)
    await ui('play').click()
    await page.screenshot({ path: evidencePath('verification/ai/Director41-en.png') })
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.screenshot({ path: evidencePath('verification/ai/Director41-ko.png') })
    await ui('apply').click()
    await page.keyboard.press('Control+s')
    await expect
      .poll(async () => (await load()).ai?.director?.versions[0].receipt?.length ?? 0, { timeout: 30000 })
      .toBeGreaterThan(1)
    const saved = (await load()).ai!.director!.versions[0]
    console.log(
      'Applied',
      saved.receipt?.length,
      Object.values(saved.config.tune).map((t) => t.model)
    )
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+s')
    await expect.poll(async () => !!(await load()).ai?.director).toBe(false)
    await page.keyboard.press('Control+y')
    await page.keyboard.press('Control+s')
    await expect.poll(async () => (await load()).ai?.director?.versions[0].id).toBe(saved.id)
    await page.keyboard.press('Control+o')
    await expect(page.getByTestId('director')).toBeHidden({ timeout: 60000 })
    await page.keyboard.press('Control+Alt+d')
    await ui('tab-History').click()
    await expect(page.locator('.dir-right')).toContainText('적용됨')
    const path = join(root, 'plan.json')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false })
    }, path)
    await page.getByRole('button', { name: 'JSON 내보내기' }).click()
    await expect.poll(() => existsSync(path)).toBe(true)
    expect(JSON.parse(await readFile(path, 'utf8')).scenes).toHaveLength(13)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(
      errors,
      await ui('status')
        .textContent({ timeout: 1500 })
        .catch(() => '')
    )
    await page.screenshot({ path: evidencePath('verification/ai/Director41-error.png') })
    throw e
  } finally {
    await quit(app)
  }
})
