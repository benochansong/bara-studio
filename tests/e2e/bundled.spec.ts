import { test, expect } from '@playwright/test'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { newProject } from '../../src/shared/project'
import { encode, keyOf, rebase, reference } from '../../src/main/services/files'
import { launch } from './helpers'
import { picker, quit } from './studio'

test('portable project asks before opening bundled media and excludes external files', async ({}, info) => {
  const profile = info.outputPath('profile')
  const folder = info.outputPath('portable')
  const project = newProject('Portable')
  const file = join(folder, 'Portable.barastudio')
  const local = join(folder, 'Media', 'inside.png')
  const other = join(folder, 'Media-other', 'outside.png')
  const changed = join(folder, 'Media', 'changed.png')
  await mkdir(join(folder, 'Media'), { recursive: true })
  await mkdir(join(folder, 'Media-other'), { recursive: true })
  for (const target of [local, other, changed]) {
    await copyFile(resolve('tests/fixtures/alpha.png'), target)
    const asset = await reference(target)
    if (target === changed) asset.bytes++
    project.mediaAssets.push(asset)
  }
  const saved = encode(rebase(project, file))
  await writeFile(file, saved)
  const { page, app, button, errors } = await launch(profile)
  try {
    await picker(app, [file])
    const missing = page.getByRole('dialog', { name: 'Missing Media' })
    for (const allow of [false, true]) {
      await app.evaluate(({ dialog }, grant) => {
        dialog.showMessageBox = async (_win, options?: Electron.MessageBoxOptions) => {
          if (
            options?.buttons?.[1] !== 'Allow and Remember' ||
            options.defaultId !== 0 ||
            options.cancelId !== 0
          )
            throw new Error('Expected a project media access prompt')
          return { response: grant ? 1 : 0, checkboxChecked: false }
        }
      }, allow)
      await page.keyboard.press('Control+o')
      await expect(missing).toContainText('outside.png')
      await expect(missing).toContainText('changed.png')
      if (allow) {
        await expect(missing).not.toContainText('inside.png')
        const approved = JSON.parse(await readFile(join(profile, 'media-access.json'), 'utf8'))
        expect(approved).toEqual([keyOf(local)])
      } else {
        await expect(missing).toContainText('inside.png')
      }
      await button('Ignore All').click()
      await expect(missing).toHaveCount(0)
    }
    expect(await readFile(file, 'utf8')).toEqual(saved)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
