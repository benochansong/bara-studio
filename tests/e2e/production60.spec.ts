import { test, expect } from '@playwright/test'
import { readFile, writeFile, mkdir, mkdtemp, readdir, stat, copyFile, realpath } from 'node:fs/promises'
import { join, resolve, basename, sep } from 'node:path'
import { decode, encode, rebase } from '../../src/main/services/files'
import { _electron } from '@playwright/test'
import { createHash } from 'node:crypto'
import { dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { picker, quit } from './studio'
import { closeCleanly } from './close60'
const videos = resolve('qa-results/videos')
const logdir = resolve('qa-results/production60')
const allowed = async (f: string) => {
  const path = await realpath(f)
  if (
    ![videos, resolve('test-output')].some((base) => path.toLowerCase().startsWith(base.toLowerCase() + sep))
  )
    throw Error('Unexpected asset')
  return path
}
async function copyForReview(name: string) {
  const base = name === 'Demo' ? resolve('test-output') : videos
  const sources = []
  for (const folder of await readdir(base)) {
    if (!folder.startsWith(name === 'Demo' ? 'Showcase60-' : name + '-')) continue
    const file = join(base, folder, name, name + '.barastudio')
    const checked = await stat(name === 'Demo' ? file : join(base, folder, name, 'validation.json')).catch(
      () => undefined
    )
    if (checked) sources.push({ file, time: checked.mtimeMs })
  }
  if (!sources.length) throw Error('Full export must complete first')
  const from = sources.sort((a, b) => b.time - a.time)[0].file
  const bytes = await readFile(from, 'utf8')
  const p = decode(bytes)
  await mkdir(logdir, { recursive: true })
  const dir = await mkdtemp(join(logdir, name + '-'))
  const file = join(
    dir,
    name === 'Demo' ? 'BARA_STUDIO_1.0_Production_Demo.barastudio' : name + '.barastudio'
  )
  for (const [i, a] of p.mediaAssets.entries()) {
    const src = await allowed(a.absolutePath)
    const folder = join(dir, 'Media', String(i))
    await mkdir(folder, { recursive: true })
    const copy = join(folder, basename(src))
    await copyFile(src, copy, 1)
    a.absolutePath = copy
    a.modifiedAt = (await stat(copy)).mtime.toISOString()
  }
  const original = encode(rebase(p, file))
  await writeFile(file, original, { flag: 'wx' })
  return { from, file, dir, bytes }
}
const digest = async (p: string) =>
  createHash('sha256')
    .update(await readFile(p))
    .digest('hex')
const installed = process.env.BARA60_ISOLATED === '1'
const mode = installed ? 'Installed' : 'Development'
const run = process.env.BARA60_TEST === '1' || installed
for (const name of ['Kido', 'Newssue', 'Growth', 'Career', 'Mechanics', 'Demo']) {
  test('60 local edit, save and render ' + name, async () => {
    test.skip(!run, 'Requires local production fixtures')
    test.setTimeout(1800000)
    const { from, file, dir, bytes } = await copyForReview(name)
    console.log(name, dir)
    const exe: string = installed
      ? JSON.parse(await readFile('release/reports/LIFECYCLE.json', 'utf8')).installed
      : resolve('node_modules/electron/dist/electron.exe')
    const resources = installed ? join(dirname(exe), 'resources') : resolve('resources')
    const asar = installed ? await digest(join(resources, 'app.asar')) : null
    const began = Date.now(),
      demo = name === 'Demo'
    const app = await _electron.launch({
      executablePath: exe,
      args: [
        '--user-data-dir=' + join(dir, 'Profile'),
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        ...(installed ? [] : ['.'])
      ],
      env: { ...process.env, PATH: join(process.env.SystemRoot!, 'System32') },
      timeout: 90000
    })
    const child = app.process()
    const page = await app.firstWindow({ timeout: 60000 })
    const errors: string[] = []
    const key = (s: string) => page.keyboard.press(s)
    const ui = (s: string) => page.getByTestId(s)
    const shot = (id: string) => page.screenshot({ path: join(dir, id + '.png') })
    page.on('pageerror', (e) => errors.push(e.message))
    try {
      await page.setViewportSize({ width: 1760, height: 990 })
      await page.locator('#studio').waitFor({ timeout: 60000 })
      expect(
        await app.evaluate(({ app, dialog, shell }) => {
          dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
          dialog.showMessageBoxSync = () => 1
          shell.showItemInFolder = () => {}
          return app.isPackaged
        })
      ).toBe(installed)
      if (installed) await ui('setup-skip').click()
      if (installed && demo) {
        await picker(app, [dir])
        if (!(await ui('example-News').isVisible()))
          await page.getByRole('button', { name: 'Home', exact: true }).first().click()
        await ui('example-News').click()
        await page.locator('#timeline [data-clip]').first().waitFor({ state: 'attached' })
        await expect(page.getByRole('dialog')).toHaveCount(0)
      }
      await picker(app, [file])
      await key('Control+o')
      await expect(
        page.getByText(demo ? 'BARA STUDIO 1.0 — Production Demo' : name, { exact: true }).first()
      ).toBeAttached({ timeout: 60000 })
      await expect(page.locator('#program-monitor [data-testid=canvas] canvas')).toHaveAttribute(
        'data-presented-frame',
        '0',
        { timeout: 90000 }
      )
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.locator('#timeline').focus()
      await key('m')
      const mark = 'QA 60 ' + name
      await page.getByLabel('Marker name').fill(mark)
      await page.getByRole('button', { name: 'Apply', exact: true }).first().click()
      await key('Control+s')
      await expect
        .poll(async () =>
          decode(await readFile(file, 'utf8')).sequences.some((s) => s.markers.some((m) => m.name === mark))
        )
        .toBe(true)
      await shot('Edit')
      await key('Control+m')
      const filename = demo ? 'BARA_STUDIO_1.0_Production_Demo' : name + '_review'
      await page.getByLabel('File name', { exact: true }).fill(filename)
      if (!demo) {
        await page
          .locator('select:has(option[value="custom"]):has(option[value="area"])')
          .selectOption('custom')
        await page.locator('.engPair input[aria-label]').nth(1).fill('00:00:04:00')
      }
      const start = Date.now()
      await ui('render-now').click({ timeout: 90000 })
      const row = page.locator('[data-job][aria-pressed=true]')
      await expect(row).toHaveAttribute('data-status', /completed|failed/, { timeout: 1300000 })
      await shot('Export')
      expect(
        await row.getAttribute('data-status'),
        (await page.getByRole('dialog').last().innerText()).slice(-600)
      ).toBe('completed')
      const renderMs = Date.now() - start
      const output = join(dir, 'Exports', filename + '.mp4')
      const cmd = (tool: string, args: string[]) =>
        execFileSync(join(resources, 'ffmpeg/win32-x64', tool + '.exe'), ['-v', 'error', ...args], {
          windowsHide: true,
          maxBuffer: 64000000
        })
      const { streams } = JSON.parse(
        cmd('ffprobe', [
          '-count_frames',
          '-show_entries',
          'stream=codec_name,width,height,avg_frame_rate,nb_read_frames,sample_rate,channels,duration',
          '-of',
          'json',
          output
        ]).toString()
      )
      console.log(name, streams)
      const frames = demo ? 5400 : 120
      expect(streams[0]).toMatchObject({
        width: 1920,
        height: 1080,
        avg_frame_rate: '30/1',
        codec_name: 'h264',
        nb_read_frames: String(frames)
      })
      expect(streams[1]).toMatchObject({ codec_name: 'aac', sample_rate: '48000', channels: 2 })
      const pulses: number[] = []
      const shots = demo
        ? [3, 14, 24, 34, 44, 55, 65, 74, 81, 88, 95, 106, 115, 125, 135, 147, 155.5, 165.5, 175]
        : [2]
      for (const s of shots)
        cmd('ffmpeg', [
          '-ss',
          String(s),
          '-i',
          output,
          '-frames:v',
          '1',
          '-vf',
          'scale=640:-2',
          join(dir, 'View-' + String(s).padStart(3, '0') + '.png')
        ])
      if (demo) {
        const samples = cmd('ffmpeg', ['-i', output, '-ac', '1', '-f', 'f32le', '-'])
        let last = -1e6
        for (let i = 0; i < samples.length / 4; i++)
          if (Math.abs(samples.readFloatLE(i * 4)) > 0.02) {
            if (i - last > 4800) pulses.push(i / 48000)
            last = i
          }
        console.log('sync', pulses)
        expect(pulses.length).toBe(2)
        pulses.forEach((s, i) => expect(Math.abs(s - 155 - i * 10)).toBeLessThan(1 / 30))
      }
      let png = 0
      if (name === 'Kido') {
        await picker(app, [dir])
        await ui('frames60').first().click()
        await expect(page.getByText('PNG sequence verified')).toBeVisible({ timeout: 120000 })
        const dst = (await readdir(dir)).find((n) => n.endsWith('-PNG'))!
        png = (await readdir(join(dir, dst))).length
        expect(png).toBe(frames)
      }
      expect(errors).toEqual([])
      expect(await readFile(from, 'utf8')).toBe(bytes)
      await closeCleanly(app, join(dir, 'Profile'))
      const rowData = {
        cleanShutdown: true,
        name,
        mode,
        asar,
        file,
        output,
        renderMs,
        totalMs: Date.now() - began,
        streams,
        pulses,
        png,
        frames,
        mark,
        sha256: await digest(output),
        projectSha256: await digest(file)
      }
      await writeFile(join(dir, 'review.json'), JSON.stringify(rowData, null, 2))
      await writeFile(
        join('release/reports', mode + '60-' + name + '.json'),
        JSON.stringify(rowData, null, 2)
      )
    } catch (e) {
      console.log(
        errors,
        (
          await page
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-800)
      )
      await shot('Failure').catch(() => {})
      throw e
    } finally {
      if (child.exitCode === null) await quit(app)
    }
  })
}
