// Stable priority admission for memory-intensive native work. Keep interactive playback independent.
export class Workload {
  private active = false
  private waiting = new Map<() => void, { id?: string; rank: number }>()
  reprioritize(id: string, rank: number) {
    for (const entry of this.waiting.values())
      if (entry.id === id) {
        entry.rank = rank
        return true
      }
    return false
  }
  private advance() {
    if (!this.active) [...this.waiting.entries()].sort((a, b) => a[1].rank - b[1].rank)[0]?.[0]()
  }
  private enter(signal: AbortSignal, id?: string, rank = 2) {
    return new Promise<void>((resolve, reject) => {
      signal.throwIfAborted()
      const next = () => {
        this.waiting.delete(next)
        signal.removeEventListener('abort', abort)
        this.active = true
        resolve()
      }
      const abort = () => {
        this.waiting.delete(next)
        reject(signal.reason)
      }
      signal.addEventListener('abort', abort, { once: true })
      this.waiting.set(next, { id, rank })
      this.advance()
    })
  }
  async run<T>(signal: AbortSignal, work: () => Promise<T>, id?: string, rank = 2): Promise<T> {
    await this.enter(signal, id, rank)
    try {
      signal.throwIfAborted()
      return await work()
    } finally {
      this.active = false
      this.advance()
    }
  }
}
export const heavy = new Workload()
