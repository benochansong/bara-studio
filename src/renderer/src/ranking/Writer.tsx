import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { direction, safeLine } from '../../../shared/ranking/writer'
import { asRef } from '../../../shared/ai/models'
import { options } from '../../../shared/ai/tasks'
import { call, run, useAI } from '../ai/state'
import { type Session } from './session'
export function Writer({ s }: { s: Session }) {
  const { l, r, scene, chapter } = s
  const [busy, wait] = useState(false),
    [candidate, set] = useState<{ scene: string; input: string; text: string }>()
  async function rewrite() {
    wait(true)
    set(undefined)
    try {
      await call({ op: 'inspect' })
      const state = useAI.getState()
      const local = state.info.providers
        .flatMap((p) => p.models)
        .find((m) => m.provider === 'ollama' && m.local && m.online && m.capabilities.includes('script'))
      if (!local || state.info.settings.privacy !== 'localOnly') {
        s.tell(l(...ui55.ranking.uiUseLocalOnlyAndConnectOllama))
        return
      }
      const result = await run({
        ...direction(r, scene),
        options: options.parse({
          language: r.language,
          temperature: 0.2,
          maxOutputTokens: 2048,
          timeout: 240
        }),
        model: asRef(local),
        policy: 'use',
        template: undefined,
        messages: undefined,
        attachment: undefined
      })
      if (!result?.text || result.status !== 'completed' || !safeLine(r, chapter, scene, result.text))
        throw Error('claim')
      set({ scene: scene.id, input: scene.script, text: result.text.trim() })
    } catch (e) {
      s.fail(e)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button disabled={busy || !scene.script} onClick={() => void rewrite()}>
        {busy ? '…' : l(...ui55.ranking.uiLocalAIProposeRewrite)}
      </button>
      {candidate && scene.id === candidate.scene && scene.script === candidate.input && (
        <div className="rk-box">
          {candidate.text}
          <button
            onClick={() => {
              s.edit({ script: candidate.text })
              set(undefined)
            }}
          >
            {l(...ui55.ranking.uiAcceptAfterCheckingFacts)}
          </button>
        </div>
      )}
    </>
  )
}
