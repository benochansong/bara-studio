import { evidencePath } from './evidence'
import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'
import { quit, picker } from './studio'
import { decode } from '../../src/main/services/files'
test('Storyboard plan, playback, undo, export, approved markers and reopen', async ({}, info) => {
  test.setTimeout(300000)
  const root = info.outputPath('profile'),
    name = 'Storyboard verification',
    file = join(root, name + '.barastudio')
  const { app, page: p, button, errors } = await launch(root)
  const sb = (v: string) => p.getByTestId('sb-' + v)
  try {
    await p.setViewportSize({ width: 1580, height: 960 })
    await p.keyboard.press('Control+n')
    await button('Browse').click()
    await p.getByLabel('Project Name').fill(name)
    await button('Create').click()
    await expect(p.getByText(name, { exact: true })).toBeVisible()
    await p.keyboard.press('Control+Alt+b')
    await expect(sb('input-text')).toBeVisible({ timeout: 60000 })
    await sb('input-text').fill(
      '# 현장의 하루\n전기 기술자가 공장 안에 들어섭니다. 배전반을 자세히 살펴봅니다. 연봉 5,000만 원은 가상의 예시입니다.\n# 기술과 사람\n로봇 팔은 어떤 원리로 작동할까요? 반도체 공정을 살펴봅니다.\n# 마무리\n오늘 살펴본 작업을 정리합니다.'
    )
    await sb('mode').selectOption('Sentence')
    await sb('target').fill('42')
    await sb('generate').click()
    await expect(sb('total')).toContainText('6 scenes')
    await sb('apply').click()
    await p.screenshot({ path: evidencePath('verification/ai/Storyboard.png') })
    await sb('title').fill('테스트 도입')
    await sb('Duplicate').click()
    await sb('apply').click()
    await expect(sb('total')).toContainText('7 scenes')
    await p.keyboard.press('Control+z')
    await expect(sb('total')).toContainText('6 scenes')
    await p.keyboard.press('Control+y')
    await expect(sb('total')).toContainText('7 scenes')
    await sb('play').click()
    await expect(sb('time')).not.toHaveText(/^00:00:00\.000/)
    await p.keyboard.press('Escape')
    await sb('export').click()
    for (const ext of ['json', 'csv', 'xlsx', 'docx', 'pdf']) {
      const out = join(root, 'board.' + ext)
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath })
      }, out)
      await sb('format').selectOption(ext.toUpperCase())
      await sb('file').click()
      await expect
        .poll(
          () =>
            readFile(out).then(
              (v) => v.length,
              () => 0
            ),
          { timeout: 40000 }
        )
        .toBeGreaterThan(200)
    }
    await sb('send').click()
    await p.locator('.sb-panel select').first().selectOption('Markers Only')
    await sb('all').click()
    await sb('apply').click()
    await p.keyboard.press('Control+s')
    await expect.poll(async () => decode(await readFile(file, 'utf8')).sequences[0].markers.length).toBe(7)
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
  const next = await launch(root)
  try {
    await picker(next.app, [file])
    const q = next.page
    await q.keyboard.press('Control+o')
    await expect(q.getByText(name, { exact: true }).first()).toBeVisible()
    await q.keyboard.press('Control+Alt+b')
    await expect(q.getByTestId('sb-title')).toHaveValue('테스트 도입', { timeout: 60000 })
    await q.keyboard.press('Control+,')
    await q.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await q.keyboard.press('Escape')
    await expect(q.getByTestId('storyboard')).toContainText('화면 계획')
    await q.screenshot({ path: evidencePath('verification/ai/Storyboard-ko.png') })
    expect(next.errors).toEqual([])
  } finally {
    await quit(next.app)
  }
})
