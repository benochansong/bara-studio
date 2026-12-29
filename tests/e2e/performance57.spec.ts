import { test, expect } from '@playwright/test'
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { cpus, totalmem, release } from 'node:os'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { samples57 } from '../samples57'
import { newProject } from '../../src/shared/project'
import { encode } from '../../src/main/services/files'
import { ingest } from '../../src/main/scene3d/read'
test('57 • separate A–F production sessions, revisions and UHD', async ({}, info) => {
  test.setTimeout(420000)
  const shots = resolve('reports/screenshots/Scene57')
  await mkdir(shots, { recursive: true })
  const root = await mkdtemp(resolve('test-output/Bench57-'))
  console.log(root)
  const path = join(root, 'Bench.barastudio'),
    data = await samples57(root)
  await writeFile(path, encode(newProject('Bench')))
  const { page, app, errors } = await launch(info.outputPath('profile'))
  const ui = (s: string) => page.getByTestId('scene-' + s)
  const metrics = () =>
    app.evaluate(({ app }) => {
      const rows = app.getAppMetrics()
      return {
        cpuPercent: rows.reduce((s, r) => s + r.cpu.percentCPUUsage, 0),
        workingSetMB: rows.reduce((s, r) => s + r.memory.workingSetSize / 1024, 0),
        gpuProcessKB: rows.find((r) => r.type === 'GPU')?.memory.workingSetSize
      }
    })
  const all: Record<string, unknown> = { cpu: cpus()[0].model, os: release(), ramGiB: totalmem() / 1024 ** 3 }
  const key = (s: string) => page.keyboard.press(s)
  const save = () => writeFile('reports/scene57-perf.json', JSON.stringify(all, null, 2))
  try {
    await page.setViewportSize({ width: 1700, height: 980 })
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await picker(app, [path])
    await key('Control+o')
    await expect(page.getByText('Bench', { exact: true }).first()).toBeVisible()
    all.before = await metrics()
    const t = Date.now()
    await key('Control+Alt+3')
    await ui('studio').waitFor()
    all.moduleMs = Date.now() - t
    for (const s of data) {
      const file = join(root, s.sceneId + '.json')
      await writeFile(file, JSON.stringify(s))
      const t0 = performance.now()
      await ingest(file)
      const readMs = performance.now() - t0
      await picker(app, [file])
      const start = Date.now()
      await ui('pick').click()
      await ui('add').waitFor()
      await ui('add').click()
      await expect(page.locator('.scPlay span')).toContainText('ms')
      const loadMs = Date.now() - start
      await page.locator('.scPlay input[type=number]').fill(s.sceneId === 'C' ? '1180' : '15')
      await page.screenshot({ path: join(shots, 'Test' + s.sceneId + '.png') })
      const play = page.locator('.scPlay button')
      await metrics()
      await play.click()
      const gpuPid = await app.evaluate(({ app }) => app.getAppMetrics().find((r) => r.type === 'GPU')?.pid)
      const gpu =
        process.env.BARA_GPU_COUNTERS && gpuPid
          ? promisify(execFile)(
              'powershell.exe',
              [
                '-NoProfile',
                '-Command',
                "$v=Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.Name -match '^pid_" +
                  gpuPid +
                  "_.*engtype_3D' }; if($v){($v|Measure-Object UtilizationPercentage -Maximum).Maximum}"
              ],
              { windowsHide: true, timeout: 7000 }
            )
              .then((r) => (r.stdout.trim() ? Number(r.stdout.trim()) : null))
              .catch(() => null)
          : null
      const speed = await page.evaluate(async () => {
        const stats = document.querySelector('.scPlay span')!
        const values: number[] = []
        const start = performance.now()
        const obs = new MutationObserver(() => values.push(parseFloat(stats.textContent!)))
        obs.observe(stats, { childList: true, subtree: true, characterData: true })
        await new Promise((r) => setTimeout(r, 2400))
        obs.disconnect()
        return {
          fps: (values.length * 1000) / (performance.now() - start),
          meanDrawMs: values.reduce((s, n) => s + n, 0) / values.length
        }
      })
      const resource = await metrics()
      await play.click()
      const time = Date.now()
      await page.locator('.scNodes').nth(1).locator('button').nth(1).click()
      await expect(ui('tab-camera')).toHaveAttribute('aria-pressed', 'true')
      const switchMs = Date.now() - time
      await page.locator('.scTop button').nth(2).click()
      const row: Record<string, unknown> = {
        readMs,
        loadMs,
        ...speed,
        ...resource,
        switchMs,
        gpu3DPercent: await gpu
      }
      all[s.sceneId] = row
      console.log(s.sceneId, row)
      await save()
      await ui('tab-output').click()
      if (s.sceneId === 'F') await page.locator('.scRight select:visible').first().selectOption('3840')
      const render = Date.now()
      await ui('photo').click()
      await expect(ui('studio').getByRole('status')).toContainText('.png', { timeout: 60000 })
      row.photoMs = Date.now() - render
      if (s.sceneId === 'F') {
        await ui('mode').selectOption('auto')
        await writeFile(
          file,
          JSON.stringify({ ...s, sourceRevision: '2', environment: { background: '#003322' } })
        )
        await expect(ui('library')).toContainText('· 2', { timeout: 30000 })
        await page.locator('.scStudio header button[title="Undo"]').click()
        await expect(ui('library').locator('option:checked')).toContainText('· 1')
        await page.locator('.scStudio header button[title="Redo"]').click()
        await expect(ui('library')).toContainText('· 2')
      }
    }
    all.beforeClosing = await metrics()
    await ui('close').click()
    await key('Control+s')
    await expect
      .poll(async () => JSON.parse(await readFile(path, 'utf8')).project.sceneLibrary?.length)
      .toBe(6)
    await page.waitForTimeout(6500)
    all.closed = await metrics()
    const then = Date.now()
    await key('Control+Alt+3')
    await ui('canvas').waitFor()
    await ui('library').selectOption({ index: 6 })
    await expect(ui('studio')).toContainText('10,000 instances · 30')
    all.reopenMs = Date.now() - then
    await save()
    expect(errors).toEqual([])
  } catch (ex) {
    console.log(errors, await page.locator('.scMessage').allInnerTexts())
    await page.screenshot({ path: join(root, 'error.png') })
    throw ex
  } finally {
    await quit(app)
  }
})
