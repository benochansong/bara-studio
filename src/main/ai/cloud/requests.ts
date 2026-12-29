import { z } from 'zod'
import type { CloudId, Profile } from '../../../shared/ai/cloud'
import type { AIRequest } from '../../../shared/ai/tasks'
import { schemas } from '../../../shared/ai/output'
import { parts } from '../../../shared/ai/context'
import { guard } from '../security'
export function build(id: CloudId, p: Profile, r: AIRequest, image?: string) {
  const { system, prompt } = parts(r),
    o = r.options,
    stream = o.stream,
    model = p.model,
    prior = r.messages ?? []
  if (!model.match(/^[A-Za-z0-9._:/-]+$/) || model.includes('..')) throw Error('model')
  if (
    (stream && !p.stream) ||
    (image && !p.vision) ||
    (r.format !== 'text' && !p.json) ||
    o.maxOutputTokens > p.max
  )
    throw Error('capability')
  const structured = r.format !== 'text'
  const schema =
    structured && r.format !== 'text' && r.format !== 'json'
      ? z.toJSONSchema(schemas[r.format], { unrepresentable: 'any', target: 'draft-7' })
      : undefined
  if (schema) delete schema.$schema
  const sampling = p.sampling ? { temperature: o.temperature, top_p: o.topP } : {}
  const max_tokens = o.maxOutputTokens
  const base = { model, stream, max_tokens, ...sampling }
  const note = structured && !schema ? '\nReturn a JSON object.' : ''
  const text = prompt + note
  const warnings = [
    ...(o.seed != null ? ['seed'] : []),
    ...(!p.sampling ? ['sampling'] : []),
    ...(o.local ? ['local'] : [])
  ]
  function pack(route: string, body: object) {
    const raw = JSON.stringify(body),
      preview = image ? raw.replace(image, '[PNG]') : raw
    if (raw.length > 8000000) throw Error('size')
    guard(preview)
    if (/[a-zA-Z]:\\\\|\\\\\\\\|\/(?:Users|home)\//.test(preview)) throw Error('privacy')
    return { route, raw, preview, warnings }
  }
  if (r.task === 'EMBEDDING') {
    if (id !== 'openai' || !p.embedding || image || stream || structured || r.context.length || prior.length)
      throw Error('capability')
    return pack('/embeddings', { model, input: r.prompt, encoding_format: 'float' })
  }
  if (id === 'openai') {
    const content = image
      ? [
          { type: 'input_text', text },
          { type: 'input_image', image_url: 'data:image/png;base64,' + image }
        ]
      : text
    const format = schema
      ? { type: 'json_schema', name: 'bara', schema, strict: false }
      : { type: 'json_object' }
    return pack('/responses', {
      model,
      stream,
      store: false,
      instructions: system,
      input: [...prior, { role: 'user', content }],
      max_output_tokens: max_tokens,
      ...sampling,
      ...(structured ? { text: { format } } : {})
    })
  }
  if (id === 'anthropic') {
    const content = image
      ? [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: image } },
          { type: 'text', text }
        ]
      : text
    return pack('/messages', {
      ...base,
      system,
      messages: [...prior, { role: 'user', content }],
      ...(schema ? { output_config: { format: { type: 'json_schema', schema } } } : {})
    })
  }
  if (id === 'gemini') {
    const contents = prior.map((v) => ({
      role: v.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: v.content }]
    }))
    const parts = [{ text }, ...(image ? [{ inlineData: { mimeType: 'image/png', data: image } }] : [])]
    return pack(
      '/models/' +
        encodeURIComponent(model) +
        ':' +
        (stream ? 'streamGenerateContent?alt=sse' : 'generateContent'),
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [...contents, { role: 'user', parts }],
        generationConfig: {
          maxOutputTokens: max_tokens,
          ...(p.sampling ? { temperature: o.temperature, topP: o.topP } : {}),
          ...(structured ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {})
        }
      }
    )
  }
  const content = image
    ? [
        { type: 'text', text },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,' + image } }
      ]
    : text
  return pack('/chat/completions', {
    ...base,
    messages: [{ role: 'system', content: system }, ...prior, { role: 'user', content }],
    ...(structured ? { response_format: { type: 'json_object' } } : {})
  })
}
