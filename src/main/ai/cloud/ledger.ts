import { join } from 'node:path'
import { z } from 'zod'
import { charge, type Charge, type Rate, estimateCost } from '../../../shared/ai/cloud'
import { type Settings, checkCost, type Usage } from '../../../shared/ai/config'
import type { AIRequest, Ref } from '../../../shared/ai/tasks'
import { bounded, writeIndex } from '../../services/files'
const sum = (rows: Charge[]) => rows.reduce((n, x) => n + x.amount, 0)
const tokens = (rows: Charge[]) => rows.reduce((n, x) => n + x.tokens, 0)
export class Ledger {
  private file: string
  private tail = Promise.resolve()
  rows: Charge[] = []
  blocked = false
  constructor(root: string) {
    this.file = join(root, 'cloud-ledger.json')
  }
  async load() {
    try {
      this.rows = z.array(charge).parse(JSON.parse(await bounded(this.file)))
      for (const x of this.rows) if (x.state === 'reserved') x.state = 'uncertain'
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') this.blocked = true
    }
  }
  private mutate(fn: () => Charge[]) {
    const task = this.tail.then(async () => {
      if (this.blocked) throw Error('storage')
      const list = fn()
      if (Buffer.byteLength(JSON.stringify(list)) > 15000000) throw Error('storage')
      try {
        await writeIndex(this.file, list)
        this.rows = list
      } catch {
        this.blocked = true
        throw Error('storage')
      }
    })
    this.tail = task.catch(() => {})
    return task
  }
  check(c: Settings, item: Charge) {
    if (this.blocked) throw Error('storage')
    if (this.rows.some((x) => x.id === item.id)) throw Error('duplicate')
    const t = new Date(item.at),
      day = t.setHours(0, 0, 0, 0),
      monday = t.setDate(t.getDate() - ((t.getDay() + 6) % 7))
    const month = new Date(item.at).setDate(1)
    const monthly = this.rows.filter((x) => x.at >= new Date(month).setHours(0, 0, 0, 0))
    const totals = {
      daily: sum(this.rows.filter((x) => x.at >= day)),
      monthly: sum(monthly),
      project: sum(this.rows.filter((x) => x.project === item.project))
    }
    checkCost(c, item.amount, totals)
    const by = monthly.filter((x) => x.model.provider === item.model.provider)
    if (
      (c.weekly && sum(this.rows.filter((x) => x.at >= monday)) + item.amount > c.weekly) ||
      (c.byProvider && sum(by) + item.amount > c.byProvider) ||
      (c.modelTokens &&
        tokens(by.filter((x) => x.model.model === item.model.model)) + item.tokens > c.modelTokens)
    )
      throw Error('budget')
    const recent = this.rows.filter((x) => x.model.provider === item.model.provider && x.at > item.at - 60000)
    if (recent.length >= c.rpm || tokens(recent) + item.tokens > c.tpm) throw Error('rate')
    return { remaining: c.monthly - totals.monthly, project: c.project - totals.project }
  }
  reserve(c: Settings, item: Charge) {
    return this.mutate(() => {
      this.check(c, item)
      return [item, ...this.rows]
    })
  }
  imageSettlement(id: string, amount: number) {
    return this.mutate(() =>
      this.rows.map((r) =>
        r.id === id && r.task === 'IMAGE_GENERATION'
          ? { ...r, amount: Math.min(r.reserved, amount), state: 'uncertain' as const }
          : r
      )
    )
  }
  settle(id: string, rate: Rate, usage?: Usage) {
    return this.mutate(() =>
      this.rows.map((x) => {
        if (x.id !== id) return x
        if (usage?.input === undefined || usage.output === undefined)
          return { ...x, state: 'uncertain' as const }
        const { input, output, cached } = usage
        return {
          ...x,
          amount: estimateCost(rate, input, output, cached),
          tokens: usage.total ?? input + output,
          input,
          output,
          cached,
          state: 'estimated' as const
        }
      })
    )
  }
}
export function reservation(r: AIRequest, model: Ref, rate: Rate, n: number): Charge {
  const amount = estimateCost(rate, n, r.options.maxOutputTokens)
  return charge.parse({
    id: r.id,
    model,
    at: Date.now(),
    task: r.task,
    project: r.projectId,
    amount,
    reserved: amount,
    tokens: n + r.options.maxOutputTokens,
    state: 'reserved'
  })
}
