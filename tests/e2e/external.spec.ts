import { test, expect } from '@playwright/test'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch } from './helpers'
import { quit } from './studio'
import { initial } from '../../src/shared/ai/cloud'
import { settings } from '../../src/shared/ai/config'
test('isolated mock HTTP · credentials, consent and compare three models', async ({}, info) => {
  test.setTimeout(240000)
  const root = info.outputPath('session'),
    secret = randomUUID(),
    ids = ['fixture-A', 'fixture-B', 'fixture-C']
  let sent = 0
  const mock = createServer((req, res) => {
    if (req.headers.authorization !== 'Bearer ' + secret) {
      res.writeHead(401)
      res.end('{}')
      return
    }
    if (req.url === '/v1/models') {
      res.end(JSON.stringify({ data: ids.map((id) => ({ id })) }))
      return
    }
    if (req.url !== '/v1/chat/completions') {
      res.writeHead(404)
      res.end('{}')
      return
    }
    let body = ''
    req.on('data', (b) => (body += b))
    req.on('end', () => {
      const v = JSON.parse(body)
      sent++
      res.setHeader('content-type', 'text/event-stream')
      const response =
        'data: ' +
        JSON.stringify({
          choices: [{ delta: { content: '모의 테스트 ' + v.model }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 44, completion_tokens: 20 }
        }) +
        '\n\ndata: [DONE]\n\n'
      const buf = Buffer.from(response),
        cut = buf.indexOf(Buffer.from('모')) + 1
      res.write(buf.subarray(0, cut))
      res.end(buf.subarray(cut))
    })
  })
  mock.listen(0, '127.0.0.1')
  await once(mock, 'listening')
  const address = mock.address()
  if (!address || typeof address === 'string') throw Error('fixture')
  const { app, page: p, errors } = await launch(root)
  try {
    await p.setViewportSize({ width: 1680, height: 990 })
    const cloud = {
      ...initial('compatible'),
      base: 'http://127.0.0.1:' + address.port + '/v1',
      enabled: true,
      profiles: ids.map((model) => ({
        model,
        context: 8192,
        max: 4096,
        json: false,
        stream: true,
        vision: false,
        sampling: true,
        pricing: { input: 1, output: 2, date: '2026-01-01', source: 'mock', extra: 0 }
      }))
    }
    const cfg = settings.parse({
      cloud: [cloud],
      off: ['ollama', 'voice', 'whisper'],
      paid: true,
      privacy: 'cloudAllowed',
      perRequest: 1,
      daily: 5,
      monthly: 10,
      project: 3
    })
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    })
    const init = await p.evaluate(
      async ({ cfg, secret }) => {
        const api = window.studio!.ai
        const setup = await api({ op: 'configure', settings: cfg })
        if (setup.error) return setup
        const saved = await api({
          op: 'cloud',
          action: 'save',
          provider: 'compatible',
          ko: false,
          key: secret,
          persist: true
        })
        if (saved.error) return saved
        return api({ op: 'cloud', action: 'connect', provider: 'compatible', ko: false })
      },
      { cfg, secret }
    )
    expect(init.error).toBeUndefined()
    expect(init.info?.cloud?.keys.compatible).toBe('encrypted')
    expect(JSON.stringify(init)).not.toContain(secret)
    expect(await readFile(join(root, 'AI', 'cloud-secrets.json'), 'utf8')).not.toContain(secret)
    await p.keyboard.press('Control+Alt+a')
    await p.getByTestId('ai-cloud').click()
    await p.getByTestId('ai-compare').click()
    const panel = p.locator('.ai-body')
    await panel
      .getByPlaceholder('Shared prompt')
      .fill(
        '40대와 50대가 준비할 수 있는 기술 분야. 일반인이 이해하기 쉬운 한국어 유튜브 영상의 도입부를 작성해 주세요. 확인되지 않은 취업률, 연봉, 통계 자료를 임의로 작성하지 마세요.'
      )
    await panel.getByRole('button', { name: 'Add model' }).click()
    await panel.getByRole('button', { name: 'Compare', exact: true }).click()

    const modal = p.locator('.ai-consent')
    for (const [i, id] of ids.entries()) {
      await expect(modal).toContainText(id)
      expect(sent).toBe(i)
      await modal.getByRole('button', { name: 'Approve once' }).click()
      await expect(panel).toContainText('모의 테스트 ' + id)
    }
    expect(sent).toBe(3)
    await p.screenshot({ path: 'verification/ai/MockComparison.png' })
    await p.getByTestId('ai-budget').click()
    await expect(panel).toContainText('Estimated')
    const end = await p.evaluate(async () =>
      window.studio!.ai({ op: 'cloud', action: 'remove', provider: 'compatible', ko: false })
    )
    expect(end.info?.cloud?.keys.compatible).toBeUndefined()
    expect(end.info?.cloud?.charges).toHaveLength(3)
    expect(errors).toEqual([])
  } finally {
    mock.close()
    await quit(app)
  }
})
