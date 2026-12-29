import { createCanvas, loadImage } from '@napi-rs/canvas'

// Read the PNG pixels directly. FFmpeg is still used to decode the reference movie.
export async function previewRGB(encoded: string) {
  const image = await loadImage(Buffer.from(encoded, 'base64'))
  const { width, height } = image
  const ctx = createCanvas(width, height).getContext('2d')
  ctx.drawImage(image, 0, 0)
  const rgba = ctx.getImageData(0, 0, width, height).data
  const rgb = Buffer.alloc(width * height * 3)
  for (let i = 0; i < rgb.length; i++) rgb[i] = rgba[i + Math.floor(i / 3)]
  return rgb
}
