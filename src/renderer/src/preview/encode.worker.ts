// Encode off the renderer's animation/idle queue, including while the window is occluded.
self.onmessage = async ({
  data
}: {
  data: { canvas: OffscreenCanvas; mime: string; bitmap: ImageBitmap }
}) => {
  try {
    data.canvas.getContext('2d')!.drawImage(data.bitmap, 0, 0)
    data.bitmap.close()
    const blob = await data.canvas.convertToBlob({ type: data.mime, quality: 0.96 })
    if (blob.type !== data.mime) throw Error()
    const buffer = await blob.arrayBuffer()
    self.postMessage(buffer, { transfer: [buffer] })
  } catch {
    self.postMessage(null)
  }
}
export {}
