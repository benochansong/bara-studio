import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { active } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
import { readFile, writeFile, cp, stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { launch } from './helpers'
import { quit, picker } from './studio'
const sample = resolve('test-output/BARA_COLOR_GRADING_DEMO'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) =>
  p.screenshot({
    path:
      (process.env.BARA_BENCH_UI ? 'reports/screenshots/Performance/' : 'verification/color/') + name + '.png'
  })
const seek = async (p: Page, n: number) => {
  const panel = p.locator('#program-monitor')
  await panel.getByRole('button', { name: 'Current Timecode' }).click()
  await panel
    .getByRole('textbox')
    .fill(
      '00:' +
        String(Math.floor(n / 1800)).padStart(2, '0') +
        ':' +
        String(Math.floor(n / 30) % 60).padStart(2, '0') +
        ':' +
        String(n % 30).padStart(2, '0')
    )
  await p.keyboard.press('Enter')
  await p.locator('#color-timeline').focus()
}

async function open(root: string, project: string, duration = '00:01:00:00') {
  const { page: p, app, errors } = await launch(root)
  await picker(app, [project])
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_w, opts?: Electron.MessageBoxOptions) => {
      if (opts?.buttons?.[1] !== 'Allow and Remember') throw Error('Unexpected dialog')
      return { response: 1, checkboxChecked: false }
    }
  })
  await p.setViewportSize({ width: 1920, height: 1080 })
  await p.keyboard.press('Control+o')
  await expect(p.getByTestId('duration')).toContainText(duration, {
    timeout: 20000
  })
  await p.waitForTimeout(1450)
  await p.keyboard.press('Shift+c')
  await expect(p.locator('[data-color]')).toBeVisible()
  return { p, app, errors }
}
const demo = join(sample, 'BARA_COLOR_GRADING_DEMO.barastudio')
async function copy(root: string, file: string, dir: string) {
  await cp(join(root, 'Media'), join(dir, 'Media'), { recursive: true, preserveTimestamps: true })
  const data = decode(await readFile(file, 'utf8'))
  for (const a of data.mediaAssets) {
    a.absolutePath = join(dir, 'Media', a.originalName)
    a.modifiedAt = (await stat(a.absolutePath)).mtime.toISOString()
  }
  const project = join(dir, 'Studio.barastudio')
  await writeFile(project, encode(rebase(data, project)))
  return project
}

import { Writable } from 'node:stream'
import { probe } from '../../src/main/engine/probe'
import { frameWriter } from '../../src/main/render/motion'
import { plan, type Sources } from '../../src/main/render/plan'
import { snapshotForRender } from '../../src/shared/render'
import { options } from '../../src/shared/engine'
import { recToSrgb, y709 } from '../../src/shared/color/space'
const size = 320 * 180 * 3
async function pixels(p: Page, before = false) {
  const pic = await p
    .locator(before ? '[data-color-overlay]' : '[data-testid=canvas] canvas')
    .evaluate((c: HTMLCanvasElement) => {
      const b = document.createElement('canvas')
      b.width = 320
      b.height = 180
      const ctx = b.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(c, 0, 0, 320, 180)
      return b.toDataURL('image/png').split(',')[1]
    })
  return execFileSync(ff, ['-v', 'error', '-i', 'pipe:0', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {
    input: Buffer.from(pic, 'base64'),
    windowsHide: true
  })
}
function compare(a: Buffer, b: Buffer) {
  let max = 0,
    luma = 0,
    clip = 0
  const channels = [0, 0, 0]
  for (let i = 0; i < size; i += 3) {
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(a[i + c] - b[i + c])
      channels[c] += d
      max = Math.max(max, d)
      if (b[i + c] === 0 || b[i + c] === 255) clip++
    }
    luma += Math.abs(y709(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]))
  }
  return {
    mae: channels.reduce((a, b) => a + b, 0) / size,
    channels: channels.map((v) => (v * 3) / size),
    max,
    luma: (luma * 3) / size,
    clip: clip / size
  }
}
const at = async (p: Page, n: number) => {
  await seek(p, n)
  await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute('data-presented-frame', String(n), {
    timeout: 15000
  })
  await p.waitForTimeout(220)
}
test('Color UI grading, curves, GPU, library, persistence', async ({}, info) => {
  test.setTimeout(process.env.BARA_SLOW_UI ? 420000 : 140000)
  test.skip(!existsSync(demo) || !existsSync(ff))
  const dir = info.outputPath('copy'),
    project = await copy(sample, demo, dir)
  const { p, app, errors } = await open(info.outputPath('profile'), project)
  const tab = (k: string) => p.locator('[data-tab="' + k + '"]').click(),
    btn = (name: string) => p.locator('[data-color]').getByRole('button', { name, exact: true }).first()
  try {
    await at(p, 225)
    await expect(p.locator('[data-plot]')).toHaveCount(4)
    await shoot(p, 'workspace')
    const before = await pixels(p)
    const number = p.getByRole('spinbutton', { name: 'Exposure', exact: true })
    await number.fill('0.82')
    await number.press('Enter')
    await expect(number).toHaveValue('0.82')
    await p.waitForTimeout(800)
    const cpu = await pixels(p)
    expect(compare(before, cpu).mae).toBeGreaterThan(4)
    const benchmark = await btn('GPU').evaluate(async (button: HTMLButtonElement) => {
      const c = document.querySelector<HTMLCanvasElement>('[data-testid=canvas] canvas')!
      const ctx = c.getContext('2d')!
      const ms: number[] = []
      for (let i = 0; i < 10; i++) {
        await new Promise(requestAnimationFrame)
        const t = performance.now()
        button.click()
        ctx.getImageData(0, 0, c.width, c.height)
        ms.push(performance.now() - t)
      }
      return {
        width: c.width,
        height: c.height,
        webgl: ms.filter((_, i) => i % 2 === 0),
        cpu: ms.filter((_, i) => i % 2 === 1)
      }
    })
    const start = Date.now()
    await btn('GPU').click()
    await p.waitForTimeout(390)
    const engine = await p.locator('[data-engine]').innerText()
    const gpu = await pixels(p)
    const vendor = await p.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2'),
        d = gl?.getExtension('WEBGL_debug_renderer_info')
      return d && gl?.getParameter(d.UNMASKED_RENDERER_WEBGL)
    })
    await writeFile(
      process.env.BARA_BENCH_UI ? 'reports/webgl51.json' : 'verification/color/webgl.json',
      JSON.stringify(
        { benchmark, vendor, engine, elapsed: Date.now() - start, ...compare(cpu, gpu) },
        null,
        2
      )
    )
    expect(compare(cpu, gpu).mae).toBeLessThan(3)
    await btn('GPU').click()
    await p.getByTitle('Keyframe · Exposure', { exact: true }).click()

    await tab('wheels')
    await btn('Midtones').click()
    await p.locator('[class*=_wheel_]').click({ position: { x: 110, y: 98 } })
    await shoot(p, 'wheels')
    await tab('curves')
    const graph = p.locator('svg[class*=_graph_]')

    await graph.click()

    await expect(p.locator('svg[class*=_graph_] circle')).toHaveCount(3)
    await p.getByLabel('Compare', { exact: true }).selectOption('vertical')
    await shoot(p, 'curves')
    await btn('Custom').click()
    await p.getByPlaceholder('Look name').fill('Harbor')
    await btn('Save look').click()
    await expect(btn('BARA · Harbor')).toBeVisible()
    await btn('Reference').click()
    await btn('Capture frame').click()
    await expect(btn('F 225')).toBeVisible()
    await at(p, 75)
    await btn('Looks').click()
    await p.locator('[data-preset="16"]').click()
    await tab('lut')
    await btn('Manage LUTs').click()
    await expect(btn('Export .cube')).toBeDisabled()
    await btn('Looks').click()
    await p.locator('[data-preset="2"]').click()
    await btn('Manage LUTs').click()
    await picker(app, [resolve('verification/color/Bara57.cube')])
    await btn('Import .cube').click()
    await expect(p.locator('[data-color] [class*=_card_]')).toHaveCount(3)
    const output = join(dir, 'test.cube')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, output)
    await btn('Export .cube').click()
    await expect.poll(() => existsSync(output)).toBe(true)
    await p.locator('#color-timeline').focus()
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true }).first()).toBeAttached()
    const out = decode(await readFile(project, 'utf8'))
    expect(out.colors?.luts).toHaveLength(3)
    expect(out.colors?.refs).toHaveLength(1)
    expect(out.colors?.looks).toHaveLength(1)
    expect(
      active(out)
        .tracks.flatMap((x) => x.clips)
        .some((c) => c.grades?.some((g) => g.animationChannels.some((x) => x.path === 'basic.exposure')))
    ).toBeTruthy()
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('Color monitor and pre-encode versus final MP4', async ({}, info) => {
  test.setTimeout(200000)
  const movie = join(sample, 'Exports/BARA_COLOR_GRADING_DEMO.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff))
  const project = decode(await readFile(demo, 'utf8'))
  const q = plan(
      snapshotForRender({
        project,
        output: options.parse({ name: 'compare' }),
        range: { start: 0, end: 1800 },
        tracks: [],
        thorough: true
      })
    ),
    files: Sources = new Map()
  for (const a of project.mediaAssets.filter((x) => x.type === 'image')) {
    const path = a.absolutePath!
    files.set(a.id, {
      probe: await probe(ff.replace('ffmpeg.exe', 'ffprobe.exe'), path),
      path,
      revision: '1',
      bytes: 0,
      mtime: 0,
      ino: 0
    })
  }
  const frames = [...Array.from({ length: 12 }, (_, i) => i * 150 + 75), 1660, 1790].sort((a, b) => a - b)
  const encoded = execFileSync(
    ff,
    [
      '-v',
      'error',
      '-i',
      movie,
      '-vf',
      "select='" +
        frames.map((n) => 'eq(n,' + n + ')').join('+') +
        "',scale=320:180:flags=bicubic:in_color_matrix=bt709:out_range=full,format=rgb24",
      '-fps_mode',
      'passthrough',
      '-f',
      'rawvideo',
      '-'
    ],
    { windowsHide: true, maxBuffer: 48000000 }
  )
  for (let i = 0; i < encoded.length; i++) encoded[i] = Math.round(255 * recToSrgb(encoded[i] / 255))
  const { p, app, errors } = await open(info.outputPath('profile'), demo)
  const rows = []
  try {
    for (const [i, n] of frames.entries()) {
      await at(p, n)
      const monitor = await pixels(p)
      await p.getByLabel('Compare', { exact: true }).selectOption('before')
      await p.waitForTimeout(100)
      const source = await pixels(p, true)
      await p.getByLabel('Compare', { exact: true }).selectOption('after')
      const signal = new AbortController().signal
      let data: Buffer = Buffer.alloc(0)
      const pipe = new Writable({
        write(chunk, _, cb) {
          data = Buffer.from(chunk)
          cb()
        }
      })
      await frameWriter(
        ff,
        q,
        files,
        {
          start: n,
          end: n + 1,
          managed: true,
          burn: true,
          items: q.video.filter((x) => x.start <= n && x.end > n)
        },
        signal
      )(pipe, signal)
      const pre = execFileSync(
        ff,
        [
          '-v',
          'error',
          '-f',
          'rawvideo',
          '-s',
          '1920x1080',
          '-pix_fmt',
          'rgba',
          '-i',
          'pipe:0',
          '-vf',
          'scale=320:180:flags=bicubic',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-'
        ],
        { input: data, windowsHide: true }
      )
      const target = encoded.subarray(i * size, (i + 1) * size)
      rows.push({
        n,
        change: compare(source, monitor),
        composition: compare(monitor, pre),
        encode: compare(pre, target),
        final: compare(monitor, target)
      })
    }
    await writeFile('verification/color/comparison.json', JSON.stringify(rows, null, 2))
    expect(rows.filter((x) => x.final.mae > 8 || x.encode.mae > 6 || x.composition.mae > 5)).toEqual([])
    expect(rows.filter((x) => x.change.mae > 1).length).toBeGreaterThan(9)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})

test('Color batch 100, cancel, one undo and redo, project reopen', async ({}, info) => {
  test.setTimeout(220000)
  const key = 'BARA_COLOR_MATCH_100',
    folder = resolve('test-output', key),
    src = join(folder, key + '.barastudio')
  test.skip(!existsSync(src))
  const dest = await copy(folder, src, info.outputPath('batch'))
  const start = decode(await readFile(dest, 'utf8'))
  for (const t of active(start).tracks) for (const c of t.clips) delete c.grades
  await writeFile(dest, encode(start))
  const { p, app, errors } = await open(info.outputPath('profile'), dest, '00:08:20:00')
  const btn = (name: string) => p.locator('[data-color]').getByRole('button', { name, exact: true }).first()
  try {
    await p.locator('[data-tab="auto"]').click()
    await p.getByLabel('Method', { exact: true }).selectOption('reference')
    await p.getByLabel('Targets', { exact: true }).selectOption('all')
    const build = async () => {
      await btn('Analyze & preview').click()
      await expect(btn('Apply plan')).toBeEnabled({ timeout: 55000 })
    }
    const t = Date.now()
    await build()
    await shoot(p, 'batch')
    await btn('Cancel').click()
    await build()
    await btn('Apply plan').click()
    const clips = p.locator('[data-color-clip]').filter({ hasText: '●' })
    await expect(clips).toHaveCount(100)
    await p.locator('#color-timeline').focus()
    await p.keyboard.press('Control+z')
    await expect(clips).toHaveCount(0)
    await p.keyboard.press('Control+Shift+z')
    await expect(clips).toHaveCount(100)
    await p.keyboard.press('Control+s')
    await expect
      .poll(
        async () =>
          active(decode(await readFile(dest, 'utf8')))
            .tracks.flatMap((t) => t.clips)
            .filter((c) => c.grades?.length).length
      )
      .toBe(100)
    await writeFile(
      'verification/color/batch.json',
      JSON.stringify({ elapsedMs: Date.now() - t, clips: 100 })
    )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const again = await open(info.outputPath('reload'), dest, '00:08:20:00')
  try {
    await expect(again.p.locator('[data-color-clip]').filter({ hasText: '●' })).toHaveCount(100)
    expect(again.errors).toEqual([])
  } finally {
    await quit(again.app)
  }
})

test('Color scopes on 500 clips, UHD seeks and Korean narrow display', async ({}, info) => {
  test.setTimeout(150000)
  const folder = resolve('test-output/BARA_COLOR_STRESS_TEST'),
    src = join(folder, 'BARA_COLOR_STRESS_TEST.barastudio')
  test.skip(!existsSync(src))
  const { p, app, errors } = await open(info.outputPath('profile'), src, '00:00:16:20')
  try {
    const data = []
    const watch = () =>
      app.evaluate(({ app }) => app.getAppMetrics().reduce((a, v) => a + v.memory.workingSetSize, 0))
    for (const i of [0, 76, 188, 339, 499]) {
      const start = Date.now()
      await at(p, i)
      data.push({ frame: i, workingSetKiB: await watch(), ms: Date.now() - start })
    }
    await expect(p.locator('[data-color-clip]')).toHaveCount(500)
    await expect(p.locator('[data-plot]')).toHaveCount(4)
    await p.getByLabel('Compare', { exact: true }).selectOption('horizontal')
    await p.getByLabel('Scopes', { exact: true }).selectOption('vector')
    await p.getByLabel('A/B', { exact: true }).selectOption('both')
    await p.waitForTimeout(400)
    await shoot(p, 'uhd')
    await p.getByLabel('Compare', { exact: true }).selectOption('after')
    await p.locator('#color-timeline').focus()
    await p.keyboard.press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 1280, height: 720 })
    await p.locator('[data-tab=wb]').click()
    await expect(p.getByText('중립색 선택')).toBeVisible()
    await p.waitForTimeout(500)
    await shoot(p, 'korean')
    await writeFile('verification/color/uhd.json', JSON.stringify(data, null, 2))
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('Color video probe, scene analysis, sampling and HSL matte', async ({}, info) => {
  test.setTimeout(120000)
  const key = 'BARA_COLOR_VIDEO',
    dir = resolve('test-output', key),
    src = join(dir, key + '.barastudio')
  test.skip(!existsSync(src))
  const file = await copy(dir, src, info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), file, '00:00:02:00')
  const btn = (name: string) => p.locator('[data-color]').getByRole('button', { name, exact: true }).first()
  try {
    await at(p, 25)
    await p.locator('[data-color] summary').first().click()
    await btn('FFprobe').click()
    await expect(p.locator('[data-color] details').first()).toContainText('yuv420p', { timeout: 12000 })

    await btn('Picker').click()
    const overlay = p.locator('[data-color-overlay]')
    await expect(btn('Picker')).toHaveAttribute('aria-pressed', 'true')
    await overlay.click()
    await expect(p.getByText(/HSL .*HSV/).first()).toBeVisible()
    await shoot(p, 'sample')
    await p.locator('[data-tab=hsl]').click()
    await btn('Pick hue').click()
    await overlay.click()
    await btn('Matte').click()
    await p.waitForTimeout(200)
    await shoot(p, 'matte')
    await p.locator('[data-tab=auto]').click()
    await p.getByLabel('Existing', { exact: true }).selectOption('replace')
    await btn('Analyze & preview').click()
    await expect(btn('Apply plan')).toBeEnabled({ timeout: 20000 })
    await btn('Apply plan').click()
    await p.locator('#color-timeline').focus()
    await p.keyboard.press('Control+s')
    await expect
      .poll(
        async () =>
          active(decode(await readFile(file, 'utf8')))
            .tracks.flatMap((t) => t.clips)
            .find((c) => c.type === 'video')?.grades?.[0]?.auto?.samples
      )
      .toBe(5)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
