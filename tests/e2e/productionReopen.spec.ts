import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { decode } from '../../src/main/services/files'
test('Reopen the five local Phase 4 examples in Production', async ({}, info) => {
  test.setTimeout(480000)
  const list = [
    'Production_Demo_03M',
    'Balanced_Growth_Production',
    'Career_Guide_Production',
    'Full_Production_20M',
    'AI_Shorts_60'
  ].map((n) => resolve('test-output', 'Phase4_Ready', n, n + '.barastudio'))
  test.skip(!list.every((f) => existsSync(f)), 'Run the local production cases first')
  const { app, page, errors } = await launch(info.outputPath('phase'))
  try {
    await page.setViewportSize({ width: 1560, height: 960 })
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (...args: unknown[]) => {
        const opts = args.at(-1) as { buttons?: string[] } | undefined
        return { response: opts?.buttons?.includes('Allow and Remember') ? 1 : 0, checkboxChecked: false }
      }
    })
    for (const [i, file] of list.entries()) {
      const p = decode(await readFile(file, 'utf8')),
        plan = p.ai!.production!
      await picker(app, [file])
      const start = performance.now()
      await page.keyboard.press('Control+o')
      await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible({ timeout: 85000 })
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.keyboard.press('Control+Alt+u')
      await expect(page.locator('.pr-main')).toContainText(plan.config.topic, { timeout: 85000 })
      console.log('Loaded', p.name, Math.round(performance.now() - start), 'ms including UI')
      await page.getByTestId('prod-panel-1').click()
      await expect(page.locator('.pr-issues')).toBeVisible()
      await page.screenshot({ path: 'verification/ai/Production40-' + String.fromCharCode(65 + i) + '.png' })
      await page.getByTestId('prod-panel-0').click()
    }
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
