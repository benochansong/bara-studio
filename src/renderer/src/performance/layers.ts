import type { Picture, PictureLayer } from '../preview/render'
import { geometry } from '../../../shared/geometry'
import { session } from '../color/runtime'
const vertex = `#version 300 es
uniform vec4 dst[4];out vec2 uv;
void main(){vec4 p=dst[gl_VertexID];uv=p.zw;gl_Position=vec4(p.xy,0.,1.);}`
const fragment = `#version 300 es
precision highp float;in vec2 uv;uniform sampler2D pic;uniform float opacity;out vec4 color;
void main(){color=texture(pic,uv)*opacity;}`
export function supportedLayers(items: PictureLayer[]) {
  return (
    items.length > 0 &&
    items.every(
      (x) =>
        !!x.pic &&
        !!x.transform &&
        x.transform.blend === 'normal' &&
        !x.color &&
        !x.side &&
        !x.camera?.enabled &&
        !x.plane &&
        !x.title
    )
  )
}
// One premultiplied surface for the entire eligible stack. Never mix partial GL output with a retry.
function compositor() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: true
  })
  if (!gl) throw Error('context')
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment]
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    throw Error('shader')
  }
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const dst = gl.getUniformLocation(program, 'dst[0]'),
    alpha = gl.getUniformLocation(program, 'opacity')
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  const pool = new Map<Picture, { texture: WebGLTexture; url: string; bytes: number }>()
  return {
    draw(layers: PictureLayer[], w: number, h: number, d: number) {
      if (gl.isContextLost() || w > limit || h > limit) throw Error('context')
      // Reserve two full RGBA surfaces and multisampling space plus input texture bytes.
      let estimate = w * h * (gl.getContextAttributes()?.antialias ? 24 : 8)
      const keep = new Set<Picture>()
      const draws = layers.flatMap((item) => {
        const pic = item.pic!,
          tr = item.transform!
        const width = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.videoWidth
        const height = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.videoHeight
        if (!width || !height || width > limit || height > limit) throw Error('size')
        const g = geometry(tr, { width, height }, { width: w * d, height: h * d })
        if (
          !tr.opacity ||
          !g.width ||
          !g.height ||
          g.corners.every((x) => x.x < 0) ||
          g.corners.every((x) => x.y < 0) ||
          g.corners.every((x) => x.x > w * d) ||
          g.corners.every((x) => x.y > h * d)
        )
          return []
        if (!keep.has(pic)) estimate += width * height * 4
        keep.add(pic)
        return [{ pic, g, tr, width, height }]
      })
      if (estimate > session.budgetMiB * 1048576) throw Error('budget')
      for (const [pic, old] of pool)
        if (!keep.has(pic)) {
          gl.deleteTexture(old.texture)
          pool.delete(pic)
        }
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      gl.viewport(0, 0, w, h)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const uploaded = new Set<Picture>()
      for (const { pic, g, tr, width, height } of draws) {
        let entry = pool.get(pic)
        if (!entry) {
          const texture = gl.createTexture()
          if (!texture) throw Error('allocation')
          gl.bindTexture(gl.TEXTURE_2D, texture)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
          pool.set(pic, (entry = { texture, url: '', bytes: 0 }))
        } else gl.bindTexture(gl.TEXTURE_2D, entry.texture)
        if (
          !uploaded.has(pic) &&
          (pic instanceof HTMLVideoElement || entry.url !== pic.currentSrc || !entry.bytes)
        ) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic)
          entry.url = pic.currentSrc
          entry.bytes = width * height * 4
          uploaded.add(pic)
        } else session.hits++
        gl.uniform4fv(
          dst,
          new Float32Array(
            g.corners.flatMap((point, i) => [
              (point.x * 2) / (w * d) - 1,
              1 - (point.y * 2) / (h * d),
              (i === 0 || i === 3 ? g.left : g.right) / g.w + 0.5,
              (i < 2 ? g.top : g.bottom) / g.h + 0.5
            ])
          )
        )
        gl.uniform1f(alpha, tr.opacity / 100)
        gl.drawArrays(gl.TRIANGLE_FAN, 0, 4)
      }
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('draw')
      session.layerBytes = estimate
      return canvas
    },
    dispose() {
      for (const entry of pool.values()) gl.deleteTexture(entry.texture)
      pool.clear()
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      session.layerBytes = 0
    }
  }
}
export class LayerPreview {
  private device?: ReturnType<typeof compositor>
  private retryAt = 0
  dispose() {
    this.device?.dispose()
    this.device = undefined
  }
  paint(ctx: CanvasRenderingContext2D, items: PictureLayer[], w: number, h: number, d: number) {
    if (!session.layers || !supportedLayers(items) || performance.now() < this.retryAt) {
      this.dispose()
      return false
    }
    try {
      this.device ??= compositor()
      const surface = this.device.draw(items, w, h, d)
      ctx.drawImage(surface, 0, 0)
      session.layerStatus = 'WebGL2'
      return true
    } catch {
      this.dispose()
      this.retryAt = performance.now() + 5000
      session.layerStatus = 'CPU'
      return false
    }
  }
}
