import { test, expect } from 'vitest'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { collect } from '../src/main/research/network'
import { searchWeb } from '../src/main/research/providers'
import type { Search } from '../src/shared/research/ipc'
import { html } from '../src/shared/research/html'
test.skipIf(!process.env.BARA_WEB_TEST)(
  'Public examples · read-only',
  async () => {
    const root = join('test-output', 'Research35', 'Public')
    await mkdir(root, { recursive: true })
    const entries = Object.entries({
      ...Object.fromEntries(
        ['7780', '1431', '6320', '7761', '6213', '6223'].map((code) => [
          code,
          'https://www.q-net.or.kr/crf005.do?id=crf00503&jmCd=' + code
        ])
      ),
      NIST: 'https://www.nist.gov/quantum-information-science/quantum-computing-explained',
      IBM: 'https://www.ibm.com/quantum/blog/darpa-stage-c'
    })
    const counts: number[] = []
    for (const provider of ['Wikipedia', 'Crossref', 'World Bank'] as const) {
      const q: Search = {
        provider,
        language: 'en',
        term:
          provider === 'World Bank'
            ? 'SP.POP.TOTL'
            : provider === 'Wikipedia'
              ? 'quantum computing'
              : 'quantum computing industry',
        country: '',
        from: '',
        to: '',
        depth: 'Standard',
        limit: 4,
        domains: '',
        omit: '',
        exclude: '',
        endpoint: ''
      }
      try {
        const data = await searchWeb(q, AbortSignal.timeout(18000))
        counts.push(data.length)
        await writeFile(join(root, provider + '.json'), JSON.stringify({ q, data }, null, 2))
        console.log(provider, data.length)
      } catch (e) {
        console.log(provider, String(e).slice(0, 140))
      }
    }
    for (const [label, url] of entries) {
      try {
        const res = await collect(url, AbortSignal.timeout(20000))
        const data = html(new TextDecoder().decode(res.data), res.url)
        if (!data.pages[0].text || (label.match(/^\d/) && !data.pages[0].text.includes('시행기관')))
          throw Error('empty')
        console.log(label, data.meta.title, data.pages[0].text.length)
        await writeFile(join(root, label + '.html'), res.data)
        await writeFile(
          join(root, label + '.json'),
          JSON.stringify({ url, final: res.url, time: Date.now(), title: data.meta.title })
        )
      } catch (e) {
        console.log(label, String(e).slice(0, 150))
      }
      await new Promise((resolve) => setTimeout(resolve, 900))
    }
    expect(counts.some((n) => n > 0)).toBeTruthy()
  },
  320000
)
