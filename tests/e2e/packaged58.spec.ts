import { test, expect, _electron } from '@playwright/test'
import { mkdir, mkdtemp, readFile, writeFile, stat } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { picker } from './studio'
import { production58 } from '../production58'
import { artwork } from '../exchangeFixture'
import { decode } from '../../src/main/services/files'
const exe = resolve(process.env.BARA58_EXE ?? 'release/win-unpacked/BARA STUDIO.exe')
const resources = join(dirname(exe), 'resources')
test('58 • packaged editor on Windows without developer tools', async () => {
  test.setTimeout(1800000)
  const shots = resolve('reports/screenshots/Windows58')
  await mkdir(shots, { recursive: true })
  const root = await mkdtemp(resolve('test-output/Package58-'))
  console.log('Project', root)
  const profile = join(root, 'Profile'),
    file = await production58(root),
    manifest = await artwork(root)
  const results: Record<string, unknown> = {
    exe,
    root,
    asar: createHash('sha256')
      .update(await readFile(join(resources, 'app.asar')))
      .digest('hex')
  }
  const cmd = (tool: string, args: string[]) =>
    execFileSync(join(resources, 'ffmpeg/win32-x64', tool + '.exe'), ['-v', 'error', ...args], {
      windowsHide: true,
      maxBuffer: 64000000
    })
  const save = () => writeFile('release/reports/PACKAGED_TEST.json', JSON.stringify(results, null, 2))
  for (const reopen of [false, true]) {
    const began = Date.now()
    const env = { ...process.env, PATH: join(process.env.SystemRoot!, 'System32') }
    const app = await _electron.launch({
      executablePath: exe,
      args: [
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-background-timer-throttling',
        '--user-data-dir=' + profile,
        ...(reopen ? ['--', file] : [])
      ],
      cwd: root,
      env,
      timeout: 90000
    })
    const child = app.process()
    const page = await app.firstWindow({ timeout: 60000 })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const key = (s: string) => page.keyboard.press(s)
    const ui = (s: string) => page.getByTestId(s)
    const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
    const tag = reopen ? 'second' : 'first'
    results[tag + 'WindowMs'] = Date.now() - began
    try {
      await page.setViewportSize({ width: 1800, height: 1040 })
      await page.locator('#studio').waitFor({ timeout: 60000 })
      results[tag + 'ReadyMs'] = Date.now() - began
      const appData = await app.evaluate(({ app, dialog }) => {
        dialog.showMessageBoxSync = () => 1
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
        return {
          packaged: app.isPackaged,
          version: app.getVersion(),
          ramMB: app.getAppMetrics().reduce((n, p) => n + p.memory.workingSetSize / 1024, 0)
        }
      })
      expect(appData.packaged).toBe(true)
      results[tag] = appData
      if (!reopen) {
        await ui('welcome58').waitFor({ timeout: 30000 })
        await page.screenshot({ path: join(shots, 'Welcome.png') })
        await button('한국어').click()
        await page.screenshot({ path: join(shots, '한국어.png') })
        await button('English').click()
        await ui('setup-next').click()
        await ui('setup-next').click()
        await expect(ui('welcome58')).toContainText('libx264', { timeout: 90000 })
        results.engineAvailableMs = Date.now() - began
        await page.screenshot({ path: join(shots, 'Hardware.png') })
        await ui('setup-next').click()
        await ui('setup-next').click()
        await page.screenshot({ path: join(shots, 'Applications.png') })
        await ui('setup-skip').click()
        await picker(app, [root])
        await key('Control+n')
        await button('Browse').click()
        await page.getByLabel('Project Name').fill('테스트 작업')
        await button('Create').click()
        await expect(page.getByText('테스트 작업', { exact: true }).first()).toBeVisible({ timeout: 30000 })
        await picker(app, [join(root, 'Media', '동력 전달.mp4')])
        await key('Control+i')
        await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
        await expect(ui('progress')).toContainText('Completed', { timeout: 90000 })
        await button('Close').click()
        await key('Control+s')
        await expect(page.getByText('Saved', { exact: true }).first()).toBeAttached()
        await picker(app, [file])
        await key('Control+o')
        await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 60000 })
        await picker(app, [manifest])
        await key('Control+Shift+j')
        await ui('canvas-import').click()
        await ui('canvas-layers').click()
        await ui('canvas-place').selectOption('overlay')
        await ui('canvas-duration').fill('230')
        await ui('canvas-preset').selectOption('parallax')
        await ui('canvas-commit').click()
        await expect(ui('canvas-row')).toHaveCount(2, { timeout: 45000 })
        await key('Escape')
        const stamp = (await stat(file)).mtimeMs
        await key('Control+s')
        await expect.poll(async () => (await stat(file)).mtimeMs, { timeout: 60000 }).toBeGreaterThan(stamp)
        expect(decode(await readFile(file, 'utf8')).canvasLinks?.length).toBe(2)
        await page.screenshot({ path: join(shots, 'Edit.png') })
      } else {
        await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
        results.reopenedMs = Date.now() - began
        await expect(ui('welcome58')).not.toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
        await page.screenshot({ path: join(shots, 'Restored.png') })
        const t = Date.now()
        await key('Control+m')
        await page.getByLabel('File name', { exact: true }).fill('Windows 편집')
        await ui('render-now').click({ timeout: 90000 })
        const row = page.locator('[data-job][aria-pressed=true]')
        await expect(row).toHaveAttribute('data-status', /completed|failed/, { timeout: 1300000 })
        expect(
          await row.getAttribute('data-status'),
          (await page.getByRole('dialog').last().innerText()).slice(-500)
        ).toBe('completed')
        results.renderMs = Date.now() - t
        await page.screenshot({ path: join(shots, 'Export.png') })
        await key('Escape')
        const out = join(root, 'Exports/Windows 편집.mp4')
        console.log(out)
        const { streams } = JSON.parse(
          cmd('ffprobe', [
            '-count_frames',
            '-show_entries',
            'stream=codec_name,width,height,avg_frame_rate,nb_read_frames,sample_rate,channels,duration',
            '-of',
            'json',
            out
          ]).toString()
        )
        results.output = out
        results.streams = streams
        expect(streams[0]).toMatchObject({
          width: 1920,
          height: 1080,
          avg_frame_rate: '30/1',
          codec_name: 'h264',
          nb_read_frames: '1800'
        })
        expect(streams[1]).toMatchObject({ sample_rate: '48000', channels: 2 })
        results.frames = 1800
        for (const n of [2, 12, 24, 34, 47, 57])
          cmd('ffmpeg', [
            '-ss',
            String(n),
            '-i',
            out,
            '-frames:v',
            '1',
            '-y',
            join(shots, 'Frame' + n + '.png')
          ])
        const audio = cmd('ffmpeg', ['-i', out, '-ac', '1', '-f', 'f32le', '-'])
        const pulses: number[] = []
        let last = -1e6
        for (let i = 0; i < audio.length / 4; i++)
          if (Math.abs(audio.readFloatLE(i * 4)) > 0.02) {
            if (i - last > 4800) pulses.push(i / 48000)
            last = i
          }
        results.pulses = pulses
        expect(pulses.length).toBe(6)
        pulses.forEach((s, i) => expect(Math.abs(s - 5 - 10 * i)).toBeLessThan(1 / 30))
      }
      expect(errors).toEqual([])
    } catch (e) {
      await page.screenshot({ path: join(root, 'failure.png') }).catch(() => {})
      console.log(errors, (await page.locator('body').innerText()).slice(-540))
      throw e
    } finally {
      const closed = Date.now()
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => {})
      await Promise.race([
        new Promise<void>((r) => setTimeout(r, 1600)),
        new Promise<void>((r) => {
          if (child.exitCode !== null) r()
          else child.once('exit', () => r())
        })
      ])
      if (child.exitCode === null) await app.close().catch(() => {})
      results[tag + 'CloseMs'] = Date.now() - closed
      results.closed = child.exitCode !== null
      await save()
    }
  }
  console.log(results)
})
