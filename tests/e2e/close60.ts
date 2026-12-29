import { expect, type ElectronApplication } from '@playwright/test'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Destroying a window skips Main's close handler and leaves a recovery session.
export async function closeCleanly(app: ElectronApplication, profile: string) {
  const child = app.process()
  const mainPid = await app.evaluate(() => process.pid)
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    .catch((error) => {
      if (!/closed|destroyed/i.test(String(error))) throw error
    })
  await expect.poll(() => child.exitCode, { timeout: 30000 }).toBe(0)
  const dir = join(profile, 'Recovery', 'sessions')
  const sessions = (await readdir(dir)).filter((file) => file.endsWith('.json'))
  const records = await Promise.all(
    sessions.map(async (file) => JSON.parse(await readFile(join(dir, file), 'utf8')))
  )
  expect(records.find((r) => r.processId === mainPid)).toMatchObject({ cleanShutdown: true })
}
