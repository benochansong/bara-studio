import { evidencePath } from './evidence'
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
const sample = resolve('test-output/BARA_SUBTITLE_DEMO'),
  ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const shoot = (p: Page, name: string) =>
  p.screenshot({ path: evidencePath('verification/subtitles/') + name + '.png' })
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
  await p.locator('#subtitle-timeline').focus()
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
  await expect(p.getByTestId('duration')).toContainText(bulk ? '00:33:20:00' : '00:01:00:00', {
    timeout: 20000
  })
  await p.waitForTimeout(1450)
  return { p, app, errors }
}
const demo = join(sample, 'BARA_SUBTITLE_DEMO.barastudio')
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

test('Subtitle comparison at 72 encoded frames', async ({}, info) => {
  test.setTimeout(240000)
  const movie = join(sample, 'Exports/BARA_SUBTITLE_DEMO.mp4')
  test.skip(!existsSync(movie) || !existsSync(ff), 'Requires caption demo')
  const source = await readFile(demo, 'utf8'),
    project = decode(source),
    list = active(project).captions!.tracks[0].cues
  const frames = list.flatMap((c) => [0, 1, 35, 75, 148, 149].map((f) => c.startFrame + f))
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
    await captions(p)
    await expect(p.locator('[data-cue-safe]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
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
      if ([225, 675, 975, 1425, 1725].includes(n)) await shoot(p, 'frame' + n)
      measured.push({ n, mae })
    }
    await writeFile(evidencePath('verification/subtitles/comparison.json'), JSON.stringify(measured, null, 2))
    expect(measured.filter((v) => v.mae > 8)).toEqual([])
    expect(errors).toEqual([])
    expect(await readFile(demo, 'utf8')).toEqual(source)
  } finally {
    await quit(app)
  }
})

const captions = async (p: Page) => {
  await p.locator('nav').getByRole('button', { name: 'Captions', exact: true }).click()
  await expect(p.locator('[data-captions]')).toBeVisible()
}
test('Subtitle UI Korean inline edits, waveform, plan, bulk, save', async ({}, info) => {
  test.setTimeout(150000)
  const file = await copy(sample, demo, info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), file)
  const press = (k: string) => p.keyboard.press(k),
    el = (key: string) => p.locator('[data-cue-' + key + ']'),
    tab = (key: string) => p.locator('[data-cue-tab="' + key + '"]').click()
  const editor = el('text').first(),
    focus = () => p.locator('#subtitle-timeline').focus()
  try {
    await captions(p)
    await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute('data-presented-frame', '0')
    await shoot(p, 'workspace')
    const edge = await el('block').first().locator('i').last().boundingBox()
    const pos = edge!.x + 2
    await p.mouse.move(pos, edge!.y + 9)
    await p.mouse.down()
    await p.mouse.move(pos - 65, edge!.y + 9, { steps: 5 })
    await p.mouse.up()
    const right = el('row').first().getByLabel('End')
    await expect(right).toHaveValue('00:00:04.000')
    await focus()
    await press('Control+z')
    await expect(right).toHaveValue('00:00:05.000')
    const old = await editor.inputValue()
    await editor.focus()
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

    await press('Shift+Enter')
    await p.keyboard.insertText('테스트')
    await press('Enter')
    await focus()
    await press('Control+z')
    await expect(editor).toHaveValue(old)
    await press('Control+Shift+z')
    await expect(editor).toHaveValue('대한민국 기술직\n테스트')
    await tab('words')
    await p.getByRole('button', { name: 'Estimate', exact: true }).click()
    await el('wave').click()
    await expect(p.locator('#subtitle-timeline canvas').first()).toBeAttached({ timeout: 20000 })
    await shoot(p, 'wave')
    await tab('search')
    await el('find').fill('기술직')
    await el('replace').fill('기술인')
    await el('search').click()
    await expect(el('all')).toBeVisible()
    await shoot(p, 'find')
    await el('all').click()
    await expect(editor).toHaveValue('대한민국 기술인\n테스트')
    await tab('quality')
    await el('check').click()
    await expect(el('issue').first()).toBeVisible({ timeout: 10000 })
    await shoot(p, 'quality')
    await el('issue').first().click()
    await tab('tracks')
    await p.getByText('Brand Kit', { exact: true }).last().click()
    await p.getByRole('button', { name: 'Apply kit', exact: true }).click()
    await shoot(p, 'tracks')
    await tab('auto')
    await p.getByLabel('Existing cues').selectOption('new')
    await el('script').fill('안녕하세요.\n산업 기술과 기술인을 만나 보세요.')
    await el('generate').click()
    await expect(el('plan')).toBeVisible({ timeout: 10000 })
    await shoot(p, 'plan')
    await el('apply').click()
    await expect(el('lane')).toHaveCount(3)
    await focus()
    await press('Control+z')
    await expect(el('lane')).toHaveCount(2)
    await press('Control+Shift+z')
    await expect(el('lane')).toHaveCount(3)
    await press('Control+s')
    const stored = async () => active(decode(await readFile(file, 'utf8'))).captions!
    await expect.poll(async () => (await stored()).tracks.length).toBe(3)
    expect((await stored()).tracks[0].cues[0].text).toBe('대한민국 기술인\n테스트')
    await p.setViewportSize({ width: 1280, height: 720 })
    await press('Control+,')
    await p.getByLabel('Language').selectOption('ko')
    await press('Escape')
    await p.waitForTimeout(350)
    await shoot(p, 'korean')
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'debug')
    console.log(errors)
    throw e
  } finally {
    await quit(app)
  }
})
test('Subtitle stress search and undo in virtualized list', async ({}, info) => {
  test.setTimeout(150000)
  const root = resolve('test-output/BARA_SUBTITLE_STRESS_TEST')
  const file = await copy(root, join(root, 'BARA_SUBTITLE_STRESS_TEST.barastudio'), info.outputPath('copy'))
  const { p, app, errors } = await open(info.outputPath('profile'), file, true)
  const metric = () =>
    app.evaluate(({ app }) => app.getAppMetrics().map((m) => [m.type, m.memory.workingSetSize]))
  try {
    await captions(p)
    const before = await metric(),
      el = (key: string) => p.locator('[data-cue-' + key + ']')
    expect(await el('row').count()).toBeLessThan(25)
    const original = await el('text').first().inputValue()
    await p.locator('[data-cue-tab="search"]').click()
    await p.getByLabel('Unlocked').selectOption('all')
    await el('find').fill('^')
    await el('replace').fill('✓ ')
    await p.getByLabel('Regex').check()
    const at = Date.now()
    await el('search').click()
    await expect(el('search')).toContainText('5000', { timeout: 15000 })
    const ms = Date.now() - at
    await shoot(p, 'stress')
    const start = Date.now()
    await el('all').click()
    await expect(el('text').first()).toHaveValue('✓ ' + original, { timeout: 30000 })
    const applied = Date.now() - start
    await p.locator('#subtitle-timeline').focus()
    await p.keyboard.press('Control+z')
    await expect(el('text').first()).toHaveValue(original, { timeout: 25000 })
    await p.keyboard.press('Control+Shift+z')
    await expect(el('text').first()).toHaveValue('✓ ' + original, { timeout: 25000 })
    await el('list').evaluate((el) => (el.scrollTop = el.scrollHeight))
    await p.waitForTimeout(500)
    await shoot(p, 'stressEnd')
    await writeFile(
      evidencePath('verification/subtitles/performance.json'),
      JSON.stringify({ before, ms, applied, after: await metric() }, null, 2)
    )
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'debugStress')
    throw e
  } finally {
    await quit(app)
  }
})

test('Subtitle files through Main, damaged legacy data, save and reimport', async ({}, info) => {
  test.setTimeout(90000)
  const { app, page: p, errors } = await launch(info.outputPath('profile'))
  const file = info.outputPath('legacy.srt'),
    dest = info.outputPath('converted.vtt')
  const source = Buffer.concat([
    Buffer.from('1\r\n00:00:00,123 --> 00:00:03,987\r\n'),
    Buffer.from([0xc7, 0xd1, 0xb1, 0xdb]),
    Buffer.from('\r\n\r\n2\r\nbad timestamp\r\nignored')
  ])
  await writeFile(file, source)
  const el = (key: string) => p.locator('[data-cue-' + key + ']')
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  try {
    await p.setViewportSize({ width: 1440, height: 900 })
    await captions(p)
    await p.locator('[data-cue-tab="file"]').click()
    await picker(app, [file])
    await p.getByLabel('Encoding').selectOption('euc-kr')
    await btn('Open file').click()
    await expect(el('script')).toHaveValue(/한글/)
    await el('generate').click()
    await expect(el('plan')).toContainText('Skipped blocks 2')
    await shoot(p, 'file')
    await el('apply').click()
    await expect(el('text').first()).toHaveValue('한글')
    await p.locator('[data-cue-tab="file"]').click()
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false })
    }, dest)
    await p.getByLabel('File type').selectOption('vtt')
    await p.getByLabel('UTF-8 BOM').check()
    await p.getByLabel('CRLF').check()
    await btn('Save selected track').click()
    await expect.poll(() => existsSync(dest)).toBe(true)
    const content = await readFile(dest, 'utf8')
    expect(content).toContain('\uFEFFWEBVTT\r\n')
    expect(content).toContain('00:00:00.123 --> 00:00:03.987\r\n한글')
    await btn('Save selected track').click()
    await expect(p.getByText(/Unable to read or save/)).toBeVisible()
    expect(await readFile(dest, 'utf8')).toBe(content)
    await picker(app, [dest])
    await p.getByLabel('Encoding').selectOption('utf-8')
    await btn('Open file').click()
    await expect(el('script')).toHaveValue(/WEBVTT/)
    await el('generate').click()
    await expect(el('plan')).toContainText('Conflicts 1')
    await expect(el('apply')).toBeDisabled()
    await shoot(p, 'conflict')
    expect(await readFile(file)).toEqual(source)
    expect(errors).toEqual([])
  } catch (e) {
    await shoot(p, 'debugImport')
    throw e
  } finally {
    await quit(app)
  }
})
