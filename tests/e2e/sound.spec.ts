import { test, expect, type Page } from '@playwright/test'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, writeFile, mkdir, readdir, copyFile } from 'node:fs/promises'
import { active } from '../../src/shared/project'
import { isSound } from '../../src/shared/audio/model'
import { decode, encode, rebase } from '../../src/main/services/files'
import { launch } from './helpers'
import { picker, quit, setup } from './studio'
const demo = resolve('test-output/BARA_AUDIO_ENGINE_DEMO'),
  source = join(demo, 'BARA_AUDIO_ENGINE_DEMO.barastudio'),
  out = resolve('verification/audio')
const shoot = (p: Page, name: string) => p.screenshot({ path: join(out, name + '.png') })
async function play(p: Page, ms: number) {
  await p.getByTitle('Reset peak hold', { exact: true }).click()
  await p.locator('#timeline').focus()
  const start = performance.now()
  await p.keyboard.press('Space')
  await expect(p.locator('.aud-meter output').first()).not.toHaveText('−∞', { timeout: 25000 })
  const latency = performance.now() - start
  await p.waitForTimeout(ms)
  const status = await p.locator('.aud-level small').innerText()
  await p.keyboard.press('Space')
  return { latency, status }
}
test('Ten tracks, 500 clips, seek and cancel active PCM export', async ({}, info) => {
  test.setTimeout(180000)
  test.skip(!existsSync(source))
  const project = decode(await readFile(source, 'utf8')),
    seq = active(project),
    t = seq.tracks.find((t) => t.id === 'A2')!,
    c = t.clips.filter(isSound)[0]
  seq.captions = undefined
  seq.tracks = [
    ...seq.tracks.filter((v) => v.kind === 'video'),
    ...Array.from({ length: 10 }, (_, i) => {
      const id = 'A' + (i + 1)
      return {
        ...t,
        id,
        name: 'Bank ' + (i + 1),
        volume: 0,
        clips: Array.from({ length: 50 }, (_, j) => ({
          ...c,
          id: crypto.randomUUID(),
          trackId: id,
          startFrame: j * 36,
          durationFrames: 36,
          sourceInFrame: 0,
          sourceOutFrame: 36,
          sourceSeconds: { start: 0, end: 1.2 },
          audio: { gainDb: -24, muted: false, pan: 0, edit: { version: 1 as const, hz: 48000 as const } }
        }))
      }
    })
  ]
  const root = info.outputPath('bank'),
    file = join(root, 'Bank.barastudio')
  await mkdir(root, { recursive: true })
  await mkdir(out, { recursive: true })
  await mkdir(join(root, 'Media'), { recursive: true })
  for (const a of project.mediaAssets) {
    const path = join(root, 'Media', a.originalName)
    await copyFile(a.absolutePath, path)
    a.absolutePath = path
  }
  await writeFile(file, encode(rebase(project, file)))
  const { app, page: p, button, errors } = await launch(root)
  try {
    p.setDefaultTimeout(15000)
    await p.setViewportSize({ width: 1920, height: 1080 })
    await picker(app, [file])
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    await p.keyboard.press('Control+o')
    await expect(p.getByTestId('duration')).toContainText('00:01:00', { timeout: 30000 })
    await p.keyboard.press('Control+Shift+a')
    await button('Zoom to Fit').click()
    await p.locator('.aud-sources').getByRole('button', { name: 'A10', exact: true }).click()
    await expect(p.locator('.aud-plot canvas')).toHaveAttribute('data-ready', 'true', { timeout: 30000 })
    const metrics = () =>
      app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .map((x) => ({ type: x.type, cpu: x.cpu.percentCPUUsage, workingSet: x.memory.workingSetSize }))
      )
    const initial = await metrics()
    const first = await play(p, 5000)
    const panel = p.locator('#program-monitor')
    const started = performance.now()
    await panel.getByRole('button', { name: 'Current Timecode' }).click()
    await panel.getByRole('textbox').fill('00:00:39:00')
    await p.keyboard.press('Enter')
    await expect(p.locator('[data-testid=canvas] canvas')).toHaveAttribute('data-presented-frame', '1170', {
      timeout: 30000
    })
    const seek = performance.now() - started
    const second = await play(p, 3000),
      warm = await metrics()
    await p.locator('[data-audio-tab=batch]').click()
    await p.getByLabel('Scope', { exact: true }).selectOption('all')
    await p.getByLabel('Operation', { exact: true }).selectOption('gain')
    const value = p.getByLabel('dB', { exact: true })
    await value.fill('-30')
    await value.press('Enter')
    const batch = performance.now()
    await button('Preview changes').click()
    await expect(p.locator('[data-audio-review]')).toContainText('500 / 500 / 0')
    await shoot(p, 'bank')
    await p.locator('[data-apply-audio]').click()
    await p.locator('[data-audio-tab=clip]').click()
    await expect(p.locator('#audioGain')).toHaveValue('-30')
    const apply = performance.now() - batch
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+z')
    await expect(p.locator('#audioGain')).toHaveValue('-24')
    await p.keyboard.press('Control+Shift+z')
    await expect(p.locator('#audioGain')).toHaveValue('-30')
    await p.keyboard.press('Control+m')
    await button('Audio only').click()
    await picker(app, [root])
    await p.locator('.exportPage').getByRole('button', { name: 'Browse…' }).click()
    await p.getByLabel('File name', { exact: true }).fill('CancelSound')
    const go = p.getByTestId('render-now')
    await expect(go).toBeEnabled({ timeout: 20000 })
    await go.click()
    const job = p.locator('[data-job][aria-pressed=true]')
    await expect(job).toHaveAttribute('data-status', 'running')
    await button('Cancel Job').click()
    await expect(job).toHaveAttribute('data-status', 'cancelled')
    await shoot(p, 'cancel')
    expect(existsSync(join(root, 'CancelSound.wav'))).toBe(false)
    await writeFile(
      join(out, 'bank.json'),
      JSON.stringify({ first, second, seek, apply, initial, warm, errors })
    )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
test('Reimport four stems at zero, import multiple rates and repeat playback', async ({}, info) => {
  test.setTimeout(180000)
  const dir = resolve('test-output/audio-fixtures'),
    names = ['Narration', 'Background_Music', 'Sound_Effects', 'Ambient_Sound'].map((x) => x + '.wav')
  test.skip(!existsSync(dir) || !existsSync(join(demo, 'Exports/Narration.wav')))
  const files = [
    ...names.map((n) => join(demo, 'Exports', n)),
    ...(await readdir(dir)).filter((n) => n.endsWith('.wav') && n !== 'Hour.wav').map((n) => join(dir, n))
  ]
  const start = performance.now()
  const root = info.outputPath('reimport'),
    { app, page: p, path, button, errors } = await setup(root, 'Aligned stems', files)
  try {
    const elapsed = performance.now() - start
    const data = decode(await readFile(path, 'utf8'))
    expect(data.mediaAssets).toHaveLength(files.length)
    await p.keyboard.press('Control+Shift+a')
    for (const [i, name] of names.entries()) {
      await p.locator('.aud-item').getByText(name, { exact: true }).click()
      await p.getByLabel('Target audio track').selectOption('A' + (i + 1))
      await button('Place').click()
    }
    await p.locator('#timeline').focus()
    await p.keyboard.press('Control+s')
    await expect(p.getByText('Saved', { exact: true })).toBeAttached()
    const edit = decode(await readFile(path, 'utf8'))
    expect(
      active(edit)
        .tracks.filter((t) => t.kind === 'audio')
        .map((t) => t.clips.map((c) => c.startFrame))
    ).toEqual([[0], [0], [0], [0]])
    await button('Zoom to Fit').click()
    await p.locator('.aud-sources').getByRole('button', { name: 'A2', exact: true }).click()
    await expect(p.locator('.aud-plot canvas')).toHaveAttribute('data-ready', 'true', { timeout: 30000 })
    const runs = []
    for (let i = 0; i < 3; i++) {
      await p.locator('#timeline').focus()
      await p.keyboard.press('Home')
      runs.push(await play(p, 2200))
    }
    await shoot(p, 'reimport')
    await writeFile(
      join(out, 'reimport.json'),
      JSON.stringify({ files: files.length, elapsed, runs, errors })
    )
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
