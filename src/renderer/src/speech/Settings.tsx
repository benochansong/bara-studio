import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { sources, balanced, type Source, type Options, type Model } from '../../../shared/speech/model'
import { active } from '../../../shared/project'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { useSpeech, attempt, inspect, payload, run } from './jobs'
import type { Reply } from '../../../shared/speech/ipc'
export function Settings({ part }: { part?: string }) {
  const l = useLabel(),
    p = useProjectStore((x) => x.project),
    seq = active(p),
    t = seq.transcript,
    selected = useSelectionStore((x) => x.clipId)
  const { token, info, kind: initial } = useSpeech()
  const [kind, choose] = useState<Source['kind']>(initial ?? t?.source.kind ?? 'sequence'),
    [id, pick] = useState(t?.source.id ?? ''),
    [o, set] = useState<Options>(t?.options ?? balanced),
    [model, manage] = useState<Model>(o.model),
    [cache, show] = useState<Reply['cache']>(),
    [replace, approve] = useState(false)
  const update = (patch: Partial<Options>) => set({ ...o, ...patch })
  const models = info.models ?? [],
    current = models.find((m) => m.name === model),
    ready = info.info && models.some((m) => m.installed && m.name === o.model)
  const tracks = seq.tracks.filter((t) => t.kind === 'audio')
  const voices = new Set(seq.narration?.segments.flatMap((x) => x.takes.flatMap((t) => [t.raw, t.asset])))
  const assets = p.mediaAssets.filter((m) =>
    kind === 'voice' ? voices.has(m.id) : ['video', 'audio'].includes(m.type)
  )
  const choices = kind === 'track' ? tracks : ['media', 'voice', 'recording'].includes(kind) ? assets : []
  const target = choices.length
    ? (choices.find((a) => a.id === id) ?? choices[0]).id
    : kind === 'clip'
      ? (selected ?? '')
      : seq.id
  const devices = info.info?.devices
  const clear = (remove?: string) =>
    attempt(async () => {
      const r = await window.studio!.asr({ op: 'cache', projectId: p.id, remove })
      if (!r.cache) throw Error(r.error)
      show(r.cache)
    })
  const start = (force: boolean, one = false) =>
    attempt(async () => {
      if (t && !one && t.segments.some((s) => s.locked)) throw Error('locked')
      await run(payload(p, kind, target, o, force, one ? part : undefined), one ? part : undefined)
      approve(false)
    })
  const nums = [
    ['beam', 'Beam size', '탐색 후보 수', 1, 10, 1],
    ['temperature', 'Temperature', '표현 다양성', 0, 1, 0.1],
    ['threshold', 'VAD threshold', '발화 판정 기준', 0, 1, 0.05],
    ['silence', 'Silence · ms', '무음 병합 기준 · 밀리초', 100, 5000, 50],
    ['pad', 'Padding · ms', '발화 전후 여유 · 밀리초', 0, 2000, 50],
    ['chunk', 'Chunk · s', '구간 길이 · 초', 15, 300, 1],
    ['overlap', 'Overlap · s', '구간 겹침 · 초', 0, 10, 1]
  ] as const
  return (
    <aside className="asr-side">
      <h3>{l(...ui55.speech.uiAudioSource)}</h3>
      <select
        aria-label={l(...ui55.speech.uiAudioSource)}
        value={kind}
        onChange={(e) => {
          choose(e.target.value as Source['kind'])
          pick('')
        }}
      >
        {sources.map((k, i) => (
          <option key={k} value={k}>
            {
              l(
                'Entire timeline|In and out|Selected clip|Audio track|Narration|Imported media|AI voice|Recording file|Master mix',
                '전체 타임라인|시작·종료 범위|선택 클립|오디오 트랙|내레이션|가져온 미디어|AI 음성|녹음 파일|마스터 믹스'
              ).split('|')[i]
            }
          </option>
        ))}
      </select>
      {choices.length > 0 ? (
        <select
          aria-label={l(...ui55.speech.uiSourceFileOrTrack)}
          value={target}
          onChange={(e) => pick(e.target.value)}
        >
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      ) : kind === 'clip' ? (
        <small>{selected ?? l(...ui55.speech.uiSelectALinkedClipInEdit)}</small>
      ) : null}
      <h3>Whisper · {l(...ui55.common.uiOffline)}</h3>
      <label>
        {l(...ui55.common.uiPreset)}
        <select
          defaultValue={t ? '4' : '1'}
          onChange={(e) => {
            const i = +e.target.value
            if (i < 4)
              set({
                ...balanced,
                model: (['tiny', 'small', 'medium', 'large-v3'] as const)[i],
                beam: [1, 3, 5, 8][i],
                language: o.language
              })
          }}
        >
          {l(
            'Fast|Balanced|High accuracy|Maximum accuracy|Custom',
            '빠르게|균형|정확도 우선|최대 정확도|사용자 지정'
          )
            .split('|')
            .map((s, i) => (
              <option
                key={s}
                value={i}
                disabled={
                  i < 4 &&
                  !models.find((m) => m.name === ['tiny', 'small', 'medium', 'large-v3'][i])?.installed
                }
              >
                {s}
              </option>
            ))}
        </select>
      </label>
      <label>
        {l(...ui55.common.uiModel)}
        <select value={o.model} onChange={(e) => update({ model: e.target.value as Model })}>
          {models.map((m) => (
            <option key={m.name} disabled={!m.installed}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l(...ui55.common.uiLanguage)}
        <select value={o.language} onChange={(e) => update({ language: e.target.value })}>
          <option value="">{l(...ui55.speech.uiAutoDetect)}</option>
          {[...new Set(['ko', 'en', 'ja', 'zh', ...(info.info?.languages ?? [])])].map((code, i) => (
            <option key={code} value={code}>
              {l('Korean|English|Japanese|Chinese', '한국어|영어|일본어|중국어').split('|')[i] ?? code}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l(...ui55.speech.uiDevice)}
        <select
          value={o.device}
          onChange={(e) => update({ device: e.target.value as Options['device'], precision: 'auto' })}
        >
          <option value="auto">{l(...ui55.common.uiAuto)}</option>
          <option value="cpu">CPU</option>
          <option value="cuda" disabled={!devices?.cuda}>
            CUDA
          </option>
        </select>
      </label>
      <details>
        <summary>{l(...ui55.speech.uiRecognitionSettings)}</summary>
        <label>
          {l(...ui55.speech.uiPrecision)}
          <select
            value={o.precision}
            onChange={(e) => update({ precision: e.target.value as Options['precision'] })}
          >
            <option value="auto">{l(...ui55.common.uiAuto)}</option>
            {(o.device === 'cpu' ? devices?.cpu : (devices?.cuda ?? devices?.cpu))?.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {nums.map(([k, a, b, min, max, step]) => (
          <label key={k}>
            {l(a, b)}
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={o[k]}
              onChange={(e) => update({ [k]: +e.target.value })}
            />
          </label>
        ))}
        {(['words', 'vad', 'previous'] as const).map((k, i) => (
          <label key={k}>
            {
              l('Word times|Voice detection|Use previous text', '단어 시간|발화 감지|앞 문맥 사용').split(
                '|'
              )[i]
            }
            <input type="checkbox" checked={o[k]} onChange={(e) => update({ [k]: e.target.checked })} />
          </label>
        ))}
        <textarea
          maxLength={512}
          placeholder={l(...ui55.speech.uiInitialVocabularyOrContext)}
          value={o.prompt}
          onChange={(e) => update({ prompt: e.target.value })}
        />
      </details>
      {!ready && (
        <small>
          {info.models
            ? l(...ui55.speech.uiCheckPythonAndRegisterAnInstalled)
            : l(...ui55.speech.uiCheckingRuntime)}
        </small>
      )}
      {t && (
        <label>
          {l(...ui55.speech.uiReplaceExistingTranscript)}
          <input type="checkbox" checked={replace} onChange={(e) => approve(e.target.checked)} />
        </label>
      )}
      <button
        className="asr-action"
        data-testid="transcribe"
        disabled={!ready || !!token || (!!t && !replace)}
        onClick={() => start(false)}
      >
        {l(...ui55.speech.uiTranscribeResume)}
      </button>
      <div className="asr-tools">
        <button disabled={!ready || !!token || (!!t && !replace)} onClick={() => start(true)}>
          {l(...ui55.speech.uiForceRetry)}
        </button>
        {t && (
          <button disabled={!part || !!token || !ready} onClick={() => start(true, true)}>
            {l(...ui55.speech.uiRetrySegment)}
          </button>
        )}
      </div>
      <details>
        <summary>{l(...ui55.speech.uiModelManager)}</summary>
        <small>
          {info.hardware} · {info.info?.version}
          <br />
          {devices?.cuda ? 'CPU · CUDA' : l(...ui55.speech.uiCpuCUDARuntimeUnavailable)}
        </small>
        <select value={model} onChange={(e) => manage(e.target.value as Model)}>
          {models.map((m) => (
            <option key={m.name} value={m.name}>
              {m.name} ·{' '}
              {m.installed
                ? l(...ui55.speech.uiInstalled)
                : m.broken
                  ? l(...ui55.speech.uiCheckFiles)
                  : l(...ui55.speech.uiNotInstalled)}
            </option>
          ))}
        </select>
        {current && (
          <small>
            {current.root}
            <br />
            {(current.bytes / 1e6).toFixed(2)} MB · RAM ~{current.ram} GB · {info.info?.languages.length}{' '}
            {l(...ui55.speech.uiLanguages)}
            <br />
            {current.repo} · MIT · ~{current.mb} MB
          </small>
        )}
        <div className="asr-tools">
          {(['verify', 'register', 'download'] as const).map((op, i) => (
            <button
              key={op}
              disabled={!!token || !info.info}
              onClick={() => attempt(() => run({ op, model }))}
            >
              {l('Verify|Register|Download', '검사|등록|다운로드').split('|')[i]}
            </button>
          ))}
        </div>
        <button onClick={() => attempt(inspect)}>{l(...ui55.speech.uiRefresh)}</button>
      </details>
      <details>
        <summary>{l(...ui55.speech.uiProjectCache)}</summary>
        <button onClick={() => clear()}>{l(...ui55.speech.uiInspect)}</button>
        {cache && (
          <>
            <small>{(cache.reduce((s, c) => s + c.bytes, 0) / 1e6).toFixed(2)} MB</small>
            <button onClick={() => clear('old')}>{l(...ui55.common.uiRemoveOver30Days)}</button>
            <button onClick={() => clear('all')}>{l(...ui55.speech.uiClearAll)}</button>
            {cache.map((c) => (
              <button key={c.key} onClick={() => clear(c.key)}>
                × {c.key.slice(0, 10)} · {Math.ceil(c.bytes / 1000)} KB
              </button>
            ))}
          </>
        )}
      </details>
    </aside>
  )
}
