import { modelLanguage } from '../../../shared/i18n/model'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { type Settings, content, style, story, durations, uid } from '../../../shared/script/model'
import { clock } from '../../../shared/script/timing'
import { preset, presets, sampleProfiles } from '../../../shared/script/templates'
import { configure as set, models, saveProfile, useBook, ui, useWriter, safe, importFile } from './session'
import { useAI, draft } from '../ai/state'
import { Params } from '../ai/controls'
import { same, asRef } from '../../../shared/ai/models'
import { useLabel } from '../components/engine/state'

export function SettingsPanel() {
  const l = useLabel(),
    b = useBook(),
    s = b.draft.settings,
    { advanced, wizard } = useWriter(),
    options = useAI((x) => x.draft.options)
  const [name, rename] = useState('')
  const all = models(),
    model = s.model ? all.find((m) => same(m, s.model)) : all.find((m) => m.local)
  const labels = (en: string, ko: string) => l(en, ko).split('|')
  const field = (key: keyof Settings, en: string, ko: string, choices?: string[], multi = false) => {
    const value = String(s[key] ?? '')
    const props = {
      value,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        set({ [key]: e.target.value }),
      maxLength: multi ? 12000 : 500
    }
    return (
      <label key={key} className={multi ? 'stack' : ''}>
        {l(en, ko)}
        {multi ? (
          <textarea rows={4} {...props} />
        ) : (
          <input list={choices ? 'list-' + key : undefined} {...props} />
        )}
        {choices && (
          <datalist id={'list-' + key}>
            {choices.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        )}
      </label>
    )
  }
  const choose = (
    key: 'content' | 'style' | 'story',
    en: string,
    ko: string,
    keys: readonly string[],
    kr: string
  ) => (
    <label>
      {l(en, ko)}
      <select value={s[key]} onChange={(e) => set({ [key]: e.target.value })}>
        {keys.map((x, i) => (
          <option key={x} value={x}>
            {l(x, kr.split('|')[i])}
          </option>
        ))}
      </select>
    </label>
  )
  const apply = (v: Settings) =>
    set({
      ...v,
      profile: v.profile,
      model: v.model,
      topic: s.topic,
      sources: s.sources,
      references: s.references
    })
  const speed = [3.2, 4, 4.8, 5.6, 6.3]
  const time = (min: number, sec: number) => set({ target: Math.max(1, Math.min(3600, min * 60 + sec)) })
  return (
    <>
      <h3>{l(...ui55.script.uiScriptSettings)}</h3>
      <label className="stack">
        {l(...ui55.common.uiVideoTopic)}
        <textarea
          data-testid="writer-topic"
          rows={3}
          maxLength={500}
          value={s.topic}
          onChange={(e) => set({ topic: e.target.value })}
        />
      </label>
      <label>
        {l(...ui55.common.uiTemplate)}
        <select value="" onChange={(e) => apply(preset(+e.target.value))}>
          <option disabled value="">
            —
          </option>
          {presets.map((_, i) => (
            <option key={i} value={i}>
              {
                labels(
                  'YouTube information|Economic analysis|Career ranking|Tech documentary|Self development|Lecture|History|Science|Shorts|Custom',
                  '유튜브 정보|경제 분석|직업 비교|기술 다큐|자기계발|강의|역사|과학|쇼츠|사용자 지정'
                )[i]
              }
            </option>
          ))}
        </select>
      </label>
      {choose(
        'content',
        'Content',
        '콘텐츠',
        content.options,
        '정보|경제|산업|미래 기술|직업|자격증|순위형|다큐멘터리|과학|역사|교육|자기계발|투자 교육|뉴스|제품 비교|인물|이야기|사례 분석|쇼츠|사용자 지정'
      )}
      <label>
        {l(...ui55.script.uiTarget)}
        <select
          value={durations.includes(s.target) ? s.target : ''}
          onChange={(e) => set({ target: +e.target.value })}
        >
          <option value="" disabled>
            {l(...ui55.common.uiCustom2)}
          </option>
          {durations.map((n) => (
            <option key={n} value={n}>
              {clock(n)}
            </option>
          ))}
        </select>
      </label>
      <div className="ai-row">
        <label>
          {l(...ui55.script.uiMin)}
          <input
            data-testid="writer-min"
            type="number"
            min="0"
            max="60"
            value={Math.floor(s.target / 60)}
            onChange={(e) => time(+e.target.value, s.target % 60)}
          />
        </label>
        <label>
          {l(...ui55.script.uiSec)}
          <input
            data-testid="writer-sec"
            type="number"
            min="0"
            max="59"
            value={s.target % 60}
            onChange={(e) => time(Math.floor(s.target / 60), +e.target.value)}
          />
        </label>
      </div>
      {choose(
        'style',
        'Style',
        '문체',
        style.options,
        '친근함|전문가|다큐멘터리|뉴스|교육|대화|차분함|감성|동기부여|분석|영화적|이야기|유머|사용자 지정'
      )}
      <label>
        {l(...ui55.common.uiLanguage)}
        <select value={s.language} onChange={(e) => set({ language: e.target.value === 'ko' ? 'ko' : 'en' })}>
          <option value="ko">한국어</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="stack">
        {l(...ui55.script.uiAiModelJSON)}
        <select
          data-testid="writer-model"
          value={model ? all.indexOf(model) : -1}
          onChange={(e) => set({ model: asRef(all[+e.target.value]) })}
        >
          <option disabled value={-1}>
            {l(...ui55.script.uiSelectModel)}
          </option>
          {all.map((m, i) => (
            <option key={i} value={i} disabled={modelLanguage(m.languages, s.language) === 'unsupported'}>
              {m.provider} · {m.name}
            </option>
          ))}
        </select>
      </label>
      {model && modelLanguage(model.languages, s.language) !== 'supported' && (
        <small role="status">
          {modelLanguage(model.languages, s.language) === 'unknown'
            ? l(
                'This model does not list its languages. Check the output before use.',
                '모델이 지원 언어를 공개하지 않았습니다. 사용 전 결과를 확인하세요.'
              )
            : l(
                'This model does not list the selected language. Choose another model.',
                '선택한 언어가 모델 지원 목록에 없습니다. 다른 모델을 선택하세요.'
              )}
        </small>
      )}
      <button aria-pressed={advanced} onClick={() => ui({ advanced: !advanced })}>
        {l(...ui55.common.uiAdvanced2)}
      </button>
      {(advanced || wizard) && (
        <>
          <details open>
            <summary>{l(...ui55.script.uiAudienceStructure)}</summary>
            {field('keyword', 'Keyword', '핵심어')}
            {field('keywords', 'Additional', '추가 키워드')}
            {field(
              'age',
              'Age',
              '연령대',
              labels('All|10–19|20–29|30–39|40–49|50–59|60+', '모두|10대|20대|30대|40대|50대|60대 이상')
            )}
            {field(
              'audience',
              'Audience',
              '시청자',
              labels(
                'General|Students|College|Job seekers|Employees|Self-employed|Midlife|Retirement|New investors|Tech|Experts|Certification',
                '일반|학생|대학생|취업 준비|직장인|자영업자|중장년|은퇴 준비|초보 투자|기술|전문가|자격증 준비'
              )
            )}
            {field(
              'level',
              'Knowledge',
              '지식 수준',
              labels('Beginner|Basic|Intermediate|Advanced|Expert', '초보|기초|중급|고급|전문가')
            )}
            {field(
              'tone',
              'Tone',
              '말투',
              s.language === 'en'
                ? [
                    'American English',
                    'British English',
                    'Documentary',
                    'Conversational',
                    'Educational',
                    'Children friendly',
                    'Polite',
                    'Calm',
                    'Professional',
                    'Broadcast',
                    'Lecture'
                  ]
                : [
                    '자연스러운 존댓말',
                    '차분한 설명체',
                    '전문 해설',
                    '친근한 대화체',
                    '방송체',
                    '다큐멘터리체',
                    '강의체'
                  ]
            )}
            {field('depth', 'Depth', '깊이')}
            {choose(
              'story',
              'Story',
              '구조',
              story.options,
              '문제 해결|도입 전개 결말|인과|시간순|문답|대조|역순|단계별|사례|다큐멘터리|성장|사용자 지정'
            )}
            <label>
              {l(...ui55.script.uiChapters0Auto)}
              <input
                type="number"
                min="0"
                max="30"
                value={s.count}
                onChange={(e) => set({ count: +e.target.value })}
              />
            </label>
            {field('items', 'Topics in order (,)', '챕터 주제 (,)')}
            {s.content === 'Ranking' && (
              <>
                {field(
                  'ranking',
                  'Order',
                  '순서',
                  labels('First|Last|By category|Unranked', '1위부터|마지막부터|분야별|무순위')
                )}
                {field(
                  'criterion',
                  'Criteria',
                  '기준',
                  labels(
                    'Income|Growth|Employment|Difficulty|Training|Workplace|Technology',
                    '소득|성장|취업|난이도|교육|환경|기술'
                  )
                )}
              </>
            )}
            {s.content === 'Shorts' && field('shorts', 'Shorts cues', '쇼츠 지시')}
            {field(
              'titleType',
              'Title type',
              '제목 유형',
              labels(
                'Information|Curiosity|Numbers|Ranking|Comparison|Solution|Story|Documentary|Education|Short',
                '정보|호기심|숫자|순위|비교|해결|이야기|다큐|교육|간결'
              )
            )}
            {field(
              'hookType',
              'Hook',
              '도입 유형',
              labels(
                'Question|Problem|Curiosity|Story|Compare|Data|Scenario|Learn|Rank',
                '질문|문제|호기심|이야기|비교|자료|가정|학습|순위'
              )
            )}
            <label>
              {l(...ui55.script.uiHookSeconds)}
              <input
                type="number"
                min="1"
                value={s.hookSeconds}
                onChange={(e) => set({ hookSeconds: +e.target.value })}
              />
            </label>
            {field('instructions', 'Instructions', '추가 지시', undefined, true)}
          </details>
          <details>
            <summary>{l(...ui55.script.uiDeliveryTiming)}</summary>
            {s.detail.map((v, i) => (
              <label key={i}>
                {
                  labels(
                    'Length|Expertise|Emotion|Warmth|Density|Metaphor|Examples|Questions|Emphasis|English',
                    '문장 길이|전문성|감정|친근함|밀도|비유|예시|질문|강조|영어'
                  )[i]
                }
                <input
                  type="range"
                  min={0}
                  max={5}
                  value={v}
                  onChange={(e) => set({ detail: s.detail.map((x, j) => (i === j ? +e.target.value : x)) })}
                />
                {v}
              </label>
            ))}
            {(['intro', 'summary', 'cta', 'headings', 'visuals', 'citations', 'unique'] as const).map(
              (k, i) => (
                <label key={k}>
                  {
                    labels(
                      'Introduction|Summary|Call to action|Headings|Visuals|Include sources|Avoid repetition',
                      '소개|요약|행동 요청|제목|화면 추천|출처 포함|반복 억제'
                    )[i]
                  }
                  <input type="checkbox" checked={s[k]} onChange={(e) => set({ [k]: e.target.checked })} />
                </label>
              )
            )}
            <label>
              {l(...ui55.common.uiPace)}
              <select value={speed.indexOf(s.speed)} onChange={(e) => set({ speed: speed[+e.target.value] })}>
                <option disabled value={-1}>
                  —
                </option>
                {speed.map((x, i) => (
                  <option key={x} value={i}>
                    {labels('Very slow|Slow|Normal|Fast|Very fast', '아주 느림|느림|보통|빠름|아주 빠름')[i]}
                  </option>
                ))}
              </select>
            </label>
            {(['speed', 'pause', 'gap', 'tolerance'] as const).map((k, i) => (
              <label key={k}>
                {
                  labels(
                    'Syllables/s|Pause (s)|Paragraph gap|Tolerance %',
                    '초당 음절|문장 휴지(초)|문단 간격|허용 오차 %'
                  )[i]
                }
                <input
                  type="number"
                  step=".05"
                  value={s[k]}
                  onChange={(e) => set({ [k]: +e.target.value })}
                />
              </label>
            ))}
            <label>
              {l(...ui55.common.uiAllocation)}
              <select
                value={s.distribution}
                onChange={(e) => set({ distribution: e.target.value as Settings['distribution'] })}
              >
                {['equal', 'weight', 'custom'].map((k, i) => (
                  <option key={k} value={k}>
                    {labels('Equal|Weighted|Proportional', '균등|중요도|현재 비율')[i]}
                  </option>
                ))}
              </select>
            </label>
          </details>
          <details open={wizard && b.draft.step === 4}>
            <summary>{l(...ui55.script.uiReferences)}</summary>
            {field('references', 'Selected text', '참고 본문', undefined, true)}
            <button onClick={() => safe(() => importFile(true))}>{l(...ui55.script.uiLoadText)}</button>
            {s.sources.map((x) => (
              <section key={x.id}>
                {(['title', 'location', 'date', 'note'] as const).map((k, i) => (
                  <label key={k}>
                    {labels('Source|URL / page|As of|Note', '자료명|주소·쪽|기준일|비고')[i]}
                    <input
                      value={x[k]}
                      onChange={(e) =>
                        set({ sources: s.sources.map((v) => (x === v ? { ...v, [k]: e.target.value } : v)) })
                      }
                    />
                  </label>
                ))}
                <button onClick={() => set({ sources: s.sources.filter((v) => v !== x) })}>
                  {l(...ui55.common.uiRemove)}
                </button>
              </section>
            ))}
            <button
              onClick={() =>
                set({ sources: [...s.sources, { id: uid(), title: '', date: '', location: '', note: '' }] })
              }
            >
              {l(...ui55.common.uiAddSource)}
            </button>
            {field('excluded', 'Excluded topics', '제외 주제')}
            {field('previous', 'Previous videos', '이전 영상', undefined, true)}
          </details>
          <details>
            <summary>{l(...ui55.script.uiChannelPresets)}</summary>
            {sampleProfiles.map((v, i) => (
              <button key={i} onClick={() => apply(v)}>
                {l(['Industry', 'Balanced growth', 'Future tech'][i], v.channel)}
              </button>
            ))}
            {field('channel', 'Channel', '채널')}
            {field('description', 'Description', '설명')}
            {field('identity', 'Identity', '정체성')}
            {field('subjects', 'Subjects', '주제')}
            {field('purpose', 'Purpose', '목적')}
            {field('opening', 'Opening', '시작')}
            {field('closing', 'Closing', '끝')}
            {field('avoid', 'Avoid (,)', '금지어 (,)')}
            {field('dictionary', 'Terms (A=B)', '용어 (A=B)')}
            {field('look', 'Visual style', '화면 스타일')}
            <input
              placeholder={l(...ui55.script.uiProfileName)}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <div className="ai-row">
              <button disabled={!name} onClick={() => safe(() => saveProfile('channel', name))}>
                {l(...ui55.script.uiSaveChannel)}
              </button>
              <button disabled={!name} onClick={() => safe(() => saveProfile('preset', name))}>
                {l(...ui55.common.uiSavePreset)}
              </button>
            </div>
            {b.profiles.map((p) => (
              <div key={p.id}>
                <button onClick={() => apply(p.settings)}>{p.name}</button>{' '}
                <button disabled={!name} onClick={() => safe(() => saveProfile(p.kind, name, p.id))}>
                  {l(...ui55.common.uiUpdate)}
                </button>
              </div>
            ))}
          </details>
          <details>
            <summary>{l(...ui55.script.uiAiOptions)}</summary>
            <Params o={options} change={(options) => draft({ options })} controls={model?.controls} />
          </details>
        </>
      )}
    </>
  )
}
