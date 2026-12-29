import type { AIRequest } from '../../shared/ai/tasks'
import { createHash } from 'node:crypto'
import { bytes } from '../../shared/ai/context'
export function hasSecret(s: string) {
  return /(?:\bsk-(?:proj-|ant-)?[A-Za-z0-9_\-]{20,}|AIza[A-Za-z0-9_\-]{30,}|(?:authorization|api[_ -]?key|password|access[_ -]?token)["']?\s*[:=]\s*["']?\S+|bearer\s+\S{8,}|-----BEGIN [\w ]*PRIVATE KEY-----)/i.test(
    s
  )
}
export function guard(value: unknown, limit = 1000000) {
  const s = JSON.stringify(value)
  if (bytes(s) > limit) throw Error('size')
  if (hasSecret(s)) throw Error('secret')
  return s
}
export function key(r: AIRequest, version?: string) {
  const {
    projectId,
    session,
    sequenceId,
    sourceRevision,
    task,
    model,
    system,
    prompt,
    context,
    assetIds,
    sourceIds,
    template,
    format,
    options,
    policy
  } = r
  return createHash('sha256')
    .update(
      JSON.stringify([
        1,
        projectId,
        r.messages,
        policy === 'session' ? session : null,
        sequenceId,
        sourceRevision,
        task,
        model,
        version,
        system,
        prompt,
        context,
        assetIds,
        sourceIds,
        template,
        format,
        options
      ])
    )
    .digest('hex')
}
export function safeError(e: unknown) {
  const message = e instanceof Error ? e.message : ''
  return /^(offline|cancelled|timeout|memory|model|manual|context|invalid|blocked|capability|budget|secret|size|provider|duplicate|busy|paid|privacy|storage|refused|quota|denied|service|unknownPrice|auth|rate|truncated|worker|config|network|stale|variable|device|missing|unsupported)$/.test(
    message
  )
    ? message
    : 'failed'
}
