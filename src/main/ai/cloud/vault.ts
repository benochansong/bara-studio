import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { SafeStorage } from 'electron'
import { readIndex, writeIndex } from '../../services/files'
import { cloudId, type Endpoint, type CloudStatus, type CloudId } from '../../../shared/ai/cloud'
import { target } from './network'
const item = z.strictObject({
  id: cloudId,
  base: z.string().max(300),
  cipher: z.string().max(16000),
  version: z.uuid()
})
export class Vault {
  private file: string
  private memory = new Map<CloudId, { base: string; key: string; version: string }>()
  private disk: z.infer<typeof item>[] = []
  constructor(
    root: string,
    private store: Pick<
      SafeStorage,
      'isEncryptionAvailable' | 'encryptString' | 'decryptString' | 'getSelectedStorageBackend'
    >
  ) {
    this.file = join(root, 'cloud-secrets.json')
  }
  async load() {
    this.disk = await readIndex(this.file, z.array(item), [])
  }
  secure() {
    try {
      return (
        this.store.isEncryptionAvailable() &&
        (process.platform !== 'linux' ||
          ['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'].includes(
            this.store.getSelectedStorageBackend()
          ))
      )
    } catch {
      return false
    }
  }
  status(endpoints: Endpoint[]) {
    const out: CloudStatus['keys'] = {}
    for (const e of endpoints) {
      if (!e.base) continue
      const base = target(e)
      if (this.memory.get(e.id)?.base === base) out[e.id] = 'session'
      else if (this.disk.some((x) => x.id === e.id && x.base === base)) out[e.id] = 'encrypted'
    }
    return out
  }
  async clear(id?: CloudId) {
    const list = this.disk.filter((v) => id && v.id !== id)
    await writeIndex(this.file, list)
    this.disk = list
    if (id) this.memory.delete(id)
    else this.memory.clear()
  }
  async save(e: Endpoint, key: string, persist = false) {
    const base = target(e),
      version = randomUUID()
    if (!persist) {
      await this.clear(e.id)
      this.memory.set(e.id, { base, key, version })
      return
    }
    if (!this.secure()) throw Error('storage')
    const cipher = this.store
      .encryptString(JSON.stringify({ id: e.id, base, key, version }))
      .toString('base64')
    const list = [...this.disk.filter((v) => v.id !== e.id), { id: e.id, base, cipher, version }]
    await writeIndex(this.file, list)
    this.disk = list
    this.memory.delete(e.id)
  }
  read(e: Endpoint) {
    const base = target(e),
      row = this.memory.get(e.id)
    if (row?.base === base) return row
    const saved = this.disk.find((x) => x.id === e.id && x.base === base)
    if (saved && this.secure()) {
      const v = JSON.parse(this.store.decryptString(Buffer.from(saved.cipher, 'base64')))
      if (v.id === e.id && v.base === base && v.version === saved.version && typeof v.key === 'string')
        return { base, key: v.key as string, version: saved.version }
    }
    throw Error('auth')
  }
  close() {
    this.memory.clear()
  }
}
