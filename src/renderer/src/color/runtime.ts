import type { Packet, Lut } from '../../../shared/color/model'
import { stack, changing, processPixels, TemporalHistory } from '../../../shared/color/pipeline'
import { spatial, combine } from '../../../shared/color/correction'
import type { Transform } from '../../../shared/color/lut'
import { clamp } from '../../../shared/color/space'
export const session = {
  gpu: false,
  layers: false,
  layerBytes: 0,
  layerStatus: 'Canvas',
  budgetMiB: 192,
  textureBytes: 0,
  hits: 0,
  draft: false,
  engine: 'CPU',
  issue: '',
  version: 0,
  before: undefined as HTMLCanvasElement | undefined,
  after: undefined as HTMLCanvasElement | undefined,
  refresh: undefined as (() => void) | undefined
}
export function gpuEngine() {
  const c = document.createElement('canvas')
  const gl = c.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
    antialias: false,
    depth: false
  })
  if (!gl) throw Error('webgl')
  function shader(kind: number, body: string) {
    const s = gl!.createShader(kind)!
    gl!.shaderSource(s, '#version 300 es\n' + body)
    gl!.compileShader(s)
    if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw Error('shader')
    return s
  }
  const p = gl.createProgram()!
  const a = shader(
    gl.VERTEX_SHADER,
    'out vec2 uv;void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=vec2(v.x,1.-v.y); gl_Position=vec4(v*2.-1.,0.,1.);}'
  )
  const b = shader(
    gl.FRAGMENT_SHADER,
    'precision highp float;precision highp sampler3D; in vec2 uv; uniform sampler2D source;uniform sampler3D cube;out vec4 pixel; void main(){vec4 v=texture(source,uv);pixel=vec4(texture(cube,(v.rgb*32.+.5)/33.).rgb,v.a);}'
  )
  gl.attachShader(p, a)
  gl.attachShader(p, b)
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('link')
  gl.deleteShader(a)
  gl.deleteShader(b)
  gl.useProgram(p)
  gl.uniform1i(gl.getUniformLocation(p, 'source'), 0)
  gl.uniform1i(gl.getUniformLocation(p, 'cube'), 1)
  const bind = (type: number, n: number) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + n)
    gl.bindTexture(type, t)
    for (const flag of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(type, flag, gl.LINEAR)
    for (const flag of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, ...(n ? [gl.TEXTURE_WRAP_R] : [])])
      gl.texParameteri(type, flag, gl.CLAMP_TO_EDGE)
    return t
  }
  const pic = bind(gl.TEXTURE_2D, 0),
    cube = bind(gl.TEXTURE_3D, 1)
  let key = ''
  const data = new Uint8Array(33 ** 3 * 4)
  return {
    render(input: HTMLCanvasElement, signature: string, fn: Transform) {
      if (gl.isContextLost()) throw Error('lost')
      const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
      const required = input.width * input.height * 8 + data.byteLength
      if (required > session.budgetMiB * 1048576 || input.width > limit || input.height > limit)
        throw Error('budget')
      session.textureBytes = required
      if (c.width !== input.width) c.width = input.width
      if (c.height !== input.height) c.height = input.height
      gl.viewport(0, 0, c.width, c.height)
      if (key !== signature) {
        let i = 0
        for (let z = 0; z <= 32; z++)
          for (let y = 0; y <= 32; y++)
            for (let x = 0; x <= 32; x++) {
              const v = fn(x / 32, y / 32, z / 32)
              for (let j = 0; j < 3; j++) data[i++] = Math.round(clamp(v[j]) * 255)
              data[i++] = 255
            }
        gl.activeTexture(gl.TEXTURE1)
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 33, 33, 33, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
        key = signature
      }
      gl.activeTexture(gl.TEXTURE0)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, input)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (gl.getError() !== gl.NO_ERROR) throw Error('webgl')
      return c
    },
    dispose() {
      session.textureBytes = 0
      gl.deleteTexture(cube)
      gl.deleteTexture(pic)
      gl.deleteProgram(p)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
export class ColorRenderer {
  private temporal = new Map<string, TemporalHistory>()
  private cache = new Map<
    string,
    { sig: string; pic: CanvasImageSource; out: HTMLCanvasElement; lut?: Lut[] }
  >()
  private identity = new WeakMap<Lut, number>()
  private count = 0
  private gpu?: ReturnType<typeof gpuEngine>
  dispose() {
    this.gpu?.dispose()
    this.gpu = undefined
    this.cache.clear()
    this.temporal.clear()
  }
  render(
    pic: HTMLVideoElement | HTMLImageElement,
    w: number,
    h: number,
    p: Packet,
    local: number,
    n: number,
    divisor: number
  ) {
    const list = stack(p, local, n)
    const input709 = p.video && (!p.info || p.info.transfer === 'bt709')
    if (!list.length && !input709) return pic
    const W = Math.max(1, Math.round(w / divisor)),
      H = Math.max(1, Math.round(h / divisor))
    if (W * H > 33554432) throw Error('dimensions')
    for (const l of p.luts ?? []) if (!this.identity.has(l)) this.identity.set(l, ++this.count)
    const sig = JSON.stringify([
      W,
      H,
      session.gpu,
      session.draft,
      list,
      p.luts?.map((v) => this.identity.get(v))
    ])
    const old = this.cache.get(p.id)
    if (old && old.sig === sig && old.pic === pic && old.lut === p.luts && !p.video && !changing(list)) {
      session.hits++
      return old.out
    }
    const c = old?.out ?? document.createElement('canvas')
    if (c.width !== W) c.width = W
    if (c.height !== H) c.height = H
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.clearRect(0, 0, W, H)
    ctx.drawImage(pic, 0, 0, W, H)
    let temporal = this.temporal.get(p.id)
    if (!temporal) {
      if (this.temporal.size >= 2) this.temporal.delete(this.temporal.keys().next().value!)
      this.temporal.set(p.id, (temporal = new TemporalHistory()))
    }
    let done = false
    if (!session.gpu && this.gpu) {
      this.gpu.dispose()
      this.gpu = undefined
    }
    if (
      session.gpu &&
      !input709 &&
      list.length &&
      list.every(
        (g) =>
          !spatial(g) &&
          g.inputColorSpace !== 'rec709' &&
          g.range !== 'limited' &&
          !['hdr', 'log'].includes(g.inputColorSpace)
      )
    ) {
      try {
        this.gpu ??= gpuEngine()
        const output = this.gpu.render(c, sig, combine(list, p.luts ?? []))
        ctx.clearRect(0, 0, W, H)
        ctx.drawImage(output, 0, 0)
        done = true
        session.engine = 'WebGL2'
        session.issue = ''
      } catch {
        this.gpu?.dispose()
        this.gpu = undefined
        session.issue = 'webgl'
      }
    }
    if (!done) {
      session.engine = 'CPU'
      const data = ctx.getImageData(0, 0, W, H)
      try {
        const out = processPixels(data.data, W, H, list, p.luts ?? [], n, {
          input709,
          draft: session.draft,
          histories: temporal
        })
        data.data.set(out)
        ctx.putImageData(data, 0, 0)
      } catch (e) {
        if (list.some((g) => g.mask?.operation && ['blur', 'mosaic', 'cover'].includes(g.mask.operation))) {
          ctx.fillStyle = '#000000'
          ctx.fillRect(0, 0, W, H)
        }
        session.issue = e instanceof Error ? e.message : 'color'
      }
    }
    if (!p.video && !changing(list)) {
      this.cache.delete(p.id)
      const cost = W * H * 4,
        budget = session.budgetMiB * 1048576
      let used = cost
      for (const v of this.cache.values()) used += v.out.width * v.out.height * 4
      while (this.cache.size && (used > budget || this.cache.size >= 4)) {
        const first = this.cache.keys().next().value!
        const out = this.cache.get(first)!.out
        used -= out.width * out.height * 4
        this.cache.delete(first)
      }
      if (cost <= budget) this.cache.set(p.id, { sig, pic, out: c, lut: p.luts })
    }
    return c
  }
}
