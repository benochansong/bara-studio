import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { active } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
import { readFile, writeFile, cp, stat } from 'node:fs/promises'
import { previewRGB } from './rgb'
import { execFileSync } from 'node:child_process'
import { launch } from './helpers'
import { quit, picker } from './studio'
const sample = resolve('test-output/BARA_TITLE_DESIGN_DEMO'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) => p.screenshot({ path: 'verification/titles/' + name + '.png' })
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
  await p.locator('#timeline').focus()
}

async function open(root: string, project: string, bulk = false) {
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
  await expect(p.getByTestId('duration')).toContainText(bulk ? '00:08:20:00' : '00:01:00:00', {
    timeout: 20000
  })
  await p.waitForTimeout(1450)
  return { p, app, errors }
}
const demo = join(sample, 'BARA_TITLE_DESIGN_DEMO.barastudio')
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

test('Title comparison at 96 encoded frames', async ({}, info) => {
  test.setTimeout(240000)
  const movie = join(sample, 'Exports/BARA_TITLE_DESIGN_DEMO.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff), 'Requires title demo')
  const source = await readFile(demo, 'utf8'),
    project = decode(source),
    list = active(project).tracks.find((t) => t.id === 'V4')!.clips
  const frames = list.flatMap((c) => [0, 7, 17, 35, 75, 106, 134, 149].map((f) => c.startFrame + f))
  const buffer = execFileSync(
    ff,
    [
      '-v',
      'error',
      '-i',
      movie,
      '-vf',
      "select='" + frames.map((n) => 'eq(n,' + n + ')').join('+') + "',scale=320:180:flags=bicubic",
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-'
    ],
    { windowsHide: true, maxBuffer: 48 * 1024 ** 2 }
  )
  const size = 320 * 180 * 3
  expect(buffer.length).toEqual(size * frames.length)
  const { p, app, errors } = await open(info.outputPath('profile'), demo)
  const measured = []
  try {
    for (const [i, n] of frames.entries()) {
      await seek(p, n)
      const canvas = p.locator('[data-testid=canvas] canvas')
      await expect(canvas).toHaveAttribute('data-presented-frame', String(n), { timeout: 12000 })
      const pic = await canvas.evaluate((c: HTMLCanvasElement) => {
        const b = document.createElement('canvas')
        b.width = 320
        b.height = 180
        const ctx = b.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(c, 0, 0, 320, 180)
        return b.toDataURL('image/png').split(',')[1]
      })
      const data = await previewRGB(pic)
      const target = buffer.subarray(i * size, (i + 1) * size)
      const mae = data.reduce((sum, v, i) => sum + Math.abs(v - target[i]), 0) / size
      if ([226, 406, 1235, 1456, 1606].includes(n)) await shoot(p, 'frame' + n)
      measured.push({ n, mae })
    }
    await writeFile('verification/titles/comparison.json', JSON.stringify(measured, null, 2))
    expect(measured.filter((v) => v.mae > 8)).toEqual([])
    expect(errors).toEqual([])
    expect(await readFile(demo, 'utf8')).toEqual(source)
  } finally {
    await quit(app)
  }
})

test('Title UI native editor, synthetic Korean composition, styling, brand and batch', async ({}, info) => {
  test.setTimeout(120000)
  const file = await copy(sample, demo, info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), file)
  const press = (k: string) => p.keyboard.press(k),
    panel = p.locator('[data-title-panel]'),
    editor = p.locator('[data-title-editor]')
  const btn = (name: string) => panel.getByRole('button', { name, exact: true })
  try {
    await seek(p, 226)
    await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute('data-presented-frame', '226')
    const title = p.locator('[data-title-box]').first()
    await title.dblclick({ position: { x: 50, y: 30 } })
    await expect(editor).toBeFocused()
    await press('Control+a')
    await editor.fill('대한민국 ')
    await editor.evaluate((el: HTMLTextAreaElement) => {
      el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      for (const value of ['ㄱ', '기', '기술', '기술직']) {
        el.value = '대한민국 ' + value
        el.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, data: value }))
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, isComposing: true }))
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }))
      }
      el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '기술직' }))
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: '기술직' }))
    })
    await expect(editor).toHaveValue('대한민국 기술직')
    await p.keyboard.insertText(' 연봉 TOP 10')
    await press('Enter')
    await p.keyboard.insertText('평균 연봉 1억 2,500만 원')
    await editor.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 4))
    await press('Control+u')
    await shoot(p, 'editing')
    await press('Control+Enter')
    await expect(editor).toHaveCount(0)
    await panel.getByText('Typography', { exact: true }).click()
    await panel.getByRole('spinbutton', { name: 'Tracking', exact: true }).fill('3')
    await shoot(p, 'style')
    await btn('Graphic').click()
    await panel.getByLabel('Graphic', { exact: true }).selectOption('callout')
    await shoot(p, 'callout')
    await btn('Motion').click()
    await panel.getByLabel('Animation', { exact: true }).first().selectOption('11')
    await shoot(p, 'motion')
    await btn('Kit').click()
    await panel.getByLabel('Kit', { exact: true }).selectOption('kit-4')
    await shoot(p, 'brand')
    await btn('Set default').click()
    await btn('Auto').click()
    await panel.getByLabel('Input', { exact: true }).selectOption('csv')
    await panel
      .getByLabel('Title data')
      .fill('rank,title,value,unit\n1,시연 직업,85000000,원\n2,가상 자료,1234,원')
    await panel.locator('[data-title-generate]').click()
    await expect(panel.locator('[data-title-stats]')).toContainText('Titles 2')
    await panel.locator('[data-title-stats]').scrollIntoViewIfNeeded()
    await shoot(p, 'batch')
    await btn('Apply all').click()
    await p.locator('#timeline').focus()
    await press('Control+z')
    await press('Control+Shift+z')
    await press('Control+s')
    const stored = async () => decode(await readFile(file, 'utf8'))
    await expect
      .poll(
        async () =>
          active(await stored())
            .tracks.flatMap((t) => t.clips)
            .filter((c) => c.type === 'text').length
      )
      .toBe(15)
    const c = active(await stored()).tracks.find((t) => t.id === 'V4')!.clips[1]
    expect(c.type === 'text' && c.text.value).toBe('대한민국 기술직 연봉 TOP 10\n평균 연봉 1억 2,500만 원')
    expect(c.type === 'text' && c.text.design?.runs[0].style.underline).toBe(true)
    await p.setViewportSize({ width: 1280, height: 720 })
    await press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await p.waitForTimeout(350)
    await shoot(p, 'korean')
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'debug')
    throw e
  } finally {
    await quit(app)
  }
})

test('Title-only project, clipboard, cancel, box handles and template drag', async ({}, info) => {
  test.setTimeout(90000)
  const root = info.outputPath('empty'),
    { app, page: p, button, errors } = await launch(root)
  const press = (s: string) => p.keyboard.press(s)
  try {
    await p.setViewportSize({ width: 2560, height: 1440 })
    await press('Control+n')
    await button('Browse').click()
    await p.getByLabel('Project Name').fill('Words')
    await button('Create').click()
    await expect(p.getByText('Words', { exact: true })).toBeVisible()
    const fonts = await p.evaluate(() => window.studio!.titleAssets('fonts'))
    expect(typeof fonts === 'object' && 'fonts' in fonts && fonts.fonts.includes('Malgun Gothic')).toBe(true)
    await p.locator('#timeline').focus()
    await press('Control+t')
    const ed = p.locator('[data-title-editor]')
    await expect(ed).toBeFocused()
    await ed.fill('한글 한 English 123?!')
    await ed.evaluate((el: HTMLTextAreaElement) => {
      el.setSelectionRange(0, 2)
      const data = new DataTransfer()
      el.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data }))
      el.setSelectionRange(el.value.length, el.value.length)
      el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
    })
    await expect(ed).toHaveValue(/\?!한글$/)
    await press('Control+z')
    await expect(ed).toHaveValue(/\?!$/)
    await press('Control+y')
    await expect(ed).toHaveValue(/\?!한글$/)
    await press('Control+Enter')
    await expect(ed).toHaveCount(0)
    const box = p.locator('[data-title-box]').first()
    await box.dblclick({ position: { x: 35, y: 30 } })
    await ed.fill('Do not save')
    await press('Escape')
    await expect(ed).toHaveCount(0)
    const drag = async (selector: string, dx: number, dy: number) => {
      const b = (await p.locator(selector).first().boundingBox())!
      const x = b.x + b.width * 0.35,
        y = b.y + b.height * 0.52
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + dx, y + dy, { steps: 8 })
      await p.mouse.up()
    }
    await drag('[data-title-box]', 64, -44)
    await drag('[data-title-handle=resize]', 32, 27)
    await shoot(p, 'handles')
    await p
      .locator('[data-title-template="3"]')
      .dragTo(p.locator('[data-row=V3] [data-locked]'), { targetPosition: { x: 30, y: 12 } })
    await p.locator('#timeline').focus()
    await press('Control+s')
    const clips = async () =>
      active(decode(await readFile(join(root, 'Words.barastudio'), 'utf8'))).tracks.flatMap((t) => t.clips)
    await expect.poll(async () => (await clips()).length).toBe(2)
    const c = (await clips()).find((c) => c.trackId === 'V4')!
    expect(c.type === 'text' && c.text.value).toBe('한글 한 English 123?!한글')
    expect(c.type === 'text' && c.text.design?.box.mode).toBe('fixed')
    expect(c.transform.x).toBeGreaterThan(1)
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'debug-direct')
    throw e
  } finally {
    await quit(app)
  }
})
test('500 titles random access and memory', async ({}, info) => {
  test.setTimeout(120000)
  const file = resolve('test-output/BARA_TEXT_STRESS_TEST/BARA_TEXT_STRESS_TEST.barastudio')
  test.skip(!existsSync(file), 'Requires title stress fixture')
  const { app, p, errors } = await open(info.outputPath('profile'), file, true)
  const memory = () =>
    app.evaluate(({ app }) =>
      app.getAppMetrics().map((v) => ({ type: v.type, kib: v.memory?.workingSetSize }))
    )
  const results = []
  try {
    await p.setViewportSize({ width: 3840, height: 2160 })
    const before = await memory()
    for (const n of [1, 14999, 1215, 7403, 323, 11755, 14974, 225, 5000, 1452, 702, 1]) {
      const start = Date.now()
      await seek(p, n)
      await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute(
        'data-presented-frame',
        String(n),
        { timeout: 15000 }
      )
      results.push({ n, ms: Date.now() - start, memory: await memory() })
      if (n === 1215) await shoot(p, 'stress')
    }
    await writeFile('verification/titles/editor-stress.json', JSON.stringify({ before, results }, null, 2))
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})

test('System TTF alias reaches both engines and is missing after restart', async ({}, info) => {
  const font = 'C:/Windows/Fonts/malgun.ttf'
  test.skip(!existsSync(font), 'Windows Korean TTF unavailable')
  test.setTimeout(60000)
  const file = await copy(sample, demo, info.outputPath('fonts'))
  const { app, p, errors } = await open(info.outputPath('profile1'), file)
  const title = p.locator('[data-title-box]').first()
  try {
    await seek(p, 226)
    await title.click({ position: { x: 50, y: 25 } })
    await picker(app, [font])
    const panel = p.locator('[data-title-panel]')
    await panel.getByText('Font · Malgun Gothic', { exact: true }).click()
    await panel.getByRole('button', { name: 'Import', exact: true }).click()
    await expect(panel.getByText('Font · BARA malgun', { exact: true })).toBeVisible({ timeout: 12000 })
    expect(
      await p.evaluate(() =>
        [...document.fonts].some((f) => f.family === 'BARA malgun' && f.status === 'loaded')
      )
    ).toBe(true)
    await panel.getByLabel('Collection', { exact: true }).selectOption('2')
    await shoot(p, 'fonts')
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+s')
    await expect.poll(async () => (await readFile(file, 'utf8')).includes('BARA malgun')).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const reopened = await open(info.outputPath('profile2'), file)
  try {
    await seek(reopened.p, 226)
    await reopened.p
      .locator('[data-title-box]')
      .first()
      .click({ position: { x: 50, y: 25 } })
    await expect(reopened.p.getByText('Missing font. Select a replacement before export.')).toBeVisible()
    await shoot(reopened.p, 'missing')
    expect(reopened.errors).toEqual([])
  } finally {
    await quit(reopened.app)
  }
})
