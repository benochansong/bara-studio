import { test, expect } from '@playwright/test'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { decode, encode } from '../../src/main/services/files'
import { freshTrack, makeCue } from '../../src/shared/subtitles/model'
const shots = 'reports/screenshots/Locale'
test('55 • language, settings, IME, drafts and display matrix', async ({}, info) => {
  test.setTimeout(240000)
  await mkdir(shots, { recursive: true })
  const root = info.outputPath('profile')
  const { app, page, errors, button } = await launch(root)
  const doc = page.locator('html')
  try {
    await expect(doc).toHaveAttribute('lang', 'en-US')
    await page.keyboard.press('Control+,')
    await page.getByLabel('Language').selectOption('ko')
    await expect(doc).toHaveAttribute('lang', 'ko-KR')
    await page.locator('.prefSearch').fill('Language')
    await button('언어 및 지역').click()
    await page.locator('.prefSearch').clear()
    await page.getByTestId('region-format').selectOption('ko-KR')
    const preset = page.getByTestId('content-preset')
    await preset.selectOption('2')
    await expect(page.getByTestId('content-scriptLanguage')).toHaveValue('en-US')
    const entry = page.locator('.regionActions input')
    await entry.fill('한글 & English')
    await button('프리셋 저장').click()
    await expect(preset).toHaveValue('5')
    const cdp = await page.context().newCDPSession(page)
    const matrix = []
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160]
    ]) {
      for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: scale,
          mobile: false
        })
        for (const lang of ['en', 'ko']) {
          await page.getByTestId('locale-choice').selectOption(lang)
          await expect(doc).toHaveAttribute('lang', lang === 'en' ? 'en-US' : 'ko-KR')
          await cdp.send('Emulation.clearDeviceMetricsOverride')
          await cdp.send('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: scale,
            mobile: false
          })
          await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBeCloseTo(scale, 4)
          const result = await page.evaluate(async () => {
            await new Promise(requestAnimationFrame)
            const dialog = document.querySelector('dialog')!.getBoundingClientRect()
            const panel = document.querySelector('.prefs .form')!
            const clipped = Array.from(
              document.querySelectorAll<HTMLElement>(
                '.prefs aside button,.regionPanel label,.regionPanel button'
              )
            )
              .filter((el) => el.scrollWidth > el.clientWidth + 2)
              .map((el) => el.innerText.slice(0, 20))
            return {
              inside:
                dialog.top >= -1 &&
                dialog.left >= -1 &&
                dialog.right <= innerWidth + 1 &&
                dialog.bottom <= innerHeight + 1,
              overflow: panel.scrollWidth - panel.clientWidth,
              clipped,
              ratio: devicePixelRatio
            }
          })
          matrix.push({ width, height, scale, lang, ...result })
          if (scale === 1 && (width === 1280 || width === 1920)) {
            await page.locator('.prefs .form').evaluate((el) => {
              el.scrollTop = 0
            })
            const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png' })
            await writeFile(
              shots + '/Settings-' + width + lang + '.png',
              Buffer.from(screenshot.data, 'base64')
            )
          }
        }
      }
    }
    await writeFile('reports/i18n-layout.json', JSON.stringify(matrix, null, 2))
    await cdp.send('Emulation.clearDeviceMetricsOverride')
    await page.getByTestId('locale-choice').selectOption('en')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+n')
    await button('Browse').click()
    const name = page.locator('.projectForm input[required]').first()
    await name.fill('BARA')
    await name.dispatchEvent('compositionstart', { data: 'ㅎ' })
    await name.dispatchEvent('compositionupdate', { data: '한' })
    await page.evaluate(() => {
      const prefs = JSON.parse(localStorage.getItem('bara.preferences')!)
      prefs.region.applicationLanguage = 'ko-KR'
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'bara.preferences', newValue: JSON.stringify(prefs) })
      )
    })
    await expect(doc).toHaveAttribute('lang', 'en-US')
    await page.keyboard.press('Enter')
    await expect(name).toBeVisible()
    await page.keyboard.insertText(' 한글')
    await name.dispatchEvent('compositionend', { data: '한글' })
    await expect(doc).toHaveAttribute('lang', 'ko-KR')
    await expect(name).toHaveValue('BARA 한글')
    await page.evaluate(() => {
      const prefs = JSON.parse(localStorage.getItem('bara.preferences')!)
      prefs.region.applicationLanguage = 'en-US'
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'bara.preferences', newValue: JSON.stringify(prefs) })
      )
    })
    await expect(doc).toHaveAttribute('lang', 'en-US')
    await page.keyboard.press('Control+z')
    await expect(name).toHaveValue('BARA')
    await page.keyboard.press('Control+y')
    await expect(name).toHaveValue('BARA 한글')
    await button('Content languages').click()
    await expect(page.getByTestId('content-projectLanguage')).toHaveValue('en-US')
    await preset.selectOption('3')
    await expect(doc).toHaveAttribute('lang', 'en-US')
    await page.screenshot({ path: shots + '/Project.png' })
    await button('General').click()
    await expect(name).toHaveValue('BARA 한글')
    await button('Create').click()
    await expect(page.getByRole('dialog')).not.toBeVisible()
    const file = join(root, 'BARA 한글.barastudio')
    const data = await readFile(file, 'utf8')
    expect(decode(data).contentLanguages).toMatchObject({
      scriptLanguage: 'ko-KR',
      secondarySubtitleLanguage: 'en-US'
    })
    await page.getByTestId('locale-toggle').click()
    await expect(doc).toHaveAttribute('lang', 'ko-KR')
    expect(await readFile(file, 'utf8')).toBe(data)
    expect(errors).toEqual([])
    expect(
      matrix.filter(
        (x) => !x.inside || x.overflow > 2 || x.clipped.length || Math.abs(x.scale - x.ratio) > 0.0001
      )
    ).toEqual([])
  } catch (e) {
    await page.screenshot({ path: shots + '/Failure.png' }).catch(() => {})
    console.log(errors)
    throw e
  } finally {
    await quit(app)
  }
})

test('55 • stress project selection, timeline and memory across 20 switches', async ({}, info) => {
  test.setTimeout(320000)
  const file = info.outputPath('Stress.barastudio')
  const p = decode(
    await readFile(resolve('test-output/Phase53/BARA_TIMELINE_STRESS_TEST.barastudio'), 'utf8')
  )
  const seq = p.sequences[0]
  const en = freshTrack(seq.id, 2, 'en')
  en.cues = [makeCue(en.id, 'English project', 0, 120)]
  seq.captions!.tracks.push(en)
  const data = encode(p)
  await writeFile(file, data)
  const { app, page, errors } = await launch(info.outputPath('profile'))
  try {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    const lane = page.getByTestId('timeline-scroll')
    const clip = lane.locator('[data-clip]').first()
    await clip.waitFor({ timeout: 90000 })
    await clip.click()
    const current = lane.locator('[data-clip][aria-pressed=true]').first()
    await current.waitFor()
    const state = async () => [
      await current.getAttribute('data-clip'),
      await lane.getAttribute('data-px'),
      await lane.evaluate((e) => [e.scrollLeft, e.scrollTop])
    ]
    const before = await state()
    const mem = () =>
      app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .filter((m) => m.type === 'Tab')
          .reduce((n, m) => n + m.memory.workingSetSize, 0)
      )
    const cdp = await page.context().newCDPSession(page)
    const stats = async () => {
      await cdp.send('HeapProfiler.collectGarbage')
      const { usedSize } = await cdp.send('Runtime.getHeapUsage')
      const { jsEventListeners } = await cdp.send('Memory.getDOMCounters')
      return { usedSize, jsEventListeners }
    }
    const baseline = await stats()
    const start = await mem()
    const durations = await page.evaluate(async () => {
      const times = []
      for (let i = 0; i < 20; i++) {
        const t = performance.now()
        document.querySelector<HTMLButtonElement>('[data-testid=locale-toggle]')!.click()
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        if (document.documentElement.lang !== (i % 2 ? 'en-US' : 'ko-KR')) throw Error('Unexpected locale')
        times.push(performance.now() - t)
      }
      return times
    })
    const peakSample = await mem()
    const final = await stats()
    const end = await mem()
    expect(await state()).toEqual(before)
    expect((await readFile(file, 'utf8')) === data).toBe(true)
    await writeFile(
      'reports/i18n-stress.json',
      JSON.stringify({ start, end, durations, before, errors, baseline, peakSample, final }, null, 2)
    )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
