import { test, expect, _electron } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { picker } from './studio'
test('58 • installed Korean first launch, real shortcuts, apps and safe mode', async ({}, info) => {
  test.skip(!process.env.BARA58_ISOLATED, 'isolated lifecycle test only')
  test.setTimeout(230000)
  const { dir, installed } = JSON.parse(await readFile('release/reports/LIFECYCLE.json', 'utf8'))
  const answers = []
  const start = async (flags: string[]) => {
    const app = await _electron.launch({
      executablePath: installed,
      args: ['--user-data-dir=' + info.outputPath('profile'), ...flags],
      timeout: 45000
    })
    const page = await app.firstWindow()
    await page.setViewportSize({ width: 1680, height: 990 })
    await page.locator('#studio').waitFor()
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
      dialog.showMessageBoxSync = () => 1
    })
    return { app, page }
  }
  for (const safe of [false, true]) {
    const { app, page } = await start(safe ? ['--safe-mode'] : [])
    try {
      const dialog = page.getByTestId('welcome58')
      await dialog.waitFor({ timeout: 30000 })
      await expect(page.locator('html')).toHaveAttribute('lang', 'ko-KR')
      if (safe) {
        await expect(dialog).toContainText('안전 모드')
        await page.screenshot({ path: 'reports/screenshots/Windows58/Safe.png' })
        continue
      }
      const targets = await app.evaluate(
        ({ shell }, base) =>
          ['Desktop.lnk', 'Menu/BARA STUDIO.lnk'].map((p) => shell.readShortcutLink(base + '/' + p).target),
        join(dir, '한글 편집기')
      )
      expect(targets).toEqual([installed, installed])
      answers.push(targets)
      await dialog.locator('nav button').nth(4).click()
      for (const [prefix, path] of [
        ['canvas', '../Bara-Canvas/release/windows-x64/BARA CANVAS.exe'],
        ['engine', '../Bara Engine/release/r1/release/windows/win-unpacked/BARA ENGINE.exe']
      ]) {
        await picker(app, [resolve(path)])
        await page.getByTestId(prefix + '-locate').click()
        await expect(page.getByTestId(prefix + '-launch')).toBeEnabled({ timeout: 35000 })
        await page.getByTestId(prefix + '-test').click()
      }
      answers.push(await dialog.innerText())
      await page.screenshot({ path: 'reports/screenshots/Windows58/Connected.png' })
      await page.getByTestId('setup-skip').click()
    } finally {
      await app.close().catch(() => {})
    }
  }
  await writeFile('release/reports/INSTALLED_APPS.json', JSON.stringify(answers, null, 2))
})
