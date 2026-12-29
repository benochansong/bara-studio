import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { launch } from './helpers'
import { quit, picker } from './studio'
test('DOCX and PDF Korean round trip', async ({}, info) => {
  test.setTimeout(270000)
  const root = info.outputPath('docs')
  const { app, page: p, errors, button } = await launch(root)
  try {
    await p.setViewportSize({ width: 1520, height: 940 })
    await p.keyboard.press('Control+Alt+a')
    await p.getByTestId('ai-writer').click()
    const el = (id: string) => p.getByTestId('writer-' + id)
    await expect(el('topic')).toBeVisible({ timeout: 60000 })
    await el('title').fill('한국어 대본 테스트')
    await button('+ Chapter').click()
    await button('+ Paragraph').click()
    await p.locator('.writer-line textarea').first().fill('어제의 나에게 질문을 건넵니다.')
    for (const ext of ['docx', 'pdf']) {
      const file = join(root, 'chapter.' + ext)
      await el('files').click()
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath })
      }, file)
      await el('format').selectOption(ext)
      await el('export').click()
      await expect
        .poll(
          async () =>
            readFile(file).then(
              (x) => x.length,
              () => 0
            ),
          { timeout: 30000 }
        )
        .toBeGreaterThan(500)
      await picker(app, [file])
      await button('Import for review…').click()
      await expect(button('Apply changes')).toBeVisible({ timeout: 30000 })
      await expect(p.locator('.writer-body pre')).toContainText('어제의 나에게')
      await button('Discard').click()
    }
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('Read local production projects in Electron', async ({}, info) => {
  test.skip(!process.env.BARA_LOCAL_TEST, 'requires local production run')
  test.setTimeout(360000)
  const { app, page: p, errors } = await launch(info.outputPath('local-pack'))
  try {
    await p.setViewportSize({ width: 1600, height: 980 })
    await app.evaluate(({ dialog }, folder) => {
      dialog.showMessageBox = async (...args: (Electron.BaseWindow | Electron.MessageBoxOptions)[]) => {
        const opts = args.at(-1)
        if (
          !opts ||
          !('message' in opts) ||
          opts.message !== 'Open the narration WAV files included with this project?' ||
          !opts.detail?.endsWith(folder)
        )
          throw Error('unexpected media permission')
        return { response: 1, checkboxChecked: false }
      }
    }, resolve('test-output/Script34-production/Speech'))
    for (const [i, key] of ['A', 'B', 'C'].entries()) {
      await picker(app, [resolve('test-output/Script34-production', key + '.barastudio')])
      await p.keyboard.press('Control+o')
      await expect(
        p
          .getByText(
            'BARA STUDIO — ' +
              ['Career Guide Script Demo', 'Technology Documentary Demo', 'Balanced Growth Demo'][i],
            { exact: true }
          )
          .first()
      ).toBeVisible({ timeout: 45000 })
      await p.keyboard.press('Control+Alt+a')
      await p.getByTestId('ai-writer').click()
      await expect(p.getByTestId('writer-topic')).toHaveValue([/기술 분야/, /미래 산업/, /제자리/][i], {
        timeout: 60000
      })
      if (key === 'C') await expect(p.locator('.writer-right')).toContainText('9:12')
      await p.screenshot({ path: 'verification/ai/Writer-' + key + '.png' })
    }
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
