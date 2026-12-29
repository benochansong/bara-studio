import type { Patch } from './model'
// Only descend into replaced immutable subtrees. Array membership changes replace that array.
export function diff(a: unknown, b: unknown): Patch | null {
  const result: Patch = []
  const walk = (x: unknown, y: unknown, path: (string | number)[]) => {
    if (x === y || result.length > 20000) return
    if (x && y && typeof x === 'object' && typeof y === 'object' && path.length < 63) {
      if (Array.isArray(y) && Array.isArray(x) && x.length === y.length) {
        for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) walk(x[i], y[i], [...path, i])
        return
      }
      if (!Array.isArray(x) && !Array.isArray(y)) {
        const l = x as Record<string, unknown>,
          r = y as Record<string, unknown>
        for (const k of new Set([...Object.keys(l), ...Object.keys(r)]))
          if (l[k] !== r[k]) walk(l[k], r[k], [...path, k])
        return
      }
    }
    result.push(y === undefined ? { path, remove: true } : { path, value: y })
  }
  walk(a, b, [])
  return result.length > 20000 || result.some((p) => !p.path.length) ? null : result
}
// Apply to a private decoded document, never the editor's project.
export function replay(doc: unknown, delta: Patch) {
  for (const { path, value, remove } of delta) {
    let target = doc
    for (const [i, k] of path.entries()) {
      if (
        !target ||
        typeof target !== 'object' ||
        Array.isArray(target) !== (typeof k === 'number') ||
        ['__proto__', 'prototype', 'constructor'].includes(String(k))
      )
        throw Error('invalid')
      const obj = target as Record<string, unknown>
      if ((i < path.length - 1 || Array.isArray(target) || remove) && !Object.hasOwn(obj, k))
        throw Error('invalid')
      if (i < path.length - 1) target = obj[k]
      else if (remove && !Array.isArray(target)) delete obj[k]
      else if (value !== undefined && !remove) obj[k] = value
      else throw Error('invalid')
    }
  }
  return doc
}
