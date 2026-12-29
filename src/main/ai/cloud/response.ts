import { z } from 'zod'
import type { CloudId } from '../../../shared/ai/cloud'
import type { Usage } from '../../../shared/ai/config'
import { lines, parse } from '../ollama/client'
import type { Output } from '../registry'
const obj = z.record(z.string(), z.unknown())
const n = z.int().nonnegative().optional()
const numbers = z.object({
  input_tokens: n,
  output_tokens: n,
  total_tokens: n,
  cache_read_input_tokens: n,
  cache_creation_input_tokens: n,
  prompt_tokens: n,
  completion_tokens: n,
  promptTokenCount: n,
  candidatesTokenCount: n,
  totalTokenCount: n,
  cachedContentTokenCount: n,
  thoughtsTokenCount: n,
  input_tokens_details: z.object({ cached_tokens: n }).optional(),
  prompt_tokens_details: z.object({ cached_tokens: n }).optional()
})
export async function* sse(res: Response, signal: AbortSignal) {
  let data: string[] = []
  for await (const line of lines(res, signal, 8000000, true)) {
    if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
    else if (!line && data.length) {
      yield data.join('\n')
      data = []
    }
  }
  if (data.length) yield data.join('\n')
}
const parts = z.array(
  z.object({ type: z.string().optional(), text: z.string().optional(), thought: z.boolean().optional() })
)
export async function read(
  id: CloudId,
  res: Response,
  signal: AbortSignal,
  stream: boolean,
  emit: (s: string) => void
): Promise<Output> {
  let text = '',
    done = false,
    reason = '',
    refused = false
  const usage: Usage = { source: 'unknown' }
  function add(v: unknown) {
    if (v == null) return
    const delta = z.string().parse(v)
    if (text.length + delta.length > 512000) throw Error('size')
    text += delta
    if (stream && delta) emit(delta)
  }
  function tokens(v: unknown) {
    if (!v) return
    const o = numbers.parse(v)
    usage.cached =
      o.cache_read_input_tokens ??
      o.input_tokens_details?.cached_tokens ??
      o.prompt_tokens_details?.cached_tokens ??
      o.cachedContentTokenCount ??
      usage.cached
    usage.input = o.input_tokens ?? o.prompt_tokens ?? o.promptTokenCount ?? usage.input
    if (id === 'anthropic' && o.input_tokens !== undefined)
      usage.input = o.input_tokens + (o.cache_read_input_tokens ?? 0) + (o.cache_creation_input_tokens ?? 0)
    usage.output =
      o.output_tokens ??
      o.completion_tokens ??
      (o.candidatesTokenCount != null ? o.candidatesTokenCount + (o.thoughtsTokenCount ?? 0) : usage.output)
    usage.total =
      o.total_tokens ??
      o.totalTokenCount ??
      (usage.input != null && usage.output != null ? usage.input + usage.output : undefined)
    if (usage.input != null || usage.output != null || usage.total != null) usage.source = 'provider'
  }
  function consume(data: unknown) {
    const v = obj.parse(data)
    if (v.error || v.type === 'error') throw Error('service')
    if (id === 'openai') {
      if (stream) {
        if (v.type === 'response.output_text.delta') add(v.delta)
        if (v.type === 'response.refusal.delta') refused = true
        if (v.type === 'response.failed') throw Error('service')
        if (!['response.completed', 'response.incomplete'].includes(String(v.type))) return
      }
      const response = stream ? obj.parse(v.response) : v
      tokens(response.usage)
      reason = z.string().parse(response.status)
      if (!['completed', 'incomplete'].includes(reason)) throw Error('service')
      for (const b of z.array(obj).parse(response.output)) {
        if (b.type === 'message')
          for (const part of parts.parse(b.content)) {
            if (part.type === 'refusal') refused = true
            if (!stream && part.type === 'output_text') add(part.text)
          }
      }
      done = true
    } else if (id === 'anthropic') {
      if (!stream) {
        for (const part of parts.parse(v.content)) if (part.type === 'text') add(part.text)
        reason = z.string().parse(v.stop_reason)
        done = true
      } else if (v.type === 'message_start') tokens(obj.parse(v.message).usage)
      else if (v.type === 'content_block_delta') {
        const d = obj.parse(v.delta)
        if (d.type === 'text_delta') add(d.text)
      } else if (v.type === 'message_delta') reason = z.string().parse(obj.parse(v.delta).stop_reason)
      else if (v.type === 'message_stop') done = true
      tokens(v.usage)
    } else if (id === 'gemini') {
      tokens(v.usageMetadata)
      if (v.promptFeedback && obj.parse(v.promptFeedback).blockReason) throw Error('blocked')
      const first = z.array(obj).optional().parse(v.candidates)?.[0]
      if (first) {
        if (first.content)
          for (const p of parts.parse(obj.parse(first.content).parts)) if (!p.thought) add(p.text)
        if (first.finishReason) {
          reason = z.string().parse(first.finishReason)
          done = true
        }
      }
    } else {
      tokens(v.usage)
      const first = z.array(obj).parse(v.choices)[0]
      if (first) {
        const message = obj.parse(stream ? first.delta : first.message)
        if (message.refusal) refused = true
        add(message.content)
        if (first.finish_reason) {
          reason = z.string().parse(first.finish_reason)
          done = !stream
        }
      }
    }
  }
  if (stream) {
    for await (const data of sse(res, signal)) {
      if (data === '[DONE]') {
        if (id === 'compatible' || id === 'custom') done = true
        break
      }
      consume(parse(data))
    }
  } else {
    let raw = ''
    for await (const line of lines(res, signal, 8000000)) raw += line
    consume(parse(raw))
  }
  if (
    refused ||
    ['refusal', 'content_filter', 'SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'RECITATION'].includes(reason)
  )
    throw Error('refused')
  if (!done || !reason) throw Error('truncated')
  return {
    text,
    finish: reason,
    usage,
    partial: !['completed', 'stop', 'end_turn', 'stop_sequence', 'STOP'].includes(reason)
  }
}

export async function embedding(res: Response, signal: AbortSignal): Promise<Output> {
  let raw = ''
  for await (const line of lines(res, signal, 4000000)) raw += line
  const v = z
    .object({
      data: z.array(z.object({ embedding: z.array(z.number()).min(1).max(32768) })).length(1),
      usage: z.object({ prompt_tokens: n, total_tokens: n }).optional()
    })
    .parse(parse(raw))
  return {
    text: JSON.stringify(v.data[0].embedding),
    finish: 'completed',
    usage: {
      input: v.usage?.prompt_tokens,
      total: v.usage?.total_tokens,
      output: 0,
      source: v.usage?.prompt_tokens == null ? 'unknown' : 'provider'
    }
  }
}
