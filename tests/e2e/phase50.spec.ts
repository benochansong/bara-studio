import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { mkdir, writeFile, readFile, cp, readdir } from 'node:fs/promises'
import { setup, picker, quit } from './studio'
import { compareOutput } from './compareOutput'
import { existsSync } from 'node:fs'
import { launch } from './helpers'
import { decode, encode, rebase } from '../../src/main/services/files'
import { active, contentLength } from '../../src/shared/project'
import { outputKey } from '../../src/shared/production/pipeline'

const script = [
  '오늘의 작은 기록을 시작해요.',
  '햇빛이 드는 자리에 앉아 보세요.',
  '빈 종이에 오늘의 목표를 적어요.',
  '첫 번째 칸에는 읽은 시간을 씁니다.',
  '두 번째 칸은 걸은 시간을 위한 자리예요.',
  '마지막 칸에는 정리한 시간을 넣어요.',
  '가상 기록에서 가장 긴 막대는 걷기예요.',
  '짧은 시간도 기록하면 눈에 보입니다.',
  '내일도 이어 갈 수 있는 일을 고르세요.',
  '책 한 쪽을 읽는 일도 좋아요.',
  '읽은 자리를 표시하고 책을 덮습니다.',
  '작은 기록으로 오늘을 마무리해요.'
]
function pulses() {
  const hz = 48000,
    size = hz * 60 * 2,
    b = Buffer.alloc(size + 44)
  b.write('RIFF')
  b.writeUInt32LE(size + 36, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(hz, 24)
  b.writeUInt32LE(hz * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(size, 40)
  for (const t of [0.5, 30.5, 59.5])
    for (let j = 0; j < 4800; j++)
      b.writeInt16LE(
        Math.round(9000 * Math.sin((Math.PI * j) / 24) * Math.min(1, j / 48, (4800 - j) / 48)),
        44 + 2 * (t * hz + j)
      )
  return b
}
test('offline production via Generate Video, import, render and reload', async ({}, info) => {
  test.setTimeout(1400000)
  const root = info.outputPath('한글 편집 공간'),
    base = process.env.BARA_SMOKE_RUN
      ? resolve('test-output/Phase50', process.env.BARA_SMOKE_RUN)
      : info.outputPath('Delivery')
  const input = join(base, 'Input'),
    screens = process.env.BARA_QA_REPORT ? resolve('reports/screenshots') : join(base, 'screens')
  await mkdir(input, { recursive: true })
  await mkdir(screens, { recursive: true })
  const dir = resolve('test-output/Graphics43/Graphics_Growth/Media')
  const files = existsSync(dir)
    ? (await readdir(dir)).filter((x) => x.endsWith('.png')).map((x) => join(dir, x))
    : ['bars.png', 'chart.png'].map((x) => resolve('tests/fixtures', x))
  const wav = join(input, 'Sync.wav'),
    csv = join(input, '가상 기록.csv'),
    txt = join(input, '오늘의 작은 기록.txt')
  await writeFile(wav, pulses(), { flag: 'wx' })
  await writeFile(csv, '활동,가상 시간(분)\n읽기,15\n걷기,25\n정리,10', { flag: 'wx' })
  await writeFile(txt, script.join('\n'), { flag: 'wx' })
  const signal = join(input, 'Opening.wav'),
    marker = pulses().subarray(0, 44 + 48000 * 2)
  marker.writeUInt32LE(marker.length - 8, 4)
  marker.writeUInt32LE(marker.length - 44, 40)
  await writeFile(signal, marker, { flag: 'wx' })
  const { app, page, path, errors } = await setup(root, 'QA Studio', [
    ...files,
    wav,
    signal,
    resolve('tests/fixtures/frames.mp4')
  ])
  const original = await readFile(path, 'utf8'),
    name = 'BARA STUDIO OFFLINE PRODUCTION TEST'
  page.on('dialog', (d) => d.accept())
  const ui = (k: string) => page.getByTestId('oc-' + k)
  const snap = (k: string) => page.screenshot({ path: join(screens, k + '.png') })
  let file = ''
  try {
    await page.setViewportSize({ width: 1512, height: 960 })
    await snap('Editor')
    await page.locator('nav').getByRole('button', { name: 'Home', exact: true }).click()
    await snap('CreatorHome')
    await page.getByTestId('home-creator').click()
    await ui('topic').fill('오늘의 작은 기록')
    await picker(app, [txt])
    await page.getByRole('button', { name: 'Document', exact: true }).click()
    await expect(ui('script')).toHaveValue(/햇빛/)
    await picker(app, [csv])
    await ui('add-data').click()
    await page.getByLabel('Fictional data').check()
    await ui('inputType').selectOption('Script')
    await ui('duration').fill('60')
    await ui('visualStyle').selectOption('0')
    await ui('narration').selectOption('Recorded')
    await ui('recording').selectOption({ label: 'Sync.wav' })
    await ui('subtitles').selectOption('Bilingual')
    await page
      .getByPlaceholder('One translated line per scene')
      .fill(
        [
          'Start a short journal today.',
          'Find a sunny place to sit.',
          'Write your goal on a blank page.',
          'First, note your reading time.',
          'The next box is for walking.',
          'Last, note time spent tidying up.',
          'Walking took the most time in this example.',
          'Even a few minutes count.',
          'Choose something you can do tomorrow.',
          'A single page is enough.',
          'Mark your place and close the book.',
          'End your day with a short note.'
        ].join('\n')
      )
    for (const el of await ui('asset').all()) {
      if ((await el.locator('..').innerText()).includes('frames.mp4')) await el.uncheck()
      else await el.check()
    }
    await ui('rights').check()
    await page.getByRole('button', { name: 'Advanced settings' }).click()
    await page.getByRole('button', { name: '2 Topic' }).click()
    await ui('title').fill(name)
    await page.getByRole('button', { name: /^9 / }).first().click()
    await ui('sound').selectOption({ label: 'Opening.wav' })
    await page.getByRole('button', { name: 'Simple', exact: true }).click()
    await snap('Creator')
    await ui('plan').click()
    await expect(ui('shot')).toHaveCount(12)
    await snap('Storyboard')
    await ui('generate').click()
    await expect(ui('export')).toBeVisible({ timeout: 120000 })
    await ui('shot').nth(6).click()
    await page.waitForTimeout(1800)
    await snap('Review')
    await ui('export').click()
    await expect(ui('status')).toContainText(/Rendering|Failed|Completed/, { timeout: 100000 })
    await snap('Export')
    await expect
      .poll(() => ui('status').innerText(), { timeout: 1050000, intervals: [2000] })
      .toMatch(/Completed|Failed|Cancelled/)
    await snap('Complete')
    await expect(ui('status')).toContainText('Completed')
    file = (await page.locator('.oc-path').allInnerTexts())[0]
    const p = decode(await readFile(file, 'utf8')),
      a = active(p)
    expect(contentLength(a)).toBe(1800)
    expect(p.ai!.production!.exported?.revision).toBe(outputKey(p))
    expect(await readFile(path, 'utf8')).toBe(original)
    const dest = join(base, 'Offline')
    await cp(resolve(file, '../..'), dest, { recursive: true, force: false, errorOnExist: true })
    file = join(dest, 'Offline.barastudio')
    await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
    console.log(
      a.tracks.map((t) => [t.id, t.clips.length]),
      a.transitions?.length
    )
    expect(a.tracks.find((t) => t.id === 'V1')!.clips.filter((c) => c.camera)).toHaveLength(12)
    expect(a.tracks.find((t) => t.id === 'A1')!.clips).toHaveLength(1)
    expect(
      a.tracks.flatMap((t) => t.clips).some((c) => c.type === 'text' && c.text.motionGraphic?.visualization)
    ).toBe(true)
    expect(a.transitions?.length ?? 0).toBeGreaterThan(0)
    expect(a.captions?.tracks[0].cues).toHaveLength(12)
    expect(a.captions?.tracks[1].cues).toHaveLength(12)
    expect(a.tracks.find((t) => t.id === 'A3')?.clips).toHaveLength(1)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1250))
    await snap('Failure')
    throw e
  } finally {
    await quit(app)
  }
  const reopen = await launch(root)
  try {
    await picker(reopen.app, [file])
    await reopen.page.keyboard.press('Control+o')
    await expect(reopen.page.getByText(name, { exact: true }).first()).toBeVisible({ timeout: 60000 })
    await expect(reopen.page.locator('#program-monitor [data-testid=canvas] canvas')).toHaveAttribute(
      'data-presented-frame',
      /\d+/,
      { timeout: 30000 }
    )
    await reopen.page.screenshot({ path: join(screens, 'Reopened.png') })
    const seq = active(decode(await readFile(file, 'utf8')))
    const mid = seq.transitions![0]
    await compareOutput(
      reopen.page,
      join(base, 'Offline', '02_Video', name + '.mp4'),
      [
        0,
        90,
        mid.startFrame - 1,
        Math.floor((mid.startFrame + mid.endFrame) / 2),
        mid.endFrame,
        941,
        1070,
        1799
      ],
      join(base, 'preview-comparison.json')
    )
    await reopen.page.keyboard.press('Control+Alt+Shift+v')
    await expect(reopen.page.getByTestId('oc-script')).toHaveValue(/햇빛/)
    expect(reopen.errors).toEqual([])
  } finally {
    await quit(reopen.app)
  }
})
