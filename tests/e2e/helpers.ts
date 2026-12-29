import { _electron as electron } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
export async function launch(
  profile: string,
  withoutEngine = false,
  appDir = process.env.BARA_TEST_AUTO_DIR ?? '.'
) {
  await mkdir(profile, { recursive: true })
  const app = await electron.launch({
    cwd: resolve(appDir),
    args: [
      ...(withoutEngine ? ['--disable-bara-engine'] : []),
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--user-data-dir=' + resolve(profile),
      '.'
    ],
    timeout: process.env.BARA_SLOW_UI === '1' ? 90000 : 30000
  })
  try {
    const page = await app.firstWindow({ timeout: 30000 })
    // Only the automation client should drive the pointer during a captured drag.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true))
    page.setDefaultTimeout(process.env.BARA_SLOW_UI === '1' ? 30000 : 5500)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.locator('#studio').waitFor({ timeout: 30000 })
    await app.evaluate(({ dialog }, dir) => {
      dialog.showOpenDialog = async () => ({ filePaths: [dir], canceled: false })
    }, resolve(profile))
    const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
    return { page, app, button, errors }
  } catch (error) {
    await app.close().catch(() => {})
    throw error
  }
}
