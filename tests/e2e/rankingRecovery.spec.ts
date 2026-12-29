import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { active } from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { plan } from '../../src/shared/ranking/planning'
import { newProject } from '../../src/shared/project'
import { blank, makeItem } from '../../src/shared/ranking/model'
test('Ranking · interrupted checkpoint, restart and resume without speech', async ({}, info) => {
  test.setTimeout(350000)
  const root = info.outputPath('resume')
  await mkdir(root, { recursive: true })
  const path = join(root, 'Interrupted.barastudio')
  const p = newProject('Interrupted'),
    r = blank(p)
  r.title = 'Test'
  r.count = 5
  r.items = Array.from({ length: 5 }, (_, i) => makeItem('Item ' + i, { [r.criteria[0].id]: i }))
  r.voice = 'None'
  r.duration = 60
  const q = plan(p, r)
  q.status = 'Planning'
  q.checkpoint[q.chapters[0].id] = 'Ready'
  active(p).ranking = q
  await writeFile(path, encode(p))
  for (const restart of [false, true]) {
    const { app, page, errors } = await launch(root)
    try {
      await picker(app, [path])
      await page.keyboard.press('Control+o')
      await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible({ timeout: 40000 })
      await page.keyboard.press('Control+Alt+Shift+r')
      const start = page.getByTestId('rk-start')
      await expect(start).toHaveText('Resume')
      if (!restart) {
        await page.getByTestId('rk-close').click()
        continue
      }
      await start.click()
      await expect(page.getByTestId('rk-apply')).toBeEnabled({ timeout: 30000 })
      await page.getByTestId('rk-apply').click()
      await expect(page.getByTestId('rk-message')).toContainText('Applied')
      await page.getByTestId('rk-close').click()
      await page.keyboard.press('Control+s')
      await expect
        .poll(
          async () =>
            active(decode(await readFile(path, 'utf8'))).ranking?.snapshot.length === 5 &&
            active(decode(await readFile(path, 'utf8'))).ranking?.status === 'Applied',
          { timeout: 40000 }
        )
        .toBe(true)
      expect(errors).toEqual([])
    } finally {
      await quit(app)
    }
  }
})
