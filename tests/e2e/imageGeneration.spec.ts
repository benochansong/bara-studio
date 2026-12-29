import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { readFile, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { decode, encode } from '../../src/main/services/files'
import { active, newProject } from '../../src/shared/project'
import { analyze } from '../../src/shared/storyboard/source'
import { generate } from '../../src/shared/storyboard/generate'
import { defaults, type Settings } from '../../src/shared/storyboard/model'
test('Image Generation workspace · optional real local request, approval, timeline undo and reopen', async ({}, info) => {
  test.setTimeout(450000)
  const live = process.env.BARA_COMFY_TEST === '1',
    root = info.outputPath('profile'),
    file = join(root, '이미지 검증.barastudio'),
    p = newProject(),
    k: Settings = { ...defaults('Documentary', 4, 'ko'), mode: 'Chapter', input: 'Direct' }
  p.name = 'Image studio verification'
  const b = generate(p, k, analyze(p, k, '어두운 서재의 나무 책상에 책 한 권이 펼쳐져 있습니다.'))
  b.scenes[0].shots[0].visual = 'AI Image'
  p.ai = { v: 1, versions: [], routes: [], storyboard: b }
  const { app, page, errors } = await launch(root)
  const ig = (id: string) => page.getByTestId('ig-' + id)
  const load = async () => decode(await readFile(file, 'utf8'))
  let asset = ''
  try {
    await writeFile(file, encode(p))
    await page.setViewportSize({ width: 1560, height: 960 })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Control+Alt+i')
    await expect(ig('prompt')).toBeVisible({ timeout: 60000 })
    await ig('prompt').fill(
      'An open book on a wooden desk in the foreground, reading lamp, a cozy study at night, distant city lights outside, deep blue sky, warm oil painting, cinematic composition.'
    )
    await expect(ig('plan')).toBeDisabled()
    for (const k of [
      'Character',
      'Settings',
      'Batch',
      'Models',
      'Edit',
      'Compare',
      'Gallery',
      'Queue',
      'Generate'
    ])
      await ig('tab-' + k).click()
    if (!live) return
    await ig('inspect').click()
    await expect(ig('model')).toContainText('v1-5-pruned-emaonly.safetensors', { timeout: 50000 })
    await ig('model').selectOption('v1-5-pruned-emaonly.safetensors')
    await ig('plan').click()
    await ig('confirm').click()
    await expect(ig('tab-Gallery')).toHaveText('Gallery 1', { timeout: 180000 })
    await ig('tab-Gallery').click()
    await expect(page.locator('.ig-hero')).toBeVisible()
    await expect
      .poll(() => page.locator('.ig-hero').evaluate((e) => (e as HTMLImageElement).naturalWidth))
      .toBe(768)
    await page.screenshot({ path: evidencePath('verification/ai/ImageStudio.png') })
    await page.getByRole('button', { name: 'Motion preview' }).click()
    await expect.poll(() => page.locator('.ig-motion + .vp-bar input').inputValue()).not.toBe('0')
    await ig('approve').click()
    await ig('send').click()
    await page.getByTestId('sb-apply').click()
    await page.keyboard.press('Control+s')
    await expect
      .poll(
        async () =>
          active(await load()).tracks.some((t) => t.clips.some((c) => c.type === 'image' && !!c.camera)),
        { timeout: 30000 }
      )
      .toBe(true)
    const saved = await load()
    asset = saved.mediaAssets[0].absolutePath
    expect(saved.ai?.images?.results[0].status).toBe('Approved')
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+s')
    await expect.poll(async () => active(await load()).tracks.flatMap((t) => t.clips).length).toBe(0)
    expect((await stat(asset)).size).toBeGreaterThan(2000)
    await page.keyboard.press('Control+y')
    await page.keyboard.press('Control+s')
    await expect
      .poll(async () => active(await load()).tracks.flatMap((t) => t.clips).length)
      .toBeGreaterThan(0)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  if (!live) return
  const next = await launch(root)
  try {
    const q = next.page
    await picker(next.app, [file])
    await q.keyboard.press('Control+o')
    await expect(q.getByText(p.name, { exact: true }).first()).toBeVisible()
    await q.keyboard.press('Control+Alt+i')
    await q.getByTestId('ig-tab-Gallery').click({ timeout: 60000 })
    await expect
      .poll(() => q.locator('.ig-hero').evaluate((e) => (e as HTMLImageElement).naturalWidth))
      .toBe(768)
    await q.keyboard.press('Control+,')
    await q.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await q.keyboard.press('Escape')
    await expect(q.getByTestId('ig-tab-Gallery')).toContainText('갤러리')
    await q.screenshot({ path: evidencePath('verification/ai/ImageStudio-ko.png') })
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})
