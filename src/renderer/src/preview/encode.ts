export async function encodeSnapshot(canvas: HTMLCanvasElement, mime: string) {
  const worker = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' })
  let timer = 0
  try {
    const target = new OffscreenCanvas(canvas.width, canvas.height)
    const bitmap = await createImageBitmap(canvas)
    return await new Promise<Uint8Array>((resolve, reject) => {
      timer = window.setTimeout(() => reject(Error('Snapshot timeout')), 15000)
      worker.onerror = () => reject(Error('Snapshot worker failed'))
      worker.onmessage = ({ data }) =>
        data instanceof ArrayBuffer ? resolve(new Uint8Array(data)) : reject(Error('Encoding failed'))
      worker.postMessage({ canvas: target, mime, bitmap }, [target, bitmap])
    })
  } finally {
    clearTimeout(timer)
    worker.terminate()
  }
}
