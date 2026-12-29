import { zipSync, strToU8 } from 'fflate'
import { test, expect } from '@playwright/test'
import { resolve, join } from 'node:path'
import { mkdir, readdir, readFile, cp, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { setup, picker, quit } from './studio'
import { launch } from './helpers'
import { active, contentLength } from '../../src/shared/project'
import { decode, encode, rebase } from '../../src/main/services/files'
import { outputKey } from '../../src/shared/production/pipeline'
const base = resolve('test-output/OneClick47'),
  screens = resolve(process.env.BARA_QA_REPORT ? 'reports/screenshots' : 'verification/creator47')
const images = async () => {
  const root = resolve('test-output/Graphics43/Graphics_Growth/Media')
  return (await readdir(root)).filter((x) => x.endsWith('.png')).map((x) => join(root, x))
}
const read = async (file: string) => decode(await readFile(file, 'utf8'))
test('Generate Video · offline MP4 and editable sequence', async ({}, info) => {
  test.setTimeout(1300000)
  await mkdir(screens, { recursive: true })
  const root = info.outputPath('한글 제작 공간'),
    name = 'OneClick_Offline_Test'
  const { app, page, errors, path } = await setup(root, 'Creator Studio', await images())
  page.on('dialog', (d) => d.accept())
  const ui = (id: string) => page.getByTestId('oc-' + id)
  const original = await readFile(path, 'utf8')
  let file = ''
  try {
    await page.setViewportSize({ width: 1512, height: 960 })
    await page.keyboard.press('Control+Alt+Shift+v')
    await ui('topic').fill('작은 습관을 설계하는 방법')
    await ui('inputType').selectOption('Script')
    await ui('duration').fill('60')
    await ui('visualStyle').selectOption('0')
    await ui('script').fill(
      [
        '평범한 하루에 작은 습관을 더해 보세요.',
        '먼저 자주 반복하는 일 하나를 떠올립니다.',
        '예를 들어 아침에 차를 마시는 순간입니다.',
        '물을 끓이는 동안 가볍게 기지개를 켜 보세요.',
        '아침 햇살이 비치는 창가에서 잠시 숨을 고릅니다.',
        '저녁에는 책 한 권을 베개 옆에 펼쳐 둡니다.',
        '눈에 들어온 문장 하나를 천천히 읽습니다.',
        '오늘의 작은 선택이 내일의 시작을 돕습니다.'
      ].join('\n')
    )
    for (const el of await ui('asset').all()) await el.check()
    await ui('rights').check()
    await page.getByRole('button', { name: 'Advanced settings' }).click()
    await page.getByRole('button', { name: '2 Topic' }).click()
    await ui('title').fill(name)
    await page.getByRole('button', { name: 'Simple', exact: true }).click()
    await page.screenshot({ path: join(screens, 'Creator.png') })
    await ui('plan').click()
    await expect(ui('shot')).toHaveCount(8)
    await ui('shot').nth(1).click()
    await ui('line').fill('먼저 매일 되풀이하는 일을 골라 봅니다.')
    await ui('change').click()
    await ui('generate').evaluate((e: HTMLButtonElement) => {
      e.click()
      e.click()
    })
    await expect(ui('export')).toBeVisible({ timeout: 120000 })
    await expect(ui('player')).toBeVisible()
    await expect(ui('status')).toContainText('Review')
    await ui('shot').nth(2).click()
    await expect
      .poll(() => ui('player').evaluate((e: HTMLCanvasElement) => e.width), { timeout: 45000 })
      .toBeGreaterThan(100)
    await page.waitForTimeout(1200)
    await page.screenshot({ path: join(screens, 'Review.png') })
    await ui('export').click()
    await expect(ui('status')).toContainText(/Rendering|Failed|Completed/, { timeout: 100000 })
    await expect
      .poll(() => ui('status').innerText(), { timeout: 900000, intervals: [1000, 2500] })
      .toMatch(/Completed|Failed|Cancelled/)
    await page.screenshot({ path: join(screens, 'Complete.png') })
    await expect(ui('status')).toContainText('Completed')
    const outputs = await page.locator('.oc-path').allInnerTexts()
    expect(outputs).toHaveLength(2)
    file = outputs[0]
    const p = await read(file),
      a = active(p)
    expect(contentLength(a)).toBe(1800)
    expect(a.tracks.find((t) => t.id === 'V1')!.clips.filter((c) => c.camera).length).toBeGreaterThan(0)
    expect(a.captions?.tracks[0].cues[1].text).toContain('되풀이')
    expect(p.ai!.production!.exported?.revision).toBe(outputKey(p))
    expect(p.ai!.production!.state).toBe('Completed')
    expect(await readFile(path, 'utf8')).toBe(original)
    await ui('Queue').click()
    await expect(ui('job')).toHaveCount(1)
    await ui('close').click()
    expect(errors).toEqual([])
    if (process.env.BARA_SAVE_CREATOR === '1') {
      const dest = join(base, name)
      if (!existsSync(dest))
        await cp(resolve(file, '../..'), dest, { recursive: true, force: false, errorOnExist: true })
      const sample = join(base, 'OneClick_Sample.barastudio')
      if (!existsSync(sample)) await writeFile(sample, encode(rebase(p, sample)), { flag: 'wx' })
    }
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1300))
    await page.screenshot({ path: join(screens, 'Failure.png') })
    throw e
  } finally {
    await quit(app)
  }
  const reopen = await launch(root)
  try {
    await picker(reopen.app, [file])
    await reopen.page.keyboard.press('Control+o')
    await expect(reopen.page.getByText(name, { exact: true }).first()).toBeVisible({ timeout: 60000 })
    await reopen.page.keyboard.press('Control+Alt+Shift+v')
    await expect(reopen.page.getByTestId('oc-script')).toHaveValue(/되풀이/)
    await reopen.page.getByTestId('oc-Review').click()
    await expect(reopen.page.getByTestId('oc-shot')).toHaveCount(8)
    await reopen.page.screenshot({ path: join(screens, 'Reopened.png') })
    expect(reopen.errors).toEqual([])
  } finally {
    await quit(reopen.app)
  }
})

test('Batch · pause, process restart, invalid job and recovery', async ({}, info) => {
  test.setTimeout(1200000)
  const profile = info.outputPath('Batch')
  const init = await setup(profile, 'Jobs', await images())
  const page = init.page
  page.on('dialog', (d) => d.accept())
  const ui = (id: string) => page.getByTestId('oc-' + id)
  try {
    await page.keyboard.press('Control+Alt+Shift+v')
    await ui('duration').fill('15')
    await ui('format').selectOption('1280×720')
    await ui('inputType').selectOption('Script')
    await ui('productionMode').selectOption('Batch')
    await ui('mediaStrategy').selectOption('Graphics')
    for (const [i, t] of ['기술직 탐색', '자격증과 진로', '전기 설비', '데이터센터', '미래 산업'].entries()) {
      await ui('Create').click()
      await ui('topic').fill(t)
      await ui('script').fill(
        i === 1
          ? ''
          : t + '에 관한 질문입니다.\n나에게 필요한 자료는 무엇일까요?\n어디에서 확인할 수 있을까요?'
      )
      await ui('add').click()
      await expect(ui('job')).toHaveCount(i + 1)
    }
    await ui('all').click()
    await expect(ui('status')).toContainText('Rendering', { timeout: 120000 })
    await expect(ui('status')).toContainText('Video export', { timeout: 80000 })
    await page.screenshot({ path: join(screens, 'Batch.png') })
  } finally {
    await quit(init.app)
  }
  const a = await launch(profile)
  try {
    const win = a.page,
      k = (id: string) => win.getByTestId('oc-' + id)
    await picker(a.app, [init.path])
    await win.keyboard.press('Control+o')
    await expect(win.getByText('Jobs', { exact: true }).first()).toBeVisible({ timeout: 90000 })
    await win.keyboard.press('Control+Alt+Shift+v')
    await k('Queue').click()
    await expect(k('job')).toHaveCount(5)
    await expect(k('job').first()).toContainText('Paused')
    await k('job').first().getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(k('status')).toContainText(/Completed|Failed/, { timeout: 240000 })
    await expect(k('status')).toContainText('Completed')
    await k('Queue').click()
    await k('all').click()
    await expect(k('job').last()).toContainText(/Completed|Failed/, { timeout: 600000 })
    await expect(k('job').nth(1)).toContainText('Failed')
    for (const i of [0, 2, 3, 4]) await expect(k('job').nth(i)).toContainText('Completed')
    const jobs = await win.evaluate(async () => (await window.studio!.creator({ op: 'load' })).library!.jobs)
    expect(new Set(jobs.map((j) => j.request.projectId)).size).toBe(5)
    const done = jobs.filter((j) => j.state === 'Completed')
    expect(new Set(done.map((j) => resolve(j.outputs[0], '../..'))).size).toBe(4)
    for (const j of done) expect((await read(j.outputs[0])).id).toBe(j.request.projectId)
    await win.screenshot({ path: join(screens, 'BatchRecovered.png') })
    if (process.env.BARA_SAVE_CREATOR === '1') {
      const dir = join(base, 'Batch')
      await mkdir(dir, { recursive: true })
      for (const j of done) {
        const folder = join(dir, j.request.topic)
        if (!existsSync(folder))
          await cp(resolve(j.outputs[0], '../..'), folder, {
            recursive: true,
            force: false,
            errorOnExist: true
          })
      }
      const log = join(dir, 'Queue.json')
      if (!existsSync(log)) await writeFile(log, JSON.stringify(jobs, null, 2), { flag: 'wx' })
    }
    expect(a.errors).toEqual([])
  } catch (e) {
    console.log(a.errors, (await a.page.locator('body').innerText()).slice(-1200))
    await a.page.screenshot({ path: join(screens, 'BatchFailure.png') })
    throw e
  } finally {
    await quit(a.app)
  }
})

test('CSV input · 30 fictional companies over 26 years · full automatic', async ({}, info) => {
  test.setTimeout(1300000)
  const profile = info.outputPath('CSV'),
    seed = active(await read(resolve('test-output/Ranking45/Ranking_Race/Ranking_Race.barastudio'))).ranking!
  const body = [
    'Year,Company,가상 매출',
    ...Array.from({ length: 26 }, (_, i) =>
      seed.items.map((row) => [2000 + i, row.title, row.series[2000 + i]].join(','))
    ).flat()
  ].join('\n')
  const { app, page, errors } = await setup(profile, 'Charts', await images())
  page.on('dialog', (d) => d.accept())
  try {
    const csv = join(profile, '가상 기업.csv')
    await writeFile(csv, body, { flag: 'wx' })
    const ui = (id: string) => page.getByTestId('oc-' + id)
    await page.keyboard.press('Control+Alt+Shift+v')
    await ui('topic').fill('가상 기업 30개 비교 · 2000–2025')
    await picker(app, [csv])
    await ui('add-data').click()
    await expect(ui('inputType')).toHaveValue('Data')
    await page.getByLabel('Fictional data').check()
    await ui('duration').fill('300')
    await ui('subtitles').selectOption('Off')
    await ui('productionMode').selectOption('Full')
    await page.getByRole('button', { name: 'Advanced settings' }).click()
    await page.getByRole('button', { name: '2 Topic' }).click()
    await ui('title').fill('OneClick_DataVideo')
    await ui('generate').click()
    await expect(ui('status')).toContainText(/Rendering|Failed|Completed/, { timeout: 120000 })
    await expect(ui('status')).toContainText(/Completed|Failed/, { timeout: 1100000 })
    await expect(ui('status')).toContainText('Completed')
    await page.screenshot({ path: join(screens, 'Data.png') })
    const outputs = await page.locator('.oc-path').allInnerTexts()
    const q = await read(outputs[0])
    expect(contentLength(active(q))).toBe(9000)
    const chart = active(q).tracks.flatMap((t) =>
      t.clips.flatMap((c) =>
        c.type === 'text' && c.text.motionGraphic?.visualization ? [c.text.motionGraphic.visualization] : []
      )
    )[0]
    expect(chart.data.rows).toHaveLength(780)
    expect(chart.panels[0].kind).toBe('Race')
    expect(errors).toEqual([])
    if (process.env.BARA_SAVE_CREATOR === '1') {
      const dest = join(base, 'CSV')
      if (!existsSync(dest))
        await cp(resolve(outputs[0], '../..'), dest, { recursive: true, force: false, errorOnExist: true })
    }
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1200))
    await page.screenshot({ path: join(screens, 'DataFailure.png') })
    throw e
  } finally {
    await quit(app)
  }
})

test('Cancel, resume and add a sequence with undo and redo', async ({}, info) => {
  test.setTimeout(400000)
  const { app, page, errors, path } = await setup(info.outputPath('Editor'), 'Editor Test', await images())
  page.on('dialog', (d) => d.accept())
  const ui = (id: string) => page.getByTestId('oc-' + id)
  try {
    await page.keyboard.press('Control+Alt+Shift+v')
    await ui('topic').fill('저녁의 산책')
    await ui('inputType').selectOption('Script')
    await ui('duration').fill('45')
    await ui('mediaStrategy').selectOption('Graphics')
    await ui('script').fill(
      '저녁에 짧은 산책을 합니다.\n아파트를 지나 작은 공원에 도착합니다.\n천천히 주위를 둘러봅니다.\n오늘 본 것들을 적어 둡니다.'
    )
    await ui('narration').selectOption('Local')
    const name = await ui('voice')
      .locator('option')
      .filter({ hasText: /Heami/i })
      .first()
      .getAttribute('value', { timeout: 12000 })
      .catch(() => null)
    if (name) {
      await ui('voice').selectOption(name)
      await ui('rights').check()
    } else await ui('narration').selectOption('None')
    await ui('generate').click()
    await expect(ui('export')).toBeVisible({ timeout: 120000 })
    await ui('export').click()
    await expect(ui('status')).toContainText('Video export', { timeout: 90000 })
    await ui('cancel').click()
    await expect(ui('status')).toContainText('Cancelled', { timeout: 60000 })
    await ui('Queue').click()
    await ui('job').getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(ui('status')).toContainText('Video export', { timeout: 120000 })
    await ui('pause').click()
    await expect(ui('status')).toContainText('Paused', { timeout: 60000 })
    await expect(ui('editor')).toBeVisible()
    await page.screenshot({ path: join(screens, 'Paused.png') })
    await ui('editor').click()
    await expect(ui('close')).toHaveCount(0)
    const save = async (n: number) => {
      await page.keyboard.press('Control+s')
      await expect.poll(async () => (await read(path)).sequences.length, { timeout: 20000 }).toBe(n)
    }
    await save(2)
    const seq = active(await read(path))
    expect(contentLength(seq)).toBe(1350)
    if (name) expect(seq.tracks.find((t) => t.id === 'A1')!.clips).toHaveLength(4)
    await page.screenshot({ path: join(screens, 'Editable.png') })
    await page.keyboard.press('Control+z')
    await save(1)
    await page.keyboard.press('Control+y')
    await save(2)
    expect(active(await read(path)).id).toBe(seq.id)
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1000))
    throw e
  } finally {
    await quit(app)
  }
})

test('Local proposal requires review and feeds the storyboard', async ({}, info) => {
  test.skip(process.env.BARA_LOCAL_TEST !== 'qwen3:4b', 'Requires the local qwen3:4b model')
  test.setTimeout(420000)
  const { app, page, errors } = await setup(info.outputPath('Local'), 'Creator AI', await images())
  page.on('dialog', (d) => d.accept())
  const ui = (id: string) => page.getByTestId('oc-' + id)
  try {
    await page.keyboard.press('Control+Alt+Shift+v')
    await ui('topic').fill('산책을 마친 뒤 노트에 하루를 기록하는 습관')
    await ui('duration').fill('60')
    await ui('mediaStrategy').selectOption('Graphics')
    await page.getByRole('button', { name: 'Local AI · propose script' }).click()
    const accept = page.getByRole('button', { name: 'Use reviewed proposal' })
    await expect(accept.or(ui('error'))).toBeVisible({ timeout: 320000 })
    await expect(accept).toBeVisible()
    await expect(ui('script')).toHaveValue('')
    await page.screenshot({ path: join(screens, 'LocalProposal.png') })
    await accept.click()
    await expect(ui('script')).toHaveValue(/[가-힣]/)
    const body = await ui('script').inputValue()
    await ui('generate').click()
    await expect(ui('export')).toBeVisible({ timeout: 60000 })
    await expect(ui('shot').first()).toBeVisible()
    expect(body).toContain((await ui('line').inputValue()).slice(0, 10))
    await page.screenshot({ path: join(screens, 'LocalDraft.png') })
    expect(await ui('shot').count()).toBeGreaterThan(1)
    await ui('export').click()
    await expect(ui('status')).toContainText(/Completed|Failed/, { timeout: 240000 })
    await expect(ui('status')).toContainText('Completed')
    const [file] = await page.locator('.oc-path').allInnerTexts()
    const q = await read(file)
    expect(contentLength(active(q))).toBe(1800)
    const dest = join(base, 'LocalAI')
    if (process.env.BARA_SAVE_CREATOR === '1' && !existsSync(dest))
      await cp(resolve(file, '../..'), dest, { recursive: true, force: false, errorOnExist: true })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1000))
    throw e
  } finally {
    await quit(app)
  }
})

test('Korean document input, preview and final output', async ({}, info) => {
  test.setTimeout(360000)
  const root = info.outputPath('프레젠테이션')
  const { app, page, errors } = await setup(root, '한국어 문서', await images())
  const ui = (id: string) => page.getByTestId('oc-' + id)
  page.on('dialog', (d) => d.accept())
  try {
    const xml = (v: string) =>
      strToU8(
        '<a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:r><a:t>' +
          v +
          '</a:t></a:r></a:p>'
      )
    const file = join(root, '발표 자료.pptx')
    await writeFile(
      file,
      zipSync({
        'ppt/slides/slide2.xml': xml('서로의 생각을 나눕니다.'),
        'ppt/slides/slide1.xml': xml('질문을 적어 봅니다.'),
        'ppt/notesSlides/notesSlide1.xml': xml('어떤 생각이 떠오르나요?')
      }),
      { flag: 'wx' }
    )
    await page.keyboard.press('Control+,')
    await page.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+Alt+Shift+v')
    await picker(app, [file])
    await page.getByRole('button', { name: '문서', exact: true }).click()
    await expect(ui('inputType')).toHaveValue('Presentation')
    await expect(ui('script')).toHaveValue(
      '질문을 적어 봅니다.\n어떤 생각이 떠오르나요?\n서로의 생각을 나눕니다.'
    )
    await ui('duration').fill('15')
    await ui('mediaStrategy').selectOption('Graphics')
    await ui('format').selectOption('1280×720')
    await page.screenshot({ path: join(screens, 'Korean.png') })
    await ui('preview').click()
    await expect(ui('export')).toBeVisible({ timeout: 130000 })
    const preview = await page.locator('.oc-path').allInnerTexts()
    expect(preview).toHaveLength(2)
    expect(preview[1]).toContain('_Preview.mp4')
    await ui('export').click()
    await expect(ui('status')).toContainText(/완료|실패/, { timeout: 130000 })
    await expect(ui('status')).toContainText('완료')
    const out = await page.locator('.oc-path').allInnerTexts()
    expect(out).toHaveLength(2)
    expect(out[1]).not.toBe(preview[1])
    expect(existsSync(preview[1])).toBe(true)
    const q = await read(out[0])
    expect(q.ai?.production?.state).toBe('Completed')
    expect(q.ai?.production?.creator?.scenes.length).toBe(3)
    expect(q.ai?.production?.creator?.request.source).toBe('발표 자료.pptx S1 S2')
    await page.screenshot({ path: join(screens, 'KoreanExport.png') })
    expect(errors).toEqual([])
  } catch (e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-1000))
    throw e
  } finally {
    await quit(app)
  }
})
