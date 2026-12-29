import { test, expect } from '@playwright/test'
import { _electron as electron } from 'playwright'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, copyFile, mkdir } from 'node:fs/promises'
import { artwork } from '../exchangeFixture'
const home = resolve('../Bara-Canvas/release/windows-x64')
const exe = join(home, 'BARA CANVAS.exe')
test('56 • isolated real BARA CANVAS starts with an image path', async ({}, info) => {
  test.skip(
    process.env.BARA_CANVAS_LOCAL !== '1' || !existsSync(exe),
    'Requires a verified local CANVAS package'
  )
  test.setTimeout(150000)
  const descriptor = JSON.parse(await readFile(join(home, 'resources/app/package.json'), 'utf8'))
  expect(descriptor).toMatchObject({ name: 'bara-canvas', productName: 'BARA CANVAS', main: 'main.mjs' })
  const dir = info.outputPath('handoff')
  await artwork(dir)
  const file = join(dir, 'CanvasHandoff56.png')
  await copyFile(join(dir, 'BaraAsset/layers/badge.png'), file)
  const profile = randomUUID()
  const app = await electron.launch({
    cwd: home,
    executablePath: exe,
    args: [file],
    env: { ...process.env, BARA_DESKTOP_TEST_ID: profile },
    timeout: 60000
  })
  try {
    const page = await app.firstWindow({ timeout: 40000 })
    const state = await app.evaluate(({ app }) => ({
      user: app.getPath('userData'),
      version: app.getVersion()
    }))
    expect(state.user).toContain(profile)
    await mkdir('reports/screenshots/Canvas', { recursive: true })
    await expect
      .poll(
        async () =>
          (await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows()
              .map((w) => w.getTitle())
              .join(' ')
          )) +
          ' ' +
          (await page.locator('body').innerText()),
        { timeout: 45000 }
      )
      .toContain('CanvasHandoff56')
    console.log(
      state.version,
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getTitle()))
    )
    await page.screenshot({ path: 'reports/screenshots/Canvas/Native.png' })
  } finally {
    await app.close()
  }
})
