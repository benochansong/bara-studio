import { test, expect } from '@playwright/test'
import { launch } from './helpers'
import { quit } from './studio'
test('AI workspace with real voice, whisper and local privacy', async ({}, info) => {
  test.setTimeout(240000)
  const { app, page: p, errors } = await launch(info.outputPath('session'))
  try {
    await p.setViewportSize({ width: 1440, height: 900 })
    await p.keyboard.press('Control+Alt+t')
    const el = (id: string) => p.getByTestId(id)
    await el('open-ai').click()
    await expect(el('ai-space')).toBeVisible()
    await expect(p.getByRole('button', { name: 'Refresh', exact: true }).first()).toBeEnabled({
      timeout: 90000
    })
    const providers = await p.evaluate(
      async () => (await window.studio!.ai({ op: 'inspect' })).info?.providers
    )
    console.log(
      'AI inventory',
      providers
        ?.filter((x) => x.enabled)
        .map((x) => [x.name, x.status, x.models.filter((m) => m.online).map((m) => m.name)])
    )
    expect(providers?.some((x) => x.id === 'voice' && x.status === 'connected')).toBeTruthy()
    const voice = await p.evaluate(async () =>
      (await window.studio!.tts({ op: 'voices' })).voices?.find((v) => v.locale.startsWith('ko'))
    )
    if (voice) {
      const settings = (await import('../../src/shared/tts/model')).settings.parse(voice)
      const result = await p.evaluate(async (settings) => {
        const text = '로컬 한국어 나레이션입니다.'
        return window.studio!.tts({
          op: 'generate',
          preview: true,
          force: true,
          ko: true,
          input: { settings, text, spoken: text }
        })
      }, settings)
      expect(result.take).toBeTruthy()
      expect(
        await p.evaluate(async () => (await window.studio!.ai({ op: 'inspect' })).info?.history[0]?.status)
      ).toBe('completed')
      console.log('Generated Korean preview', voice.voice, result.take?.id)
    }
    await el('ai-prompt').fill('한국어 나레이션을 작성하세요.')
    await el('ai-models').click()
    await expect(el('ai-space')).toContainText('Whisper')
    await p.screenshot({ path: 'verification/ai/Models.png' })
    await el('ai-local').click()
    await expect(el('ai-space')).toContainText('127.0.0.1')
    await el('ai-chat').click()
    await expect(el('chat-entry')).toBeVisible()
    await el('ai-assistant').click()
    await el('ai-bench').click()
    await el('ai-library').click()
    await el('ai-settings').click()
    await expect(el('ai-space')).toContainText('Local Only')
    await p.keyboard.press('Control+,')
    await p.getByRole('dialog').getByLabel('Language').selectOption('ko')
    await p.keyboard.press('Escape')
    await el('ai-play').click()
    await expect(el('ai-space')).toContainText('로컬 전용')
    await p.screenshot({ path: 'verification/ai/Play-ko.png' })
    await el('ai-space').getByRole('button', { name: 'Whisper', exact: true }).click()
    await expect(el('asr')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await quit(app)
  }
})
