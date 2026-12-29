import { test, expect, _electron } from '@playwright/test'
import { join, dirname } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { quit } from './studio'
import { closeCleanly } from './close60'
test('reinstall • open an existing demo with the file association arguments', async () => {
  test.skip(process.env.BARA60_ISOLATED !== '1', 'Only in an isolated installation')
  test.setTimeout(150000)
  const load = async (name: string) => JSON.parse(await readFile('release/reports/' + name + '.json', 'utf8'))
  const { installed, setup, steps } = await load('LIFECYCLE')
  expect(steps.at(-1).mode).toBe('reinstall')
  const { file, mark, projectSha256, asar } = await load('Installed60-Demo')
  const hash = async (file: string) =>
    createHash('sha256')
      .update(await readFile(file))
      .digest('hex')
  expect(await hash(join(dirname(installed), 'resources/app.asar'))).toBe(asar)
  expect(await hash(file)).toBe(projectSha256)
  const profile = join(dirname(file), 'Profile')
  const app = await _electron.launch({
    executablePath: installed,
    args: ['--user-data-dir=' + profile, '--', file],
    timeout: 60000
  })
  const child = app.process()
  try {
    const page = await app.firstWindow()
    await page.locator('#studio').waitFor()
    await expect(page.locator('#timeline [data-clip]').first()).toBeAttached({ timeout: 60000 })
    await expect(page.getByTestId('welcome58')).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Project performance', exact: true }).first().click()
    await page.getByTestId('large-search').fill(mark)
    await expect(page.getByTestId('large-result').first()).toContainText(mark)
    await page.screenshot({ path: join(dirname(file), 'Reinstalled.png') })
    await closeCleanly(app, profile)
  } finally {
    if (child.exitCode === null) await quit(app)
  }
  expect(await hash(file)).toBe(projectSha256)
  await writeFile(
    'release/reports/REINSTALLED60.json',
    JSON.stringify(
      { setup, asar, mark, projectSha256, cleanShutdown: true, opened: new Date().toISOString() },
      null,
      2
    )
  )
})
