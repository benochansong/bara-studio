import * as T from 'three'
import type { World } from './world'
import { send } from './controller'
export async function texture(w: World, id: string) {
  const { uri, signature } = await send({ op: 'texture', assetId: id })
  const key = 'canvas:' + id
  if (w.maps.get(key)?.userData.hash === signature && signature) return signature
  const tex = await new T.TextureLoader().loadAsync(uri!)
  tex.colorSpace = T.SRGBColorSpace
  tex.userData.hash = signature
  w.maps.get(key)?.dispose()
  w.maps.set(key, tex)
  return signature
}
