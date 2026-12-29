import { analyze, build, type Input } from '../../../shared/sync/engine'
export type Query = Input & { preview: boolean }
export type Response =
  { analysis: ReturnType<typeof analyze>; plan?: ReturnType<typeof build> } | { error: string }
self.onmessage = ({ data }: MessageEvent<Query>) => {
  try {
    const analysis = analyze(data.p, data.config)
    self.postMessage({ analysis, plan: data.preview ? build(data) : undefined })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message.slice(0, 240) : 'sync' })
  }
}
