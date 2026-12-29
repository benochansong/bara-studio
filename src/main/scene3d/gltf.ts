import { z } from 'zod'
import { picture, invalid } from '../exchange/safe'
import { ref } from '../../shared/scene3d/model'
type Read = (path: string) => Promise<Buffer>
const gl = z.object({
  asset: z.object({ version: z.literal('2.0') }),
  buffers: z.array(z.object({ byteLength: z.int().positive(), uri: z.string().optional() })).max(128),
  bufferViews: z
    .array(
      z.object({
        buffer: z.int().nonnegative(),
        byteLength: z.int().positive(),
        byteOffset: z.int().nonnegative().default(0),
        byteStride: z.int().min(4).max(252).optional()
      })
    )
    .max(100000),
  accessors: z
    .array(
      z.object({
        bufferView: z.int().nonnegative(),
        count: z.int().positive(),
        componentType: z.int(),
        type: z.string(),
        byteOffset: z.int().nonnegative().default(0)
      })
    )
    .max(50000),
  images: z
    .array(z.object({ uri: z.string().optional(), bufferView: z.int().optional() }))
    .max(128)
    .default([]),
  nodes: z
    .array(
      z.object({
        children: z.array(z.int().nonnegative()).max(20000).default([]),
        mesh: z.int().nonnegative().optional()
      })
    )
    .max(20000),
  meshes: z
    .array(
      z.object({
        primitives: z.array(z.object({ attributes: z.object({ POSITION: z.int().nonnegative() }) })).max(512)
      })
    )
    .max(10000)
})
export async function gltf(raw: Buffer, read: Read) {
  let data = raw,
    bin: Buffer | undefined
  if (raw.toString('ascii', 0, 4) === 'glTF') {
    if (
      raw.readUInt32LE(4) !== 2 ||
      raw.readUInt32LE(8) !== raw.length ||
      raw.readUInt32LE(16) !== 0x4e4f534a
    )
      invalid()
    const end = 20 + raw.readUInt32LE(12)
    data = raw.subarray(20, end)
    if (end < raw.length) {
      if (raw.readUInt32LE(end + 4) !== 0x004e4942 || end + 8 + raw.readUInt32LE(end) !== raw.length)
        invalid()
      bin = raw.subarray(end + 8)
    }
  }
  const doc = JSON.parse(data.toString(), (k, v) => {
    if (
      ['__proto__', 'constructor', 'prototype', 'sparse', 'shaders', 'programs', 'techniques'].includes(k) ||
      (typeof v === 'number' && (!Number.isFinite(v) || Math.abs(v) > 1e12))
    )
      invalid('unsupported')
    if (
      k === 'extensions' &&
      Object.keys(v).some(
        (x) => !['KHR_lights_punctual', 'KHR_materials_unlit', 'KHR_texture_transform'].includes(x)
      )
    )
      invalid('unsupported')
    if (k === 'extras') return undefined
    return v
  })
  const a = gl.parse(doc)
  const resource = async (uri: string) =>
    /^data:(?:application\/(?:octet-stream|gltf-buffer)|image\/(?:png|jpeg|webp));base64,[A-Za-z0-9+/=]+$/.test(
      uri
    )
      ? Buffer.from(uri.split(',')[1], 'base64')
      : read(ref.parse(uri))
  const buf: Buffer[] = []
  let bytes = 0
  for (const [i, b] of a.buffers.entries()) {
    const x = b.uri ? await resource(b.uri) : i === 0 && bin ? bin : invalid()
    if (x.length < b.byteLength || (bytes += x.length) > 96 * 1024 * 1024) invalid('budget')
    buf.push(x)
    doc.buffers[i].uri = 'data:application/octet-stream;base64,' + x.toString('base64')
  }
  for (const b of a.bufferViews)
    if (!buf[b.buffer] || b.byteOffset + b.byteLength > buf[b.buffer].length) invalid()
  let values = 0
  for (const v of a.accessors) {
    const view = a.bufferViews[v.bufferView]
    const components = new Map([
      ['SCALAR', 1],
      ['VEC2', 2],
      ['VEC3', 3],
      ['VEC4', 4],
      ['MAT4', 16]
    ]).get(v.type)
    const size = new Map([
      [5120, 1],
      [5121, 1],
      [5122, 2],
      [5123, 2],
      [5125, 4],
      [5126, 4]
    ]).get(v.componentType)
    if (!view || !components || !size) return invalid()
    const stride = view.byteStride ?? size * components
    if (
      stride < size * components ||
      v.byteOffset + stride * (v.count - 1) + size * components > view.byteLength ||
      (values += v.count * components) > 24e6
    )
      invalid('budget')
    if (v.componentType === 5126) {
      const b = buf[view.buffer]
      for (let i = 0; i < v.count; i++)
        for (let j = 0; j < components; j++)
          if (!(Math.abs(b.readFloatLE(view.byteOffset + v.byteOffset + i * stride + j * 4)) <= 1e10))
            invalid()
    }
  }
  let pixels = 0
  doc.images = []
  for (const img of a.images) {
    const v = a.bufferViews[img.bufferView ?? -1]
    const b = img.uri
      ? await resource(img.uri)
      : v
        ? buf[v.buffer].subarray(v.byteOffset, v.byteOffset + v.byteLength)
        : invalid()
    const p = picture(b)
    if ((pixels += p.width * p.height) > 64e6 || !['jpg', 'png', 'webp'].includes(p.type!)) invalid('budget')
    doc.images.push({
      uri: 'data:image/' + (p.type === 'jpg' ? 'jpeg' : p.type) + ';base64,' + b.toString('base64')
    })
  }
  const parents = new Map<number, number>()
  let vertices = 0
  for (const [i, o] of a.nodes.entries()) {
    for (const child of o.children) {
      if (!a.nodes[child] || parents.has(child)) invalid()
      parents.set(child, i)
    }
    if (o.mesh !== undefined)
      for (const p of a.meshes[o.mesh].primitives)
        if ((vertices += a.accessors[p.attributes.POSITION].count) > 6e6) invalid('budget')
  }
  for (let i = 0; i < a.nodes.length; i++) {
    let j = i
    for (let d = 0; parents.has(j); d++) {
      if (d > 64) invalid()
      j = parents.get(j)!
    }
  }
  if (!vertices) invalid()
  return JSON.stringify(doc)
}
