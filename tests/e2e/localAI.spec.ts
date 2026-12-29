import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { decode } from '../../src/main/services/files'
import { launch } from './helpers'
import { quit, picker } from './studio'
test('Ollama Korean script reviewed approved undo redo and reopen', async ({}, info) => {
  test.skip(!process.env.BARA_LOCAL_TEST, 'explicit local model required')
  test.setTimeout(480000)
  const root = info.outputPath('session'),
    name = 'AI local Korean',
    file = join(root, name + '.barastudio')
  const { app, page: p, errors, button } = await launch(root)
  let text = ''
  try {
    await p.setViewportSize({ width: 1560, height: 960 })
    await p.keyboard.press('Control+n')
    await button('Browse').click()
    await p.getByLabel('Project Name').fill(name)
    await button('Create').click()
    await expect(p.getByText(name, { exact: true })).toBeVisible()
    await p.keyboard.press('Control+Alt+a')
    const el = (id: string) => p.getByTestId(id)
    await expect(el('ai-space')).toBeVisible()
    await el('ai-prompt').fill(
      '미래 산업에서 활용되는 기술직 5가지를 소개하는 한국어 유튜브 영상의 약 30초짜리 친절한 도입부 나레이션만 써 주세요. 검증되지 않은 연봉 수치는 제외하세요.'
    )
    await expect(el('ai-run')).toBeEnabled({ timeout: 100000 })
    await el('ai-space')
      .locator('aside')
      .last()
      .locator('select')
      .first()
      .selectOption({ label: 'ollama · ' + process.env.BARA_LOCAL_TEST })
    // Forced-reasoning models spend part of num_predict before the visible answer.
    const controls = el('ai-space').locator('aside').last()
    await controls.locator('input[type="number"]').nth(2).fill('6000')
    await controls.getByLabel('Timeout (s)').fill('360')
    await el('ai-run').click()
    await expect(el('ai-approve')).toBeEnabled({ timeout: 390000 })
    text = await el('ai-response').inputValue()
    expect(text).toMatch(/[가-힣]/)
    expect(decode(await readFile(file, 'utf8')).ai).toBeUndefined()
    await p.screenshot({ path: 'verification/ai/Local-review.png' })
    await el('ai-approve').click()
    const approved = el('ai-space').getByText('Approved', { exact: true })
    await expect(approved).toBeVisible()
    await p.keyboard.press('Control+z')
    await expect(approved).toHaveCount(0)
    await p.keyboard.press('Control+y')
    await expect(approved).toBeVisible()
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    expect(decode(await readFile(file, 'utf8')).ai?.versions[0].text).toEqual(text)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [file])
    await next.page.keyboard.press('Control+o')
    await expect(next.page.getByText(name, { exact: true }).first()).toBeVisible()
    await next.page.keyboard.press('Control+Alt+a')
    await next.page.getByTestId('ai-history').click()
    await expect(next.page.getByTestId('ai-space').locator('pre').first()).toHaveText(text)
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})
