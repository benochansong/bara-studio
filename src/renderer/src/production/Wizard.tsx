import { content, primary } from '../../../shared/i18n/model'
import { ui55 } from '../i18n/labels'
import { useProjectStore } from '../stores/editor'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import {
  defaults,
  dimensions,
  labels,
  modes,
  names,
  power,
  research,
  type Config,
  type Plan
} from '../../../shared/production/model'
import { useAI } from '../ai/state'
export const presetsKo = [
  '정보 전달',
  '경제 분석',
  '직업 안내',
  '기술 다큐멘터리',
  '자기계발',
  '교육 강의',
  '과학 설명',
  '역사 다큐멘터리',
  '유튜브 쇼츠',
  '사용자 지정'
]
const headings = [
  'Topic',
  'Production preset',
  'Duration',
  'Audience',
  'Narration',
  'Visual style',
  'Media mix',
  'Execution',
  'Research',
  'Audio',
  'Canvas',
  'Review plan',
  'Start'
]
const headingsKo = [
  '영상 주제',
  '제작 프리셋',
  '목표 길이',
  '시청자',
  '나레이션',
  '시각 스타일',
  '자료 구성',
  '실행 환경',
  '조사 방식',
  '오디오',
  '화면 규격',
  '계획 검토',
  '시작'
]
const minutes = (n: number) => Math.floor(n / 60) + 'm ' + (n % 60) + 's'
export function Wizard({
  plan,
  submit,
  cancel
}: {
  plan?: Plan
  submit: (k: Config, saved: Plan['saved']) => void
  cancel: () => void
}) {
  const l = useLabel(),
    info = useAI((x) => x.info)
  const [k, edit] = useState(
      () =>
        plan?.config ?? {
          ...defaults(),
          language: primary(content(useProjectStore.getState().project).scriptLanguage)
        }
    ),
    [step, go] = useState(0),
    [advanced, expand] = useState(false),
    [saved, set] = useState(plan?.saved ?? []),
    [name, type] = useState(''),
    [selected, choose] = useState('')
  const patch = (v: Partial<Config>) => edit((x) => ({ ...x, ...v }))
  const sum = k.ratio.reduce((a, b) => a + b, 0),
    size = dimensions(k),
    ok =
      !!k.topic.trim() &&
      sum === 100 &&
      Number.isInteger(k.target) &&
      k.target >= 15 &&
      k.target <= 3600 &&
      k.ratio.every((v) => v >= 0 && v <= 100 && Number.isInteger(v))
  const pages = advanced ? headings.map((_, i) => i) : [0, 1, 2, 4, 5, 11, 12]
  const index = pages.indexOf(step)
  const field = (key: 'topic' | 'audience' | 'voice' | 'look' | 'channel' | 'references', label: string) => (
    <label>
      {label}
      <input
        data-testid={'prod-' + key}
        maxLength={500}
        value={k[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  )
  const caption = l(...ui55.production.uiProductionWizard)
  return (
    <div className="pr-wizard">
      <div className="pr-line">
        <b>{caption}</b>
        <span className="spacer" />
        {[false, true].map((v, i) => (
          <button
            key={i}
            aria-pressed={advanced === v}
            onClick={() => {
              expand(v)
              go(0)
            }}
          >
            {v ? l(...ui55.common.uiAdvanced) : l(...ui55.common.uiBasic)}
          </button>
        ))}
        {plan && <button onClick={cancel}>{l(...ui55.common.uiClose)}</button>}
      </div>
      <nav>
        {pages.map((i, j) => (
          <button key={i} aria-pressed={step === i} onClick={() => go(i)}>
            {j + 1} · {l(headings[i], headingsKo[i])}
          </button>
        ))}
      </nav>
      <div className="pr-form">
        <small>
          {index + 1} / {pages.length}
        </small>
        <h2>{l(headings[step], headingsKo[step])}</h2>
        {step === 0 && (
          <>
            {field('topic', l(...ui55.common.uiVideoTopic))}
            <p>{l(...ui55.production.uiUseTheActiveProjectExistingDrafts)}</p>
          </>
        )}
        {step === 1 && (
          <>
            <div className="pr-grid">
              {names.map((n, i) => (
                <button
                  key={n}
                  aria-pressed={k.preset === i && !selected}
                  onClick={() => {
                    choose('')
                    edit({ ...defaults(i, k.topic), language: k.language })
                  }}
                >
                  {l(n, presetsKo[i])}
                  <small>{minutes(defaults(i).target)}</small>
                </button>
              ))}
            </div>
            {saved.map((s) => (
              <button
                key={s.id}
                aria-pressed={selected === s.id}
                onClick={() => {
                  choose(s.id)
                  type(s.name)
                  edit({ ...s.config, topic: k.topic || s.config.topic })
                }}
              >
                {s.name}
              </button>
            ))}
          </>
        )}
        {step === 2 && (
          <>
            <label>
              {l(...ui55.common.uiSeconds)}
              <input
                data-testid="prod-duration"
                type="number"
                min={15}
                max={3600}
                value={k.target}
                onChange={(e) => patch({ target: +e.target.value })}
              />
            </label>
            {[30, 60, 180, 300, 480, 562, 600, 900, 1200, 1800, 3600].map((t) => (
              <button key={t} onClick={() => patch({ target: t })}>
                {minutes(t)}
              </button>
            ))}
          </>
        )}
        {step === 3 && (
          <>
            {field('audience', l(...ui55.common.uiAudience))}
            {field('channel', l(...ui55.common.uiChannel))}
          </>
        )}
        {step === 4 && (
          <>
            <label>
              {l(...ui55.common.uiLanguage)}
              <select
                value={k.language}
                onChange={(e) => patch({ language: e.target.value === 'ko' ? 'ko' : 'en' })}
              >
                <option value="ko">한국어</option>
                <option value="en">English</option>
              </select>
            </label>
            {field('voice', l(...ui55.production.uiTone))}
          </>
        )}
        {step === 5 && (
          <>
            {field('look', l(...ui55.production.uiArtDirection))}
            {(['pace', 'motion', 'transition', 'graphics'] as const).map((a, i) => (
              <label key={a}>
                {l(['Pace', 'Camera', 'Transitions', 'Graphics'][i], ['속도', '카메라', '전환', '그래픽'][i])}
                <input
                  type="range"
                  min={i ? 0 : 0.1}
                  max={i ? 1 : 5}
                  step={0.05}
                  value={k[a]}
                  onChange={(e) => patch({ [a]: +e.target.value })}
                />
                {k[a]}
              </label>
            ))}
            <label>
              {l(...ui55.common.uiCaptions)}
              <select
                value={k.caption}
                onChange={(e) => patch({ caption: e.target.value as Config['caption'] })}
              >
                {['Standard', 'Keywords', 'Words'].map((x, i) => (
                  <option key={x} value={x}>
                    {l(x, ['일반', '키워드', '단어'][i])}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {step === 6 && (
          <>
            {k.ratio.map((v, i) => (
              <label key={i}>
                {l(
                  ['Video', 'AI images', 'Stills', 'Infographics', 'Diagrams', 'Titles'][i],
                  ['영상', 'AI 이미지', '사진', '인포그래픽', '기술 도해', '타이틀'][i]
                )}
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={v}
                  onChange={(e) => patch({ ratio: k.ratio.map((x, j) => (i === j ? +e.target.value : x)) })}
                />{' '}
                %
              </label>
            ))}
            <strong>{sum} / 100%</strong>
          </>
        )}
        {step === 7 && (
          <>
            <label>
              {l(...ui55.production.uiWorkflow)}
              <select value={k.mode} onChange={(e) => patch({ mode: e.target.value as Config['mode'] })}>
                {modes.map((x, i) => (
                  <option key={x} value={x}>
                    {l(x, ['수동', '추천', '반자동', '자동', '사용자 지정'][i])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l(...ui55.production.uiResources)}
              <select
                value={k.profile}
                onChange={(e) => patch({ profile: e.target.value as Config['profile'] })}
              >
                {power.map((x, i) => (
                  <option key={x} value={x}>
                    {l(x, ['자동', '저메모리', '균형', '성능', '최고 품질', '사용자 지정'][i])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l(...ui55.common.uiLocalOnly)}
              <input type="checkbox" checked={k.local} onChange={(e) => patch({ local: e.target.checked })} />
            </label>
            <label>
              {l(...ui55.production.uiPreferredModel)}
              <select value={k.model} onChange={(e) => patch({ model: e.target.value })}>
                <option value="">{l(...ui55.production.uiExistingRoutes)}</option>
                {info.providers
                  .flatMap((p) => p.models)
                  .filter((m) => !k.local || m.local)
                  .map((m) => (
                    <option key={m.provider + '/' + m.model} value={m.provider + '/' + m.model}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {l(...ui55.production.uiProjectCeilingUSD)}
              <input
                type="number"
                min={0}
                step={0.01}
                value={k.budget ?? ''}
                placeholder={l(...ui55.production.uiExistingLimit)}
                onChange={(e) => patch({ budget: e.target.value === '' ? null : +e.target.value })}
              />
            </label>
            {k.mode === 'Custom' &&
              [9, 10, 11, 13].map((i) => (
                <label key={i}>
                  {l(labels[i - 1][0], labels[i - 1][1])}
                  <input
                    type="checkbox"
                    checked={k.auto.includes(i)}
                    onChange={(e) =>
                      patch({ auto: e.target.checked ? [...k.auto, i] : k.auto.filter((x) => x !== i) })
                    }
                  />
                </label>
              ))}
            <p>{l(...ui55.production.uiTheWizardCanTightenAppLimits)}</p>
          </>
        )}
        {step === 8 && (
          <>
            <label>
              {l(...ui55.production.uiResearchMode)}
              <select
                value={k.research}
                onChange={(e) => patch({ research: e.target.value as Config['research'] })}
              >
                {research.map((x, i) => (
                  <option key={x} value={x}>
                    {l(
                      x,
                      ['생략', '사용자 문서', '로컬 자료', '공식 출처 우선', '승인한 웹 조사', '사용자 지정'][
                        i
                      ]
                    )}
                  </option>
                ))}
              </select>
            </label>
            {field('references', l(...ui55.production.uiSourcesToReview))}
          </>
        )}
        {step === 9 && (
          <>
            {(['music', 'effects'] as const).map((x, i) => (
              <label key={x}>
                {i ? l(...ui55.common.uiSoundEffects) : l(...ui55.production.uiBackgroundMusic)}
                <input type="checkbox" checked={k[x]} onChange={(e) => patch({ [x]: e.target.checked })} />
              </label>
            ))}
            <p>{l(...ui55.production.uiChooseAuthorizedAudioInAutoSync)}</p>
          </>
        )}
        {step === 10 && (
          <>
            <label>
              {l(...ui55.production.uiPortrait)}
              <input
                type="checkbox"
                checked={k.portrait}
                onChange={(e) => patch({ portrait: e.target.checked })}
              />
            </label>
            <label>
              {l(...ui55.common.uiResolution)}
              <select
                value={k.height}
                onChange={(e) => patch({ height: e.target.value as Config['height'] })}
              >
                {['720', '1080', '2160'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {step >= 11 && (
          <>
            <h3>{k.topic}</h3>
            <p>
              {l(names[k.preset], presetsKo[k.preset])} · {minutes(k.target)} · {size.width} × {size.height} ·{' '}
              {k.language.toUpperCase()} · {k.model || l(...ui55.production.uiAutomaticRouting)}
            </p>
            <p>{l(...ui55.production.uiExternalCostUnknownUntilModelAnd)}</p>
            <p>
              {l(...ui55.common.uiLocalOnly)} ·{' '}
              {k.local ? l(...ui55.production.uiEnforceForThisApp) : l(...ui55.production.uiKeepAppSettings)}{' '}
              · {k.budget === null ? l(...ui55.production.uiKeepBudget) : 'USD ' + k.budget}
            </p>
            <div className="pr-line">
              <input
                maxLength={80}
                placeholder={l(...ui55.common.uiPresetName)}
                value={name}
                onChange={(e) => type(e.target.value)}
              />
              <button
                disabled={!name.trim() || saved.length >= 50 || !ok}
                onClick={() => {
                  const id = crypto.randomUUID()
                  set([...saved, { id, name, config: k }])
                  choose(id)
                }}
              >
                {selected ? l(...ui55.common.uiDuplicate) : l(...ui55.common.uiSavePreset)}
              </button>
              {selected && (
                <>
                  <button
                    disabled={!name.trim() || !ok}
                    onClick={() => set(saved.map((s) => (s.id === selected ? { ...s, name, config: k } : s)))}
                  >
                    {l(...ui55.common.uiUpdate2)}
                  </button>
                  <button
                    onClick={() => {
                      set(saved.filter((s) => s.id !== selected))
                      choose('')
                    }}
                  >
                    {l(...ui55.common.uiDelete)}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
      <div className="pr-line">
        <button disabled={!index} onClick={() => go(pages[index - 1])}>
          {l(...ui55.common.uiBack)}
        </button>
        <span className="spacer" />
        {!ok && <small>{l(...ui55.production.uiTopic153600SAndA)}</small>}
        {step === 12 ? (
          <button
            data-testid="prod-create"
            className="pr-primary"
            disabled={!ok}
            onClick={() => submit(k, saved)}
          >
            {l(...ui55.production.uiCreateProductionPlan)}
          </button>
        ) : (
          <button data-testid="prod-next" className="pr-primary" onClick={() => go(pages[index + 1])}>
            {l(...ui55.common.uiNext)}
          </button>
        )}
      </div>
    </div>
  )
}
