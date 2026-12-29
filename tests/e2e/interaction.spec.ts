import { test, expect } from '@playwright/test'
import { join, resolve } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { active, contentLength } from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { applyCommand, makeSequence } from '../../src/renderer/src/timeline/commands'
import { setup, quit, picker } from './studio'

test('measure pointer to ghost and drop on real two-hour timelines', async ({}, info) => {
  test.setTimeout(115000)
  const root = info.outputPath('interaction')
  const { page, app, path, errors } = await setup(root, 'Interaction', [resolve('tests/fixtures/alpha.png')])
  try {
    const p = decode(await readFile(path, 'utf8'))
    const template = applyCommand(p, {
      type: 'place',
      input: {
        payload: { kind: 'bara-media', projectId: p.id, assetIds: [p.mediaAssets[0].id] },
        video: 'V1',
        audio: 'A1',
        mode: 'bothAV',
        seconds: 5,
        start: 0
      }
    }).added[0]
    const all = []
    for (const n of [100, 500, 1000, 5000]) {
      const seq = makeSequence('Scale ' + n, p.settings, 20, 4)
      const first = seq.tracks[0]
      first.clips.push({
        ...template,
        id: 'drag-target',
        trackId: first.id,
        durationFrames: 10800,
        sourceOutFrame: 10800,
        sourceSeconds: undefined
      })
      for (let i = 0; i < n - 1; i++) {
        const t = seq.tracks[i % 20]
        t.clips.push({
          ...template,
          id: 'item-' + i,
          trackId: t.id,
          startFrame: 40000 + Math.floor((i * 175850) / (n - 2))
        })
      }
      p.sequences = [seq]
      p.activeSequenceId = seq.id
      p.name = 'Bench ' + n
      expect(contentLength(active(p))).toBe(216000)
      const file = join(root, 'bench-' + n + '.barastudio')
      await writeFile(file, encode(p))
      await picker(app, [file])
      await page.keyboard.press('Control+o')
      await expect(page.getByTestId('duration')).toContainText('02:00:00:00', { timeout: 20000 })
      await expect(page.getByRole('button', { name: seq.name, exact: true })).toBeVisible({ timeout: 20000 })
      const clip = page.locator('[data-clip=drag-target]')
      await expect(clip).toHaveAttribute('data-frame', '0')
      await page.waitForTimeout(450)
      const b = (await clip.boundingBox())!,
        x = b.x + 32,
        y = b.y + 42
      const data = await page.evaluateHandle(() => {
        let moved = 0,
          up = 0,
          last = 0,
          commit = 0
        const updates: number[] = [],
          intervals: number[] = []
        const events = new AbortController()
        const listener = new MutationObserver(() => {
          const now = performance.now(),
            el = document.querySelector('[data-testid=ghost]')
          if (el && moved) {
            if (last) intervals.push(now - last)
            last = now
            updates.push(now - moved)
            moved = 0
          }
          if (up && document.querySelector('[data-clip=drag-target]')?.getAttribute('data-frame') !== '0') {
            commit = now - up
            up = 0
          }
        })
        listener.observe(document.getElementById('timeline')!, {
          subtree: true,
          attributes: true,
          childList: true
        })
        const options = { capture: true, signal: events.signal }
        window.addEventListener(
          'pointermove',
          (e) => {
            if (e.buttons === 1) moved = performance.now()
          },
          options
        )
        window.addEventListener(
          'pointerup',
          () => {
            up = performance.now()
          },
          options
        )
        return () => {
          listener.disconnect()
          events.abort()
          const summary = (times: number[]) => ({
            mean: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2),
            max: +Math.max(...times).toFixed(2)
          })
          return {
            samples: updates.length,
            response: summary(updates),
            frame: summary(intervals),
            commit: +commit.toFixed(2)
          }
        }
      })
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 150, y, { steps: 36 })
      await expect(page.getByTestId('ghost')).toBeVisible()
      await page.mouse.up()
      await expect(clip).not.toHaveAttribute('data-frame', '0')
      const measured = await data.evaluate((f) => f())
      expect(measured.samples).toBeGreaterThan(1)
      expect(measured.commit).toBeGreaterThan(0)
      const renderer = await app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .filter((m) => m.type === 'Tab')
          .map((m) => Math.round(m.memory.workingSetSize / 1024))
      )
      const result = { n, ...measured, renderer }
      console.info('INTERACTION', JSON.stringify(result))
      all.push(result)
      await page.keyboard.press('Control+s')
      await expect(page.getByText('Saved', { exact: true })).toBeAttached({ timeout: 20000 })
    }
    await mkdir('verification/drag', { recursive: true })
    await writeFile('verification/drag/interaction.json', JSON.stringify(all, null, 2))
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
