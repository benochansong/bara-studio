import { parseText } from '../../../shared/research/documents'
self.onmessage = (e) => {
  try {
    const { asset, data, url } = e.data
    postMessage(
      parseText(asset, new TextDecoder('utf-8', { fatal: asset.format !== 'html' }).decode(data), url)
    )
  } catch {
    postMessage(null)
  }
}
