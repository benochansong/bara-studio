import { test, expect } from '@playwright/test'
import { writeFile, mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { newProject } from '../../src/shared/project'
import { encode } from '../../src/main/services/files'
const e = resolve('../Bara Engine')
const shots = resolve('reports/screenshots/Scene57')
test('ENGINE installation and native camera, model, PNG on timeline', async ({}, info) => {
  test.skip(!existsSync(join(e, 'docs/movie-source.bara-project.json')), 'ENGINE fixture')
  test.setTimeout(300000)
  await mkdir(shots, { recursive: true })
  const root = await mkdtemp(resolve('test-output/SceneUI-'))
  console.log(root)
  const path = join(root, 'Trial.barastudio')
  await writeFile(path, encode(newProject('Trial')))
  const { page, app, button, errors } = await launch(info.outputPath('profile'))
  const key = (s: string) => page.keyboard.press(s)
  const ui = (s: string) => page.getByTestId('scene-' + s)
  try {
    await page.setViewportSize({ width: 1700, height: 980 })
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await key('Control+,')
    await button('BARA Applications').click()
    await page.getByTestId('engine-detect').click()
    await expect(page.getByTestId('engine-launch')).toBeEnabled({ timeout: 35000 })
    await page.getByTestId('engine-test').click()
    await expect(page.locator('.bxEngine')).toContainText(/BARA ENGINE (5|6)\./)
    console.log('installed', await page.locator('.bxEngine h3').innerText())
    await picker(app, [join(e, 'release/r1/release/windows/win-unpacked/BARA ENGINE.exe')])
    await page.getByTestId('engine-locate').click()
    await expect(page.locator('.bxEngine')).toContainText('6.0.0-rc.1')
    await page.screenshot({ path: join(shots, 'Connection.png') })
    await key('Escape')
    await picker(app, [path])
    await key('Control+o')
    await expect(page.getByText('Trial', { exact: true }).first()).toBeVisible()
    await key('Control+Alt+3')
    await expect(ui('studio')).toBeVisible()
    const start = Date.now()
    await picker(app, [join(e, 'docs/movie-source.bara-project.json')])
    await ui('pick').click()
    await expect(ui('add')).toBeVisible({ timeout: 30000 })
    console.log('native preview', Date.now() - start)
    await ui('add').click()
    await page.screenshot({ path: join(shots, 'Native.png') })
    await ui('tab-output').click()
    await ui('photo').click()
    await expect(ui('studio').getByRole('status')).toContainText('.png', { timeout: 30000 })
    await picker(app, [join(e, 'examples/Rock.glb')])
    const before = Date.now()
    await ui('pick').click()
    await expect(ui('add')).toBeVisible({ timeout: 30000 })
    console.log('GLB preview', Date.now() - before)
    await ui('add').click()
    await page.screenshot({ path: join(shots, 'GLB.png') })
    await ui('close').click()
    await key('Control+s')
    await expect
      .poll(async () => JSON.parse(await readFile(path, 'utf8')).project.sceneLibrary?.length, {
        timeout: 30000
      })
      .toBe(2)
    await page.getByTestId('locale-toggle').click()
    await key('Control+Alt+3')
    await expect(ui('studio')).toContainText('3D 스튜디오')
    await expect(ui('canvas')).toBeVisible()
    expect(errors).toEqual([])
  } catch (ex) {
    console.log(errors, (await page.locator('.scMessage,.bxEngine').allInnerTexts()).join(' ').slice(-500))
    await page.screenshot({ path: join(root, 'error.png') })
    throw ex
  } finally {
    await quit(app)
  }
})
