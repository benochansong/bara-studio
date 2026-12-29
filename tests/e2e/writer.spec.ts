import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { decode } from '../../src/main/services/files'
test('Script review, IME, history, approval, narration and reopen', async ({}, info) => {
  test.setTimeout(300000)
  const root = info.outputPath('profile'),
    name = 'Script review',
    file = join(root, name + '.barastudio')
  const { app, page: p, button, errors } = await launch(root)
  try {
    await p.setViewportSize({ width: 1560, height: 960 })
    await p.keyboard.press('Control+n')
    await button('Browse').click()
    await p.getByLabel('Project Name').fill(name)
    await button('Create').click()
    await expect(p.getByText(name, { exact: true })).toBeVisible()
    await p.keyboard.press('Control+Alt+a')
    const el = (id: string) => p.getByTestId('writer-' + id)
    await p.getByTestId('ai-writer').click()
    await expect(el('topic')).toBeVisible({ timeout: 60000 })
    await el('topic').fill('한국어 테스트')
    await el('topic').dispatchEvent('compositionstart')
    await el('topic').dispatchEvent('keydown', { key: 'Enter', isComposing: true, ctrlKey: true })
    await el('topic').dispatchEvent('compositionend', { data: '트' })
    await expect(el('topic')).toHaveValue('한국어 테스트')
    await el('min').fill('9')
    await el('sec').fill('22')
    await expect(p.locator('.writer-right .time')).toContainText('9:22')
    const raw = join(root, 'input.md')
    await writeFile(
      raw,
      '# 새로운 출발\n\n## 작은 질문\n오늘 새롭게 배우고 싶은 것은 무엇인가요?\n\n## 일상 속 연습\n오늘은 질문 하나를 노트에 남겨 보세요.'
    )
    await picker(app, [raw])
    await el('files').click()
    await button('Import for review…').click()
    // A file preview is valid only for the revision that opened it.
    await expect(button('Apply changes')).toBeVisible()
    await el('topic').fill('검토 중에 수정한 주제')
    await button('Apply changes').click()
    await expect(p.getByTestId('writer').getByRole('alert')).toContainText('Project changed')
    await expect(el('topic')).toHaveValue('검토 중에 수정한 주제')
    await button('Discard').click()
    await el('files').click()
    await button('Import for review…').click()
    await button('Apply changes').click()
    await expect(el('title')).toHaveValue('새로운 출발')
    await el('title').fill('새로운 시작')
    await el('title').blur()
    await p.keyboard.press('Control+z')
    await expect(el('title')).toHaveValue('새로운 출발')
    await p.keyboard.press('Control+y')
    await expect(el('title')).toHaveValue('새로운 시작')
    await p.screenshot({ path: evidencePath('verification/ai/Writer.png') })
    await el('files').click()
    const output = join(root, 'script.json')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, output)
    await el('format').selectOption('json')
    await el('export').click()
    await expect(p.getByTestId('writer')).toContainText('Exported')
    expect(JSON.parse(await readFile(output, 'utf8')).document.title).toBe('새로운 시작')
    await el('approve').click()
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    expect(decode(await readFile(file, 'utf8')).ai?.writer?.draft.status).toBe('approved')
    await el('send').click()
    await expect(p.getByTestId('tts-script')).toHaveValue(/오늘 새롭게/, { timeout: 60000 })
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [file])
    const q = next.page
    await q.keyboard.press('Control+o')
    await expect(q.getByText(name, { exact: true }).first()).toBeVisible()
    await q.keyboard.press('Control+Alt+a')
    await q.getByTestId('ai-writer').click()
    await expect(q.getByTestId('writer-title')).toHaveValue('새로운 시작', { timeout: 60000 })
    await q.keyboard.press('Control+,')
    await q.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await q.keyboard.press('Escape')
    await expect(q.getByTestId('writer')).toContainText('영상 주제')
    await q.screenshot({ path: evidencePath('verification/ai/Writer-ko.png') })
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})

test('Writer quick generation on local model and approval boundary', async ({}, info) => {
  test.skip(!process.env.BARA_LOCAL_TEST, 'explicit local integration')
  test.setTimeout(600000)
  const { app, page: p, errors } = await launch(info.outputPath('writer'))
  const el = (id: string) => p.getByTestId('writer-' + id)
  try {
    await p.setViewportSize({ width: 1540, height: 980 })
    await p.keyboard.press('Control+Alt+a')
    await p.getByTestId('ai-writer').click()
    await expect(el('model')).toContainText(process.env.BARA_LOCAL_TEST!, { timeout: 120000 })
    await el('topic').fill('책을 읽다 떠오른 질문을 한 줄로 남기는 방법')
    await el('min').fill('1')
    await el('run').click()
    await expect(el('approve')).toBeEnabled({ timeout: 420000 })
    await expect(el('title')).not.toHaveValue('')
    await p.screenshot({ path: evidencePath('verification/ai/Writer-local.png') })
    await el('transfer').click()
    await expect(el('send')).toBeDisabled()
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
