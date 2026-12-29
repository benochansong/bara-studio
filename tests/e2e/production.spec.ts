import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { newProject } from '../../src/shared/project'
import { newBook } from '../../src/shared/script/model'
import { paragraph, chapter } from '../../src/shared/script/chapters'
import { encode, decode } from '../../src/main/services/files'
test('Production wizard, local pipeline, approvals, package, undo and checkpoint reopen', async ({}, info) => {
  test.setTimeout(420000)
  const root = info.outputPath('profile'),
    file = join(root, 'Production.barastudio')
  await mkdir(root, { recursive: true })
  const p = newProject('Production 40'),
    writer = newBook(p.id)
  const topic = '로봇의 움직임',
    d = writer.draft
  d.settings.topic = topic
  d.settings.target = 60
  const ch = chapter('로봇')
  ch.paragraphs = Array.from({ length: 12 }, (_, i) =>
    paragraph('로봇 팔의 움직임을 관찰합니다. 힘과 위치를 비교하는 실습 ' + (i + 1) + '입니다.', d.settings)
  )
  d.chapters.push(ch)
  p.ai = { v: 1, routes: [], versions: [], writer }
  await writeFile(file, encode(p))
  const load = async () => decode(await readFile(file, 'utf8'))
  const { app, page, errors } = await launch(root)
  const ui = (x: string) => page.getByTestId('prod-' + x)
  try {
    await page.setViewportSize({ width: 1560, height: 960 })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Control+Alt+u')
    await ui('topic').fill(topic, { timeout: 60000 })
    await page.screenshot({ path: evidencePath('verification/ai/ProductionWizard40.png') })
    for (let i = 0; i < 2; i++) await ui('next').click()
    await ui('duration').fill('60')
    for (let i = 0; i < 4; i++) await ui('next').click()
    await ui('create').click()
    await expect(ui('run')).toBeVisible()
    await page.keyboard.press('Control+z')
    await expect(ui('topic')).toBeVisible()
    await page.keyboard.press('Control+y')
    await ui('auto-save').check()
    await ui('run').click()
    await expect
      .poll(async () => (await load()).ai?.stock?.plan?.rows.length ?? 0, { timeout: 65000 })
      .toBeGreaterThan(0)
    expect((await load()).ai!.production!.checkpoints.length).toBeGreaterThan(0)
    await page.screenshot({ path: evidencePath('verification/ai/Production40.png') })
    await ui('panel-1').click()
    await expect(page.locator('.pr-issues')).toBeVisible()
    await ui('panel-2').click()
    await ui('panel-3').click()
    await picker(app, [root])
    await ui('package').click()
    await expect(ui('delivered')).toBeVisible({ timeout: 45000 })
    const dir = (await readdir(root)).find((x) => x.startsWith('BARA_Production-'))!
    const copy = decode(await readFile(join(root, dir, 'Project', 'Project.barastudio'), 'utf8'))
    expect(copy.ai!.production!.id).toBe((await load()).ai!.production!.id)
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await ui('panel-0').click()
    await expect(ui('run')).toContainText('제작 실행')
    await page.screenshot({ path: evidencePath('verification/ai/Production40-ko.png') })
    await ui('stage-10').click()
    await ui('open').click()
    await expect(page.getByTestId('ai-storyboard')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('ai-production').click()
    await expect(ui('run')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [file])
    await next.page.keyboard.press('Control+o')
    await expect(next.page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await next.page.keyboard.press('Control+Alt+u')
    await expect(next.page.getByTestId('prod-run')).toBeVisible({ timeout: 60000 })
    await expect(next.page.locator('.pr-main')).toContainText(topic)
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})

test('Production starts a local script and hands it to the storyboard without approving it', async ({}, info) => {
  test.skip(!process.env.BARA_LOCAL_TEST, 'Local Ollama required')
  test.setTimeout(600000)
  const root = info.outputPath('topic'),
    file = join(root, 'NewTopic.barastudio')
  await mkdir(root, { recursive: true })
  const p = newProject('Production local')
  await writeFile(file, encode(p))
  const { app, page, errors } = await launch(root)
  const el = (id: string) => page.getByTestId('prod-' + id)
  try {
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Control+Alt+u')
    await el('topic').fill('산업용 로봇이 상자를 옮기는 세 단계', { timeout: 90000 })
    for (let i = 0; i < 2; i++) await el('next').click()
    await el('duration').fill('60')
    for (let i = 0; i < 4; i++) await el('next').click()
    await el('create').click()
    await el('auto-save').check()
    await el('stage-5').click()
    await el('script').click()
    await expect(el('run')).toBeEnabled({ timeout: 480000 })
    const q = decode(await readFile(file, 'utf8'))
    console.log(
      'Draft',
      q.ai?.writer?.draft.title,
      q.ai?.storyboard?.scenes.length,
      await page.locator('.pr-note').textContent()
    )
    expect(q.ai?.writer?.draft.title).toBeTruthy()
    expect(q.ai?.writer?.draft.status).not.toEqual('approved')
    expect(q.ai?.storyboard?.scenes.length).toBeGreaterThan(0)
    expect(errors).toEqual([])
    await page.screenshot({ path: evidencePath('verification/ai/ProductionLocal40.png') })
  } finally {
    await quit(app)
  }
})
