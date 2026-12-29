import { test, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { decode, encode } from '../../src/main/services/files'
import { newProject } from '../../src/shared/project'
import { analyze } from '../../src/shared/storyboard/source'
import { generate } from '../../src/shared/storyboard/generate'
import { defaults, type Settings } from '../../src/shared/storyboard/model'
import { start, duo, draft, current } from '../../src/shared/visualPrompt/model'
import { create, actor } from '../../src/shared/visualPrompt/profiles'
test('Visual Prompts · document edit, undo/redo, language, export and persistence', async ({}, info) => {
  test.setTimeout(300000)
  const dir = info.outputPath('profile'),
    file = join(dir, '검증.barastudio'),
    p = newProject(),
    k: Settings = { ...defaults('Growth', 40, 'ko'), input: 'Direct', mode: 'Sentence' }
  p.name = 'Growth visual test'
  const b = generate(
    p,
    k,
    analyze(
      p,
      k,
      '# 퇴근길\n집으로 돌아온 남자는 책상에 앉습니다. 공책을 펼쳐 오늘의 생각을 적습니다. 창밖을 바라봅니다.\n# 일상 속 작은 실천\n공원을 걷습니다. 다음 주 계획을 세웁니다.'
    )
  )
  for (const s of b.scenes) s.shots[0].visual = 'AI Image'
  const data = start(b),
    h = create('Character', duo('a middle-aged Korean man', '한국인 중년 남성'), {
      hair: duo('short black hair', '짧은 검은 머리'),
      features: duo('black-framed glasses', '검은 테 안경')
    }),
    s = b.scenes[0],
    d = draft(b, s.id, s.shots[0].id)
  data.config.style = 60
  data.profiles = [h]
  d.link.cast = [actor(h.id)]
  data.docs = [d]
  p.ai = { v: 1, versions: [], routes: [], storyboard: b, visualPrompts: data }
  const { app, page, errors } = await launch(dir)
  const vp = (id: string) => page.getByTestId('vp-' + id)
  let updated = ''
  try {
    await writeFile(file, encode(p))
    await page.setViewportSize({ width: 1580, height: 960 })
    await picker(app, [file])
    await page.keyboard.press('Control+o')
    await expect(page.getByText(p.name, { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Control+Alt+p')
    await vp('generate').click({ timeout: 60000 })
    await vp('confirm').click()
    await expect(vp('en')).toHaveValue(/glasses/)
    await expect(vp('ko')).toHaveValue(/안경/)
    await page.screenshot({ path: 'verification/ai/VisualPrompts.png' })
    const initial = await vp('en').inputValue()
    updated = initial + ' Keep the notebook visible.'
    await vp('en').fill(updated)
    await page.locator('.vp-scene b').click()
    await page.keyboard.press('Control+z')
    await expect(vp('en')).toHaveValue(initial)
    await page.keyboard.press('Control+y')
    await expect(vp('en')).toHaveValue(updated)
    for (const name of [
      'Structured',
      'Style',
      'Profiles',
      'Compare',
      'Validate',
      'References',
      'Plan',
      'Batch',
      'Export'
    ])
      await vp('tab-' + name).click()
    const out = join(dir, '한영 프롬프트.json')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, out)
    await page.locator('.vp main .vp-primary').click()
    await expect
      .poll(() => readFile(out, 'utf8').catch(() => ''), { timeout: 30000 })
      .toContain('Keep the notebook visible.')
    await page.keyboard.press('Control+s')
    await expect
      .poll(async () => current(decode(await readFile(file, 'utf8')).ai?.visualPrompts?.docs[0])?.en)
      .toBe(updated)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(dir)
  try {
    await picker(next.app, [file])
    const q = next.page
    await q.keyboard.press('Control+o')
    await expect(q.getByText(p.name, { exact: true }).first()).toBeVisible()
    await q.keyboard.press('Control+Alt+p')
    await expect(q.getByTestId('vp-en')).toHaveValue(updated, { timeout: 60000 })
    await q.keyboard.press('Control+,')
    await q.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await q.keyboard.press('Escape')
    await expect(q.getByTestId('vp-generate')).toHaveText('생성')
    await q.screenshot({ path: 'verification/ai/VisualPrompts-ko.png' })
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})
