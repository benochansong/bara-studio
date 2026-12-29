import { expect, test } from '@playwright/test'
import { readFile, stat, writeFile, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { launch } from './helpers'
import { picker, quit } from './studio'
import { example } from './bilingual'
const tool = (name: string) => resolve('resources/ffmpeg/win32-x64/' + name + '.exe')
test('55 • same bilingual 900 frames and PCM in English, Korean and after reopening', async ({}, info) => {
  test.setTimeout(2400000)
  const root = await mkdtemp(resolve('test-output/Phase55-'))
  console.log(root)
  const file = await example(root)
  const results = []
  const profile = info.outputPath('profile')
  for (const names of [['English', 'Korean'], ['Restored']]) {
    const { page, app, errors } = await launch(profile)
    try {
      await picker(app, [file])
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
      })
      await page.keyboard.press('Control+o')
      await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 90000 })
      for (const name of names) {
        if (name === 'Korean') await page.getByTestId('locale-toggle').click()
        await expect(page.locator('html')).toHaveAttribute('lang', name === 'English' ? 'en-US' : 'ko-KR')
        const render = page.getByTestId('render-now')
        if (!(await render.isVisible())) await page.keyboard.press('Control+m')
        await page.getByLabel(name === 'English' ? 'File name' : '파일 이름', { exact: true }).fill(name)
        await expect(render).toBeEnabled({ timeout: 30000 })
        await render.click()
        const row = page.locator('[data-job][aria-pressed=true]')
        await expect(row).toHaveAttribute('data-status', /completed|failed/, { timeout: 900000 })
        if ((await row.getAttribute('data-status')) !== 'completed')
          throw Error(await page.getByRole('dialog').innerText())
        await page.keyboard.press('Escape')
        const out = join(root, 'Exports', name + '.mp4')
        console.log('Exported', out)
        const { streams } = JSON.parse(
          execFileSync(
            tool('ffprobe'),
            ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', out],
            { windowsHide: true }
          ).toString()
        )
        const [v, a] = streams
        const hash = (video: boolean) =>
          execFileSync(
            tool('ffmpeg'),
            [
              '-v',
              'error',
              '-i',
              out,
              '-map',
              video ? '0:v:0' : '0:a:0',
              ...(video ? [] : ['-c:a', 'pcm_s16le']),
              '-f',
              'hash',
              '-hash',
              'sha256',
              '-'
            ],
            { windowsHide: true }
          )
            .toString()
            .trim()
        const content = {
          frames: v.nb_read_frames,
          width: v.width,
          height: v.height,
          fps: v.avg_frame_rate,
          duration: v.duration,
          audio: a.duration,
          videoHash: hash(true),
          audioHash: hash(false)
        }
        results.push({
          name,
          content,
          container: createHash('sha256')
            .update(await readFile(out))
            .digest('hex')
        })
        console.log(content)
        await writeFile(join(root, 'comparison.json'), JSON.stringify(results, null, 2))
        expect(content).toMatchObject({
          width: 1920,
          height: 1080,
          frames: '900',
          fps: '30/1',
          duration: '30.000000'
        })
        expect(Math.abs(Number(content.audio) - 30)).toBeLessThan(1 / 30)
        expect(content).toEqual(results[0].content)
      }
      expect(errors).toEqual([])
      if (names.length === 2) {
        const previous = (await stat(file)).mtimeMs
        await page.keyboard.press('Control+s')
        await expect
          .poll(async () => (await stat(file)).mtimeMs, { timeout: 20000 })
          .toBeGreaterThan(previous)
        await Promise.all([
          page.waitForEvent('close'),
          app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {})
        ])
      }
    } catch (e) {
      await page.screenshot({ path: join(root, 'error.png') }).catch(() => {})
      console.log(errors)
      throw e
    } finally {
      await quit(app)
    }
  }
})
