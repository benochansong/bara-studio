import { loadData, type ReadOptions } from '../../../shared/visualization/import'
self.onmessage = ({ data }: MessageEvent<ReadOptions>) => {
  try {
    self.postMessage(loadData(data))
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'invalid' })
  }
}
