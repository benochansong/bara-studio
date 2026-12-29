import { ui55 } from '../i18n/labels'
import { layouts, platforms, type Options } from '../../../shared/shorts/schema'
import { profile } from '../../../shared/shorts/templates'
import { rates } from '../../../shared/oneclick/model'
import { metadata } from '../../../shared/shorts/report'
import type { Studio } from './session'
import { scoreNames } from './Source'
import { label } from '../oneclick/labels'
const codes: Record<string, [string, string]> = {
  settings: ['Check dimensions and numeric ranges', '해상도와 숫자 범위 확인'],
  rotation: ['Check video orientation', '영상 회전 확인'],
  vfr: ['Variable frame rate. Check cut times.', '가변 프레임레이트. 컷 시점 확인'],
  resolution: ['Review source resolution', '원본 해상도 확인'],
  mapping: ['Check source times', '원본 시점 확인'],
  load: ['Could not restore the session', '작업 복구 실패'],
  save: ['Could not save the session', '작업 저장 실패'],
  invalid: ['Check the title and source ranges', '제목과 원본 구간을 확인하세요'],
  none: [
    'No eligible candidates. Check duration, threshold and overlap.',
    '추천 후보가 없습니다. 길이, 점수와 중복을 확인하세요.'
  ],
  choose: ['Select candidates first', '후보를 먼저 선택하세요'],
  locked: ['Unlock retained candidates before changing source', '원본 변경 전 후보 잠금을 해제하세요'],
  quiz: [
    'Verify the question, choices, answer, explanation and source',
    '문제, 선택지, 정답, 해설과 출처를 확인하세요'
  ],
  baked: ['Check embedded text', '합성 자막 확인'],
  confidence: ['Check uncertain transcript', '저신뢰 전사 확인'],
  context: ['Check context or changed figures', '문맥과 변경된 수치 확인'],
  noText: ['No timed text', '시간 정보가 있는 문장 없음'],
  estimated: ['Estimated word timing', '단어 시점 추정'],
  lost: ['Uncertain tracking', '추적 불확실'],
  safe: ['Check safe area', '안전 영역 확인'],
  repeat: ['Repeated visual', '반복 화면'],
  tail: ['Review extra time', '추가 표시 시간 확인'],
  crop: ['Check subject crop', '피사체 잘림 확인'],
  remap: ['Check speed changes in the original', '원본 속도 변경 확인'],
  speech: ['No speech result. Check the local model.', '음성 결과 없음. 로컬 모델 확인'],
  silent: ['Check audio', '소리 확인'],
  reading: ['Check reading speed', '읽기 속도 확인'],
  fast: ['Rapid cuts', '빠른 전환'],
  lines: ['Check line count', '줄 수 확인'],
  range: ['Timed interval', '시간 구간'],
  complete: ['Complete phrase', '완결 문장'],
  change: ['Scene change', '장면 변화'],
  information: ['Key information', '핵심 정보'],
  sentence: ['Text available', '문장 있음'],
  stale: ['Source changed. Analyze again.', '원본이 변경되었습니다. 다시 분석하세요.'],
  duration: [
    'Check duration, source range and speech length',
    '시간 설정, 원본 구간과 음성 길이를 확인하세요'
  ]
}
export const message = (l: Studio['l'], x: string) => (codes[x] ? l(...codes[x]) : label(l, x))
export function Inspector({ s }: { s: Studio }) {
  const { l, c, v, look: o, visual: set, p, preview } = s
  const number = (key: keyof Options, name: string, min: number, max: number, step = 1) => (
    <label>
      {name}
      <input
        data-testid={'ss-' + (key === 'hook' ? 'hookStyle' : key)}
        value={Number(o[key])}
        type="number"
        min={min}
        max={max}
        step={step}
        onChange={(e) => set({ [key]: +e.target.value })}
      />
    </label>
  )
  const choice = (key: keyof Options, name: string, en: string, ko: string) => (
    <label>
      {name}
      <select
        data-testid={'ss-' + key}
        value={Number(o[key])}
        onChange={(e) => set({ [key]: +e.target.value })}
      >
        {l(en, ko)
          .split('|')
          .map((v, i) => (
            <option value={i} key={i}>
              {v}
            </option>
          ))}
      </select>
    </label>
  )
  const region = o.regions[0]
  const patch = (x: Partial<Options['regions'][number]>) =>
    set({ regions: [{ ...region, ...x }, ...o.regions.slice(1)] })
  const meta = preview?.q && metadata(preview.q)
  return (
    <fieldset className="ss-stack" disabled={!!s.busy}>
      <strong>{l(...ui55.shorts.ui03Inspector)}</strong>
      {c && (
        <>
          <small>
            {(c.options ?? s.o).duration}s · {(c.options ?? s.o).width} × {(c.options ?? s.o).height}
          </small>
          <label>
            <input type="checkbox" checked={s.single} onChange={(e) => s.individual(e.target.checked)} />
            {l(...ui55.shorts.uiStyleThisCandidateOnly)}
          </label>
          <fieldset className="ss-stack" disabled={c.locked}>
            {(['title', 'hook', 'closing', 'description', 'keywords'] as const).map((k, i) => (
              <label key={k}>
                {l(
                  ['Title', 'Hook', 'Ending', 'Description', 'Keywords'][i],
                  ['제목', '도입', '마무리', '설명', '키워드'][i]
                )}
                <input
                  data-testid={'ss-' + k}
                  value={k === 'keywords' ? c.keywords.join(',') : c[k]}
                  maxLength={k === 'description' ? 4000 : 500}
                  onChange={(e) =>
                    s.edit(c, {
                      [k]: k === 'keywords' ? e.target.value.split(',').slice(0, 32) : e.target.value
                    })
                  }
                />
              </label>
            ))}
            <details>
              <summary>
                {l(...ui55.shorts.uiSegmentsCaptions)} · {c.segments.length}
              </summary>
              {c.segments.map((x, i) => (
                <div key={i}>
                  <small>
                    {x.from} — {x.to} · {x.title}
                  </small>
                  {x.kind === 'Source' && (
                    <div className="ss-two">
                      {(['from', 'to'] as const).map((k) => (
                        <input
                          key={k}
                          aria-label={
                            k === 'from' ? l(...ui55.shorts.uiInFrame) : l(...ui55.shorts.uiOutFrame)
                          }
                          disabled={x.locked}
                          type="number"
                          min={0}
                          max={v.request.sourceFrames}
                          value={x[k]}
                          onChange={(e) =>
                            s.edit(c, {
                              segments: c.segments.map((v, j) =>
                                i === j ? { ...v, [k]: +e.target.value } : v
                              )
                            })
                          }
                        />
                      ))}
                    </div>
                  )}
                  <textarea
                    disabled={x.locked}
                    value={x.caption}
                    onChange={(e) =>
                      s.edit(c, {
                        segments: c.segments.map((v, j) => (i === j ? { ...v, caption: e.target.value } : v))
                      })
                    }
                  />
                </div>
              ))}
            </details>
          </fieldset>
          <details>
            <summary>
              {l(...ui55.shorts.uiScoreMetadata)} · {c.score}
            </summary>
            {scoreNames(l).map((n, i) => (
              <label key={i}>
                {n}
                <meter min="0" max="100" value={c.scores[i]} />
                {c.scores[i]}
              </label>
            ))}
            <p>
              {c.reasons
                .map((x) => (x === 'ranking' ? l(...ui55.common.uiRanking) : message(l, x)))
                .join(' · ')}
            </p>
            {meta && (
              <p>
                {meta.titles.join(' / ')}
                <br />
                {meta.hashtags.join(' ')}
              </p>
            )}
          </details>
        </>
      )}
      <details open>
        <summary>{l(...ui55.shorts.uiReframeTracking)}</summary>
        <select
          data-testid="ss-layout"
          value={o.layout}
          onChange={(e) => set({ layout: e.target.value as Options['layout'] })}
        >
          {layouts.map((x, i) => (
            <option key={x} value={x}>
              {l(
                x,
                '자동|전체 맞춤|중앙|피사체|얼굴 지정|화자 지정|그룹|이동|확대|화면 분할|작은 화면|수동|그래픽'.split(
                  '|'
                )[i]
              )}
            </option>
          ))}
        </select>
        <div className="ss-two">
          {number('focusX', 'X', 0, 1, 0.01)}
          {number('focusY', 'Y', 0, 1, 0.01)}
          {number('zoom', l(...ui55.common.uiZoom), 1, 3, 0.05)}
          {number('ratio', l(...ui55.common.uiSplit), 0.15, 0.85, 0.05)}
        </div>
        <label>
          <input
            type="checkbox"
            checked={o.suspectBurn}
            onChange={(e) => set({ suspectBurn: e.target.checked })}
          />
          {l(...ui55.shorts.uiProtectBakedTextInAuto)}
        </label>
        <details>
          <summary>{l(...ui55.shorts.uiSubjectRegionMotion)}</summary>
          <small>{l(...ui55.shorts.uiReanalyzeToTrackAPatchNo)}</small>
          {region ? (
            <>
              {(['x', 'y', 'w', 'h'] as const).map((k) => (
                <label key={k}>
                  {k}
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={region[k]}
                    onChange={(e) => patch({ [k]: +e.target.value })}
                  />
                </label>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={region.locked}
                  onChange={(e) => patch({ locked: e.target.checked })}
                />
                {l(...ui55.shorts.uiLockCenter)}
              </label>
              <button onClick={() => set({ regions: o.regions.slice(1) })}>
                {l(...ui55.shorts.uiRemoveRegion)}
              </button>
            </>
          ) : null}
          <button
            disabled={o.regions.length >= 12}
            onClick={() =>
              set({
                regions: [
                  {
                    kind: o.layout === 'Face' ? 'Face' : o.layout === 'Speaker' ? 'Speaker' : 'Object',
                    x: o.focusX,
                    y: o.focusY,
                    w: 0.15,
                    h: 0.18,
                    locked: false,
                    priority: 5
                  },
                  ...o.regions
                ]
              })
            }
          >
            {l(...ui55.shorts.uiAddRegion)} · {o.regions.length}
          </button>
          {number('strength', l(...ui55.common.uiStrength), 0, 1, 0.05)}
          {number('smooth', l(...ui55.shorts.uiSmoothing), 0, 1, 0.05)}
          {number('speed', l(...ui55.shorts.uiMaxSpeed), 0, 1, 0.05)}
          {number('dead', l(...ui55.shorts.uiDeadZone), 0, 1, 0.01)}
          {number('ahead', l(...ui55.shorts.uiLookAhead), 0, 60)}
          {number('hold', l(...ui55.common.uiHold), 0, 120)}
        </details>
      </details>
      <details>
        <summary>{l(...ui55.shorts.uiCaptionsGraphicsMotion)}</summary>
        {choice(
          'style',
          l(...ui55.common.uiBrand),
          'Professional|Documentary|Economy|Career|Technology|Education|Motivational|Emotional|Dynamic|Minimal|Custom',
          '전문|다큐멘터리|경제|직업|기술|교육|동기 부여|감성|역동적|간결|사용자 지정'
        )}
        {choice(
          'caption',
          l(...ui55.common.uiStyle),
          'Off|Simple|Bold|Headline|Current word|Karaoke|Keywords|Pop|Focus|Box|Dialogue|Outline|Report|Clean|Lecture|Quiz|Data|Ranking|Quote|Calm|Custom',
          '끄기|간단|굵게|헤드라인|현재 단어|노래방|키워드|팝|집중|박스|대화|윤곽|보고|깔끔|강의|퀴즈|데이터|순위|명언|차분|사용자'
        )}
        {number('fontSize', l(...ui55.shorts.uiFontSize), 22, 120)}
        {number('captionY', l(...ui55.shorts.uiCaptionY), 0, 1, 0.01)}
        {number('graphicY', l(...ui55.shorts.uiGraphicY), 0, 1, 0.01)}
        <label>
          {l(...ui55.common.uiAccent)}
          <input type="color" value={o.accent} onChange={(e) => set({ accent: e.target.value })} />
        </label>
        {number('hook', l(...ui55.shorts.uiHookPreset), 0, 14)}
        {number('end', l(...ui55.shorts.uiEndPreset), 0, 9)}
        {number('pace', l(...ui55.shorts.uiEditingPace), 0, 5)}
        {number('camera', l(...ui55.shorts.uiCamera13Static), 0, 13)}
      </details>
      <details>
        <summary>{l(...ui55.common.uiAudio)}</summary>
        <select value={o.audio} onChange={(e) => set({ audio: e.target.value as Options['audio'] })}>
          {['Original', 'Silent', 'Local'].map((k, i) => (
            <option key={k} value={k}>
              {l(k, ['원본', '원음 끄기', '로컬 음성'][i])}
            </option>
          ))}
        </select>
        {o.audio === 'Local' && (
          <>
            <select value={o.voice} onChange={(e) => set({ voice: e.target.value })}>
              <option value="">{l(...ui55.common.uiInstalledVoice)}</option>
              {s.voices.map((x) => (
                <option key={x.voice}>{x.voice}</option>
              ))}
            </select>
            <small>{l(...ui55.shorts.uiSpeechGeneratedOnCreationPreviewUses)}</small>
          </>
        )}
        {number('gain', l(...ui55.shorts.uiGainDB), -60, 12)}
        <select value={o.music} onChange={(e) => set({ music: e.target.value })}>
          <option value="">{l(...ui55.shorts.uiNoBackgroundTrack)}</option>
          {p.mediaAssets
            .filter((m) => m.type === 'audio')
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </select>
      </details>
      <details open data-export="">
        <summary>{l(...ui55.shorts.uiExportSettings)}</summary>
        <select
          value={o.platform}
          onChange={(e) => {
            const { platform, width, height, safe } = profile(e.target.value as Options['platform'])
            set({ platform, width, height, safe })
          }}
        >
          {platforms.map((x, i) => (
            <option key={x} value={x}>
              {l(
                x,
                [
                  'YouTube Shorts',
                  'Instagram Reels',
                  'TikTok',
                  '세로 HD',
                  '세로 4K',
                  '정사각형',
                  '세로 4:5',
                  '사용자 지정'
                ][i]
              )}
            </option>
          ))}
        </select>
        <div className="ss-two">
          {number('width', l(...ui55.common.uiWidth), 240, 4096, 2)}
          {number('height', l(...ui55.common.uiHeight), 240, 4096, 2)}
        </div>
        <label>
          FPS
          <select value={o.fps} onChange={(e) => set({ fps: e.target.value as Options['fps'] })}>
            {rates.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          {l(...ui55.shorts.uiContentLanguage)}
          <select
            value={o.language}
            onChange={(e) => set({ language: e.target.value as Options['language'] })}
          >
            <option value="en">English</option>
            <option value="ko">한국어</option>
          </select>
        </label>
        {number('quality', 'CRF', 14, 32)}
        <label>
          {l(...ui55.common.uiPrefix)}
          <input value={o.prefix} maxLength={80} onChange={(e) => set({ prefix: e.target.value })} />
        </label>
        <label>
          {l(...ui55.shorts.uiSuffix)}
          <input value={o.suffix} maxLength={80} onChange={(e) => set({ suffix: e.target.value })} />
        </label>
        <label>
          <input type="checkbox" checked={o.copy} onChange={(e) => set({ copy: e.target.checked })} />
          {l(...ui55.shorts.uiCopyAuthorizedMedia)}
        </label>
        {o.safe.map((x, i) => (
          <label key={i}>
            {l(...ui55.shorts.uiSafeMargin)} ·{' '}
            {l(['Left', 'Top', 'Right', 'Bottom'][i], ['왼쪽', '상단', '오른쪽', '하단'][i])}
            <input
              type="number"
              min={0}
              max={0.5}
              step={0.01}
              value={x}
              onChange={(e) => {
                const safe: [number, number, number, number] = [...o.safe]
                safe[i] = +e.target.value
                set({ safe })
              }}
            />
          </label>
        ))}
      </details>
      {v.jobs.length > 0 && <small>{l(...ui55.shorts.uiRenderingRestartsFromThePausedItem)}</small>}
    </fieldset>
  )
}
