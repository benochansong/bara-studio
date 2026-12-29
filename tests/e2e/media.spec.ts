import { evidencePath } from './evidence'
import { test, expect, type ElectronApplication } from '@playwright/test'
import { launch } from './helpers'
import { copyFile, mkdir, writeFile, readFile, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { decode } from '../../src/main/services/files'
const fixtureNames = [
  '전기안전관리자.png',
  '세로 영상.png',
  '기술직의 미래.mp4',
  '장면.webm',
  '배경 음악 01.mp3',
  '내레이션 1번.wav',
  '한국어 자막.srt'
]
export async function picker(app: ElectronApplication, paths: string[]) {
  await app.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = async () => ({ filePaths, canceled: false })
  }, paths)
}
async function quit(app: ElectronApplication) {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
}
test('media workflow and source monitors', async ({}, info) => {
  const root = info.outputPath('프로젝트 테스트')
  await mkdir(root, { recursive: true })
  const files = fixtureNames.map((name) => join(root, name))
  const name = 'BARA Documentary Test',
    path = join(root, name + '.barastudio')
  for (const [i, file] of [
    'bars.png',
    'chart.png',
    'bars.mp4',
    'bars.webm',
    'tone.mp3',
    'tone.wav'
  ].entries())
    await copyFile(join('tests', 'fixtures', file), files[i])
  await writeFile(
    files[6],
    '\uFEFF1\n00:00:01,000 --> 00:00:03,200\n안녕하세요 <b>text</b>\n\n2\n00:00:04,000 --> 00:00:06,000\nBARA STUDIO'
  )
  const first = await launch(root)
  try {
    const { page, button, app, errors } = first
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.keyboard.press('Control+n')
    await button('Browse').click()
    await page.getByLabel('Project Name').fill(name)
    await button('Create').click()
    await expect(page.getByText(name, { exact: true })).toBeVisible()
    await page.locator('nav').getByRole('button', { name: 'Media', exact: true }).click()
    await picker(app, [...files, files[0]])
    await page.keyboard.press('Control+i')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.screenshot({ path: evidencePath('test-results/import.png') })
    await page.getByRole('dialog').getByRole('button', { name: 'Import Media' }).click()
    await expect(page.getByTestId('progress')).toContainText('Completed', { timeout: 35000 })
    console.log('IMPORT', await page.getByTestId('progress').innerText(), errors)
    await page.screenshot({ path: evidencePath('test-results/import-result.png') })
    await expect(page.locator('[data-asset]')).toHaveCount(7)
    await expect(page.getByTestId('progress')).toContainText('Skipped 1')
    await button('Close').click()
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    const project = decode(await readFile(path, 'utf8'))
    console.log(
      'MEDIA',
      project.mediaAssets.map((a) => [
        a.name,
        a.preview,
        a.metadata.width,
        a.metadata.duration,
        a.metadata.sampleRate,
        a.metadata.cueCount
      ])
    )
    const [image, portrait, mp4, webm, mp3, wav, sub] = project.mediaAssets
    expect(image.metadata.width).toBe(320)
    expect(portrait.metadata.height).toBe(320)
    expect(webm.metadata.duration).toBeGreaterThan(1)
    expect(mp4.preview).not.toBe('unknown')
    expect(mp3.metadata.duration).toBeGreaterThan(1)
    expect(wav.metadata.sampleRate).toBe(48000)
    expect(sub.metadata.cueCount).toBe(2)
    await expect.poll(() => page.locator('[data-asset] img').count()).toBeGreaterThanOrEqual(3)
    await page.screenshot({ path: evidencePath('test-results/grid.png') })
    await button('List View').click()
    await page.screenshot({ path: evidencePath('test-results/list.png') })
    await button('Grid View').click()
    await button(fixtureNames[0]).dblclick()
    await expect(page.locator('#source-monitor img')).toBeVisible()
    await page.screenshot({ path: evidencePath('test-results/image.png') })
    await button(fixtureNames[2]).dblclick()
    if (mp4.preview === 'unsupported')
      await expect(page.locator('#source-monitor')).toContainText('Unsupported Codec')
    else await expect(page.locator('video')).toBeVisible()
    await button(fixtureNames[3]).dblclick()
    const video = page.locator('#source-monitor video')
    await expect(video).toBeVisible()
    await page.locator('#source-monitor').focus()
    await page.keyboard.press('Space')
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0.15)
    await page.keyboard.press('Space')
    await expect(page.locator('footer time')).toHaveText('00:00:00:00')
    for (const [width, height] of [
      [1366, 768],
      [1920, 1080],
      [1600, 900]
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(100)
      await page.screenshot({ path: evidencePath('test-results/video-') + width + '.png' })
    }
    await button(fixtureNames[5]).dblclick()
    await button('Play').click()
    await expect
      .poll(() => page.locator('audio').evaluate((el: HTMLAudioElement) => el.currentTime))
      .toBeGreaterThan(0.05)
    await button('Pause').click()
    await page.screenshot({ path: evidencePath('test-results/audio.png') })
    await button(fixtureNames[6]).dblclick()
    await expect(page.locator('#source-monitor')).toContainText('안녕하세요 <b>text</b>')
    await button('Program').click()
    await button('New Bin').click()
    await page.getByLabel('Folder Name').fill('인터뷰')
    await button('Create').click()
    await button(fixtureNames[0]).click({ button: 'right' })
    await button('Media Properties').click()
    await page.screenshot({ path: evidencePath('test-results/properties.png') })
    await button('Organization').click()
    await page.getByLabel('Display Name').fill('Scene 10')
    await page.getByLabel('Tags', { exact: true }).fill('기술직, 인터뷰')
    await page.getByLabel('Label Color').selectOption('purple')
    await page.getByRole('dialog').getByLabel('Bin', { exact: true }).selectOption({ label: '인터뷰' })
    await button('Apply').click()
    await page.getByLabel('Search media').fill('기술직')
    await expect(button('Scene 10')).toBeVisible()
    await page.getByLabel('Search media').fill('')
    await page.getByRole('button', { name: '인터뷰', exact: true }).click()
    await expect(button('Scene 10')).toBeVisible()
    await page.screenshot({ path: evidencePath('test-results/bins.png') })
    await page.keyboard.press('Control+s')
    await expect(page.getByText('Saved', { exact: true })).toBeAttached()
    expect(decode(await readFile(path, 'utf8')).mediaAssets[0].labelColor).toBe('purple')
    expect(errors).toEqual([])
  } finally {
    await quit(first.app)
  }
  const moved = join(root, 'relocated')
  await mkdir(moved)
  const nextFile = join(moved, fixtureNames[0])
  await rename(files[0], nextFile)
  const next = await launch(root)
  try {
    const { page, button, app } = next
    await page.locator('nav').getByRole('button', { name: 'Home' }).click()
    await button(name).click()
    await expect(page.getByRole('dialog')).toContainText('Scene 10')
    await page.screenshot({ path: evidencePath('test-results/offline.png') })
    await picker(app, [nextFile])
    await button('Locate File').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.locator('nav').getByRole('button', { name: 'Media', exact: true }).click()
    await page.getByRole('button', { name: '인터뷰', exact: true }).click()
    await button('Scene 10').click()
    await page.keyboard.press('Delete')
    await button('Remove from Project').click()
    await expect(button('Scene 10')).toHaveCount(0)
    expect((await stat(nextFile)).size).toBeGreaterThan(0)
  } finally {
    await quit(next.app)
  }
})
