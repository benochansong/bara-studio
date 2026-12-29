import { test, expect, _electron } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { readFile, mkdir, copyFile } from 'node:fs/promises'
import { ingest } from '../../src/main/scene3d/read'
test('57 • ENGINE RC1 file round-trip into STUDIO reader', async ({}, info) => {
  const exe = resolve('../Bara Engine/release/r1/release/windows/win-unpacked/BARA ENGINE.exe')
  test.skip(!existsSync(exe) || process.env.BARA_ENGINE_LOCAL !== '1', 'Local desktop ENGINE required')
  test.setTimeout(100000)
  const source = info.outputPath('Input.bara-project.json'),
    out = info.outputPath('Saved.bara-project.json')
  await mkdir(info.outputDir, { recursive: true })
  await copyFile(resolve('../Bara Engine/docs/movie-source.bara-project.json'), source)
  const app = await _electron.launch({
    args: ['--user-data-dir=' + info.outputPath('engineProfile')],
    executablePath: exe,
    chromiumSandbox: true,
    timeout: 30000
  })
  try {
    const page = await app.firstWindow()
    await app.evaluate(
      ({ dialog }, { source, out }) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [source] })
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: out })
      },
      { source, out }
    )
    await page.locator('#desk-open').click()
    await expect(page.locator('#objects')).toContainText('회전 막대', { timeout: 20000 })
    await page.keyboard.press('Control+Shift+s')
    await expect.poll(() => existsSync(out), { timeout: 15000 }).toBe(true)
    const src = JSON.parse(await readFile(source, 'utf8'))
    const saved = JSON.parse(await readFile(out, 'utf8'))
    console.log('ENGINE actual save', saved.version, saved.scenes.length, src.scenes.length)
    const { bundle } = await ingest(out)
    expect(bundle.scene.cameras).toHaveLength(3)
    expect(bundle.scene.entities).toHaveLength(2)
    await page.screenshot({ path: resolve('reports/screenshots/Scene57/Engine.png') })
  } finally {
    await app
      .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
      .catch(() => {})
    await app.close().catch(() => {})
  }
})
