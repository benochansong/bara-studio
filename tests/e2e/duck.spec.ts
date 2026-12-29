import { test, expect } from '@playwright/test'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises'
import { decode, encode, rebase } from '../../src/main/services/files'
import { active } from '../../src/shared/project'
import { revision } from '../../src/shared/duck/model'
import { boardFor } from '../../src/shared/mixer/board'
const output = resolve('verification/auto-mix')
for (const long of [false, true])
  test(
    long
      ? 'Longform remove undo redo save reopen'
      : 'Automatic mix, non-destructive preview, compare and apply',
    async ({}, info) => {
      test.setTimeout(240000)
      const id = long ? 'BARA_AUTO_MIX_LONGFORM' : 'BARA_AUTO_DUCKING_DEMO',
        src = resolve('test-output', id, id + '.barastudio')
      test.skip(!existsSync(src), 'Generate duckRender demo first')
      const project = decode(await readFile(src, 'utf8')),
        s = active(project),
        saved = s.autoMix!
      expect(saved.sourceRevision).toBe(revision(s))
      if (!long) {
        s.autoMix = undefined
      }
      const root = info.outputPath('Session'),
        path = join(root, 'Auto.barastudio')
      await mkdir(root, { recursive: true })
      await mkdir(output, { recursive: true })
      await cp(resolve('test-output',id,'Media'),join(root,'Media'),{recursive:true})
      for(const asset of project.mediaAssets)asset.absolutePath=join(root,'Media',asset.name)
      await writeFile(path, encode(rebase(project, path)))
      const { app, page: p, errors } = await launch(root, false, process.env.BARA_TEST_AUTO_DIR ?? '.')
      try {
        p.setDefaultTimeout(20000)
        await picker(app, [path])
        await app.evaluate(({ dialog }) => {
          dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
        })
        await p.setViewportSize({ width: 1560, height: 970 })
        await p.keyboard.press('Control+o')
        await expect(p.getByTestId('duration')).toContainText(long ? '00:20:00' : '00:03:00', {
          timeout: 45000
        })
        await p.locator('#timeline').focus()
        await p.keyboard.press('Control+Shift+a')
        await p.screenshot({path:join(output,'Open.png')})
        const dock = p.getByTestId('duck-panel'),
          button = (name: string) => dock.getByRole('button', { name, exact: true })
        await p.getByTestId('open-auto').click({ timeout: 20000 })
        if (long) {
          await expect(dock.getByTestId('duck-curve')).toBeVisible()
          await button('Remove automation').click()
          await expect(dock.getByTestId('duck-curve')).toHaveCount(0)
        } else {
          await dock.getByTestId('auto-analyze').click()
          await expect(dock.getByTestId('duck-curve')).toBeVisible({ timeout: 100000 })
          await expect(dock.getByTestId('auto-apply')).toBeEnabled()
          expect(active(decode(await readFile(path, 'utf8'))).autoMix).toBeUndefined()
          await p.screenshot({ path: join(output, 'Draft.png') })
          await dock.getByTestId('auto-preview').click()
          await expect(button('A · Original')).toBeEnabled({ timeout: 40000 })
          await button('A · Original').click()
          await expect(button('A · Original')).toHaveAttribute('aria-pressed', 'true')
          await button('B · Auto').click()
          await button('Stop').click()
          await button('Advanced').click()
          await dock.getByTestId('auto-apply').click()
          await expect(button('Bypass')).toBeVisible()
        }
        await p.locator('#timeline').focus()
        await p.keyboard.press('Control+z')
        if (!long) await expect(button('Bypass')).toHaveCount(0)
        else await expect(button('Bypass')).toBeVisible()
        await p.keyboard.press('Control+y')
        if (long) {
          await expect(button('Bypass')).toHaveCount(0)
          await p.keyboard.press('Control+z')
        }
        await expect(button('Bypass')).toBeVisible()
        await p.keyboard.press('Control+s')
        await expect(p.getByText('Saved', { exact: true })).toBeAttached({ timeout: 30000 })
        const reopened = active(decode(await readFile(path, 'utf8')))
        expect(boardFor(reopened).autoMix).toBeDefined()
        expect(reopened.autoMix?.voiceRegions.some((r) => r.status === 'speech')).toBeTruthy()
        await p.keyboard.press('Control+,')
        await p.getByLabel('Language').selectOption('ko')
        await p.keyboard.press('Escape')
        await p.setViewportSize({ width: 1280, height: 850 })
        await expect(button('우회')).toBeVisible()
        await p.screenshot({ path: join(output, long ? 'Longform.png' : 'Korean.png') })
        expect(errors).toEqual([])
      } catch(e){console.log('App diagnostics',errors,(await p.locator('body').innerText()).slice(0,500));await p.screenshot({path:join(output,'Failure.png')});throw e
      } finally {
        await quit(app)
      }
    }
  )
