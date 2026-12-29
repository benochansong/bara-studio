import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { launch } from './helpers'
import { quit, picker } from './studio'
test('local diagnostics, media checks and privacy of exported JSON', async ({}, info) => {
  test.setTimeout(360000)
  const root = info.outputPath('diagnostics')
  const screens = process.env.BARA_QA_REPORT ? resolve('reports/screenshots') : root
  const t = performance.now()
  const { app, page, button, errors } = await launch(root)
  const startup = performance.now() - t
  const usage = () =>
    app.evaluate(({ app }) => app.getAppMetrics().reduce((a, x) => a + x.memory.workingSetSize, 0) / 1024)
  const initial = await usage()
  const snap = (name: string) => page.screenshot({ path: join(screens, name + '.png') })
  const dir = join(root, 'Report')
  try {
    await mkdir(dir, { recursive: true })
    await page.setViewportSize({ width: 1366, height: 768 })
    await snap('Home')
    await page.keyboard.press('Control+n')
    await snap('NewProject')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+,')
    await button('Diagnostics').click()
    const qa = page.getByTestId('qa')
    await expect(qa).toContainText('FFprobe', { timeout: 90000 })
    await button('Check FFmpeg').click()
    await expect(button('Test media import')).toBeEnabled({ timeout: 90000 })
    await button('Test media import').click()
    await expect(page.getByTestId('qa-test')).toContainText('Ready', { timeout: 60000 })
    await button('Test rendering').click()
    await expect(page.getByTestId('qa-test')).toContainText(/Test rendering.*Ready/, { timeout: 60000 })
    await button('Check local models').click()
    await expect(button('Export report')).toBeEnabled({ timeout: 90000 })
    await button('Test encoders').click()
    await expect(button('Export report')).toBeEnabled({ timeout: 120000 })
    await picker(app, [dir])
    await button('Export report').click()
    await expect(qa).toContainText('Report saved.')
    await snap('Diagnostics')
    const names = await readdir(dir)
    expect(names).toHaveLength(1)
    const data = await readFile(join(dir, names[0]), 'utf8')
    expect(data).not.toMatch(/Users|token|apiKey|password|file:\/\/|https?:\/\//i)
    const report = JSON.parse(data)
    expect(report.render).toBe('ready')
    expect(report.media).toBe('ready')
    await button('General').click()
    await page.getByLabel('Language').selectOption('ko')
    await button('진단').click()
    await expect(qa).toContainText('최근 출력')
    await page.getByTestId('qa-test').scrollIntoViewIfNeeded()
    await snap('DiagnosticsKO')
    await page.keyboard.press('Escape')
    const end = await usage()
    if (process.env.BARA_QA_REPORT)
      await writeFile(
        'reports/environment-report.json',
        JSON.stringify(
          { ...report, startupMs: startup, initialMiB: initial, afterDiagnosticsMiB: end },
          null,
          2
        )
      )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
