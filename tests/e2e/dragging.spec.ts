import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { active } from '../../src/shared/project'
import { decode } from '../../src/main/services/files'
import { setup, picker, quit } from './studio'
import { launch } from './helpers'
const path = (n: string) => resolve('tests/fixtures', n)
import { shot, drag, lane, move, point } from './pointer'
test('drop Source ranges, linked pointer moves, cancel, copies, trim existing edits and reopen', async ({}, info) => {
  const root = info.outputPath('drag')
  const {
    app,
    page,
    path: file,
    errors,
    button
  } = await setup(root, 'BARA Drag', ['frames.mp4', 'tone.wav', 'alpha.png', 'bars.png'].map(path))
  const dialog = page.getByRole('dialog'),
    asset = (name: string) => page.getByTestId('library').getByRole('button', { name, exact: true })
  let count = 0
  try {
    await asset('frames.mp4').dblclick()
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('i')
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('o')
    await drag(page, page.locator('[data-source=bothAV]'), 'V1', 180, 'source')
    await expect(lane(page, 'V1')).toHaveAttribute('data-length', '11')
    await expect(lane(page, 'A1')).toHaveAttribute('data-frame', '180')
    await drag(page, asset('alpha.png'), 'V2', 35, 'media', true)
    await expect(lane(page, 'V2')).toHaveCount(1)
    await drag(page, asset('tone.wav'), 'A2', 70)
    await expect(lane(page, 'A2')).toHaveCount(1)
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    for (const kind of ['escape', 'pointer', 'blur']) {
      await move(page, 'V1', 'V3', 140, '', kind)
      await expect(lane(page, 'V1')).toHaveAttribute('data-frame', '180')
      await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    }
    await move(page, 'V1', 'V3', 135, 'linked')
    await expect(lane(page, 'V3')).toHaveAttribute('data-frame', '135')
    await expect(lane(page, 'A1')).toHaveAttribute('data-frame', '135')
    await page.keyboard.down('Alt')
    await move(page, 'V3', 'V1', 50, 'copy')
    await page.keyboard.up('Alt')
    await expect(lane(page, 'A1')).toHaveCount(2)
    await page.locator('#timeline').focus()
    await page.keyboard.press('Control+Alt+l')
    await expect(lane(page, 'V1')).not.toHaveAttribute('data-linked', /.+/)
    await page.keyboard.press('Control+Alt+l')
    await expect(lane(page, 'V1')).toHaveAttribute('data-linked', /.+/)
    await button('Lock V1').click()
    await drag(page, asset('bars.png'), 'V1', 15, 'locked')
    await expect(dialog).toContainText('locked')
    await page.keyboard.press('Escape')
    await button('Unlock V1').click()
    await drag(page, asset('bars.png'), 'V2', 10, 'collision')
    await expect(dialog).toContainText('overlap')
    await page.keyboard.press('Escape')
    await page.getByLabel('Placement mode').selectOption('insertMode')
    await drag(page, asset('bars.png'), 'V2', 86, 'insert')
    await expect(lane(page, 'V2')).toHaveCount(3)
    await page.getByLabel('Placement mode').selectOption('overwriteMode')
    await drag(page, asset('bars.png'), 'V2', 78, 'overwrite')
    await expect(dialog).toContainText('Affected clips')
    await button('Apply').click()
    await page.getByLabel('Placement mode').selectOption('normalMode')
    await asset('bars.png').click()
    await asset('alpha.png').click({ modifiers: ['Control'] })
    await page.getByLabel('Batch layout').selectOption('1')
    await drag(page, asset('alpha.png'), 'V4', 5, 'stack')
    await expect(dialog).toContainText('Tracks to add')
    await shot(page, 'batch')
    await button('Apply').click()
    await expect(lane(page, 'V5')).toHaveCount(1)
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    const stored = active(decode(await readFile(file, 'utf8')))
    expect(stored.tracks.find((t) => t.id === 'V1')!.clips[0].sourceInFrame).toBe(10)
    count = stored.tracks.flatMap((t) => t.clips).length
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const reopened = await launch(root)
  try {
    await picker(reopened.app, [file])
    await reopened.page.keyboard.press('Control+o')
    await expect(reopened.page.locator('[data-clip]')).toHaveCount(count)
    await expect(lane(reopened.page, 'V3')).toHaveAttribute('data-frame', '135')
    expect(reopened.errors).toEqual([])
  } finally {
    await quit(reopened.app)
  }
})

test('external drop through preload reuses existing assets and protects originals', async ({}, info) => {
  const { page, app, button, errors } = await setup(
    info.outputPath('external'),
    'Drop test',
    ['bars.png'].map(path)
  )
  try {
    const pos = await point(page, 'V2', 300)
    await page.evaluate(() => {
      const input = document.createElement('input')
      input.type = 'file'
      input.multiple = true
      input.hidden = true
      input.id = 'nativeTest'
      document.body.append(input)
    })
    await page.locator('#nativeTest').setInputFiles(['bars.png', 'alpha.png'].map(path))
    await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y)!,
        input = document.querySelector('#nativeTest') as HTMLInputElement
      const dataTransfer = new DataTransfer()
      for (const file of Array.from(input.files!)) dataTransfer.items.add(file)
      for (const type of ['dragover', 'drop'])
        el.dispatchEvent(
          new DragEvent(type, { clientX: x, clientY: y, dataTransfer, cancelable: true, bubbles: true })
        )
      input.remove()
    }, pos)
    await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
    await expect(page.getByRole('dialog')).toContainText('Review placement')
    await button('Apply').click()
    await expect(page.locator('[data-asset]')).toHaveCount(2)
    await expect(lane(page, 'V2')).toHaveCount(2)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})

test('BARA Drag and Drop Documentary Test', async ({}, info) => {
  const dir = resolve('.tools/documentary')
  test.skip(!existsSync(dir), 'Run tests/fixtures/documentary.ps1')
  const root = info.outputPath('doc')
  const files = (await readdir(dir))
    .map((n) => resolve(dir, n))
    .concat(['bars.png', 'chart.png', 'alpha.png', 'frames.mp4'].map(path))
  const {
    app,
    page,
    path: file,
    errors,
    button
  } = await setup(root, 'BARA Drag and Drop Documentary Test', files)
  const input = page.getByPlaceholder('Search')
  const asset = async (name: string) => {
    await input.fill(name)
    const result = page.getByTestId('library').getByRole('button', { name, exact: true })
    await result.waitFor()
    return result
  }
  try {
    await button('List View').click()
    const scroll = page.getByTestId('timeline-scroll')
    const first = await asset('Scene 0.mp4')
    const pos = await point(page, 'V1', 2)
    const b = (await first.boundingBox())!
    await page.mouse.move(b.x + 20, b.y + 16)
    await page.mouse.down()
    await page.mouse.move(b.x + 38, b.y + 15, { steps: 5 })
    await page.mouse.move(pos.x, pos.y, { steps: 12 })
    await page.mouse.move(pos.x + 1, pos.y)
    await page.mouse.up()
    await expect(lane(page, 'V1')).toHaveAttribute('data-frame', '0')
    await page.getByLabel('Timeline Zoom', { exact: true }).focus()
    await page.keyboard.press('Home')
    await page.keyboard.press('Tab')
    await drag(page, await asset('Scene 1.mp4'), 'V1', 602, 'snap')
    await expect(lane(page, 'V1').nth(1)).toHaveAttribute('data-frame', '600')
    await drag(page, await asset('Scene 2.mp4'), 'V1', 1200)
    await expect(lane(page, 'V1')).toHaveCount(3)
    await button('Zoom to Fit').click()
    await button('Grid View').click()
    for (const [name, to, frame] of [
      ['Card 0.png', 'V2', 120],
      ['Card 1.png', 'V3', 400],
      ['alpha.png', 'V4', 600],
      ['Audio 0.wav', 'A1', 1],
      ['Audio 1.wav', 'A2', 1],
      ['Audio 2.wav', 'A3', 1]
    ] as const) {
      await drag(page, await asset(name), to, frame)
      await expect(lane(page, to)).toHaveCount(1)
    }
    await input.fill('Card')
    const list = page.locator('[data-asset]')
    await list.nth(2).click()
    await list.nth(3).click({ modifiers: ['Control'] })
    await drag(page, list.nth(2), 'V2', 800, 'sequential')
    await button('Apply').click()
    await expect(lane(page, 'V2')).toHaveCount(3)
    await input.fill('')
    await page.keyboard.down('Alt')
    await move(page, 'V2', 'V2', 410, 'image-copy')
    await page.keyboard.up('Alt')
    await expect(lane(page, 'V2')).toHaveCount(4)
    await page.locator('#timeline').focus()
    await page.keyboard.press('Control+a')
    await move(page, 'V2', 'V2', 220, 'multiple')
    await expect(lane(page, 'V1').first()).toHaveAttribute('data-frame', /^(99|100|101)$/)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Home')
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('Space')
    await expect(page.locator('#program-monitor audio')).toHaveCount(3)
    await page.keyboard.press('k')
    await scroll.evaluate((el) => {
      el.scrollTop = 110
    })
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    const stored = active(decode(await readFile(file, 'utf8')))
    expect(stored.tracks.flatMap((t) => t.clips)).toHaveLength(12)
    for (const [width, height] of [
      [1366, 768],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(160)
      await shot(page, 'documentary-' + width)
    }
    await page.setViewportSize({ width: 1920, height: 1080 })
    await button('Timeline Zoom In').click()
    await scroll.evaluate((el) => {
      el.scrollTop = 110
    })
    const c = (await lane(page, 'V2').first().boundingBox())!,
      r = (await scroll.boundingBox())!
    await page.mouse.move(c.x + 25, c.y + 18)
    await page.mouse.down()
    await page.mouse.move(r.x + r.width - 16, r.y + r.height - 18, { steps: 7 })
    await expect.poll(() => scroll.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50)
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(140)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect(page.getByTestId('drag-overlay')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
