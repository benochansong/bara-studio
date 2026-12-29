import { test, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'
import { quit, picker } from './studio'
test('Research · local library, citations, report, PDF pages and DOCX', async ({}, info) => {
  test.setTimeout(340000)
  const root = info.outputPath('research')
  const { app, page: p, errors, button } = await launch(root)
  try {
    await p.setViewportSize({ width: 1580, height: 960 })
    await p.keyboard.press('Control+Alt+a')
    await p.getByTestId('ai-research').click()
    await p.getByTestId('research-new').click({ timeout: 60000 })
    const rs = (k: string) => p.getByTestId('rs-' + k)
    await rs('topic').fill('가상 통계 검토')
    await button('Plan queries').click()
    await expect(rs('web')).toBeDisabled()
    const txt = join(root, 'Test.txt'),
      csv = join(root, 'Test.csv')
    await writeFile(txt, '가상 직업별 임금 보고서\n2026년 평균 연봉 5,000만 원')
    await writeFile(csv, '항목,단위 원\n임금,"50,000,000"')
    await picker(app, [csv, txt])
    await rs('import').click()
    await expect(p.locator('.rs-main')).toContainText('평균 연봉', { timeout: 45000 })
    await p
      .locator('.rs-main article')
      .filter({ hasText: '평균 연봉' })
      .getByRole('button', { name: '+ Evidence' })
      .click()
    await rs('Compare').click()
    await expect(p.locator('.rs-main')).toContainText('50000000')
    await p.screenshot({ path: 'verification/ai/Research.png' })
    for (const ext of ['docx', 'pdf']) {
      await rs('Publish').click()
      const file = join(root, 'Research.' + ext)
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath })
      }, file)
      await rs('format').selectOption(ext)
      await rs('export').click()
      await expect
        .poll(
          () =>
            readFile(file).then(
              (b) => b.length,
              () => 0
            ),
          { timeout: 40000 }
        )
        .toBeGreaterThan(500)
      await picker(app, [file])
      await rs('import').click()
      await expect(p.locator('.rs-main article').filter({ hasText: '가상 통계 검토' }).first()).toBeVisible({
        timeout: 50000
      })
      if (ext === 'pdf') {
        await expect(p.locator('.rs canvas')).toBeVisible()
        await expect(p.locator('.rs').getByText('OCR · ko', { exact: true })).toBeEnabled({ timeout: 50000 })
        await p.screenshot({ path: 'verification/ai/ResearchPDF.png' })
        await p.locator('.rs').getByText('OCR · ko', { exact: true }).click()
        await expect(p.locator('.rs-main')).toContainText('check against original', { timeout: 60000 })
        await expect(p.locator('.rs-main textarea').first()).toHaveValue(/조사|검토|가상/)
        await button('→').first().click()
        await expect(p.locator('.rs').getByText('OCR · ko', { exact: true })).toBeEnabled({ timeout: 40000 })
      }
    }
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
