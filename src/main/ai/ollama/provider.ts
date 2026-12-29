import { z } from 'zod'
import { base, type Adapter, type Job, type Output } from '../registry'
import { Client, lines, parse } from './client'
import { confirmModel, discover, ps, memory } from './discovery'
import { id } from '../../../shared/ai/tasks'
import { parts } from '../../../shared/ai/context'
import { schemas } from '../../../shared/ai/output'
const count = z.number().nonnegative().optional()
const frame = z.object({
  done: z.boolean(),
  done_reason: id.optional(),
  response: z.string().optional(),
  message: z.object({ content: z.string() }).optional(),
  prompt_eval_count: count,
  eval_count: count,
  eval_duration: count,
  total_duration: count,
  prompt_eval_duration: count,
  load_duration: count
})
const ms = (v?: number) => (v === undefined ? undefined : v / 1e6)
export function payload({ request: r, model: m }: Job) {
  const o = r.options,
    extra = o.local
  const { system, prompt: input } = parts(r)
  const prompt = m.localInfo?.family === 'qwen3' && m.localInfo.thinking ? input + '\n/no_think' : input
  const format =
    r.format === 'text'
      ? undefined
      : r.format === 'json'
        ? 'json'
        : z.toJSONSchema(schemas[r.format], { target: 'draft-7', unrepresentable: 'any' })
  const chat =
    (r.format === 'text' && m.localInfo?.canDisableThink === false) || r.task === 'CHAT' || !!r.messages
  const messages = [
    { role: 'system', content: system },
    ...(r.messages ?? []),
    { role: 'user', content: prompt }
  ]
  // Some Qwen3 templates force an open thinking block even when think is false.
  const prefill =
    r.format !== 'text' &&
    m.localInfo?.family === 'qwen3' &&
    m.localInfo.thinking &&
    m.localInfo.canDisableThink === false
  const raw = prefill
    ? {
        raw: true,
        think: undefined,
        prompt:
          messages
            .map((v) => '<|im_start|>' + v.role + '\n' + v.content.replaceAll('<|', '< |') + '<|im_end|>\n')
            .join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n'
      }
    : undefined
  const body = {
    model: m.model,
    format,
    stream: o.stream,
    keep_alive: extra?.keep,
    think: m.localInfo?.thinking ? (m.localInfo.canDisableThink === false ? true : false) : undefined,
    options: {
      temperature: o.temperature,
      top_p: o.topP,
      seed: o.seed,
      num_predict: o.maxOutputTokens,
      num_ctx: o.contextLimit,
      top_k: extra?.topK,
      repeat_penalty: extra?.repeatPenalty,
      repeat_last_n: extra?.repeatLast,
      stop: extra?.stop
    },
    ...(raw ?? (chat ? { messages } : { system, prompt }))
  }
  return { body, chat: chat && !prefill }
}
export class Ollama implements Adapter {
  info = {
    ...base('ollama', 'Ollama', 'Native REST'),
    connection: 'http' as const,
    status: 'unconfigured' as const,
    enabled: true,
    cancel: true,
    stream: true
  }
  constructor(private port: () => number) {}
  get client() {
    return new Client(this.port())
  }
  async check(signal: AbortSignal) {
    const s = AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      c = this.client
    const { version } = z.object({ version: id }).parse(await c.json('version', s))
    const models = await discover(c, s)
    return { version, models, capabilities: [...new Set(models.flatMap((m) => m.capabilities))] }
  }
  async generate(job: Job): Promise<Output> {
    const { model, signal, emit } = job
    const c = this.client,
      verified = await confirmModel(c, model, signal)
    if (job.request.task === 'EMBEDDING') {
      if (
        !verified.capabilities.includes('embedding') ||
        job.request.context.length ||
        job.request.messages?.length ||
        job.request.options.stream ||
        job.request.format !== 'text'
      )
        throw Error('capability')
      const v = z
        .object({
          embeddings: z.array(z.array(z.number()).min(1).max(32768)).length(1),
          prompt_eval_count: count
        })
        .parse(
          await c.json('embed', signal, { model: model.model, input: job.request.prompt, truncate: false })
        )
      return {
        text: JSON.stringify(v.embeddings[0]),
        finish: 'completed',
        usage: { source: v.prompt_eval_count == null ? 'unknown' : 'provider', input: v.prompt_eval_count }
      }
    }
    const { body, chat } = payload(job)
    const start = performance.now()
    const response = await c.open(chat ? 'chat' : 'generate', signal, body)
    let text = '',
      first: number | undefined,
      last: z.infer<typeof frame> | undefined
    for await (const line of lines(response, signal)) {
      if (last?.done) throw Error('invalid')
      const v = frame.parse(parse(line))
      const delta = chat ? v.message?.content : v.response
      if (delta) {
        first ??= performance.now() - start
        text += delta
        if (job.request.options.stream) emit(delta)
      }
      last = v
    }
    if (!last?.done) throw Error('truncated')
    const input = last.prompt_eval_count,
      output = last.eval_count
    const p = await ps(c, signal)
      .then((list) => list.find((m) => m.name === model.name))
      .catch(() => undefined)
    const metrics = {
      first,
      load: ms(last.load_duration),
      prompt: ms(last.prompt_eval_duration),
      generation: ms(last.eval_duration),
      total: ms(last.total_duration),
      tps: last.eval_duration && output ? (output * 1e9) / last.eval_duration : undefined,
      warm: verified.localInfo?.loaded,
      ...memory(p)
    }
    return {
      text,
      metrics,
      partial: last.done_reason !== undefined && !['stop', 'eos'].includes(last.done_reason),
      finish: last.done_reason,
      usage: {
        source: input == null && output == null ? 'unknown' : 'provider',
        input,
        output,
        total: input != null && output != null ? input + output : undefined
      }
    }
  }
}
