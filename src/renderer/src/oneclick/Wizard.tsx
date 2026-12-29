import { ui55 } from '../i18n/labels'
import { LocalDraft } from './Script'
import { useState } from 'react'
import { FileText, Images, Table, Video, Music, Plus } from 'lucide-react'
import { active, sequenceSettings } from '../../../shared/project'
import { inputs, modes, rates, switches, type Request } from '../../../shared/oneclick/model'
import { titles, korean } from '../../../shared/rhythm/profiles'
import { brands } from '../../../shared/graphics/catalog'
import { steps, stepsKo, types, typesKo, styles, stylesKo } from './labels'
import type { Studio } from './session'
const formats = [
  '1920×1080',
  '1080×1920',
  '1080×1080',
  '1080×1350',
  '2520×1080',
  '1280×720',
  '2560×1440',
  '3840×2160'
]
export function Wizard({ s }: { s: Studio }) {
  const { l, r, p, voices, settings: set, fail } = s
  const [step, next] = useState(-1)
  const simple = step === -1,
    view = (n: number) => simple || n === step
  const choose = (
    key: keyof Request,
    label: string,
    names: string[],
    values: readonly (string | number)[] = names.map((_, i) => i)
  ) => (
    <label>
      {label}
      <select
        data-testid={'oc-' + key}
        value={String(r[key])}
        onChange={(e) => {
          const v = values[e.target.selectedIndex],
            patch: Partial<Request> = { [key]: v }
          if (key === 'visualStyle' && typeof v === 'number')
            Object.assign(patch, {
              graphicStyle: [0, 2, 4, 3, 8, 7, 7, 5, 1, 9, 0][v],
              editingStyle: [0, 1, 2, 3, 12, 8, 8, 0, 10, 17, 19][v],
              cameraStyle: v % 6
            })
          if (key === 'contentType') {
            if (v === 1) patch.inputType = 'Ranking'
            if (v === 9) patch.inputType = 'Data'
            if (v === 11)
              Object.assign(patch, { width: 1080, height: 1920, targetDuration: 60, editingStyle: 18 })
          }
          if (key === 'inputType' && v === 'Existing') {
            const f = sequenceSettings(p),
              fps = f.frameRate.num / f.frameRate.den,
              a = active(p)
            Object.assign(patch, {
              topic: p.name,
              width: f.width,
              height: f.height,
              frameRate: rates.find((x) => Math.abs(Number(x) - fps) < 0.001) ?? '30',
              durationMode: 'Content',
              subtitles: a.captions ? 'Auto' : 'Off',
              narration: 'None'
            })
          }
          if (key === 'inputType' && v === 'Audio') patch.narration = 'Recorded'
          if (key === 'inputType' && v === 'Ranking' && active(p).ranking) {
            const a = active(p).ranking!
            Object.assign(patch, {
              topic: a.title,
              width: a.width,
              height: a.height,
              targetDuration: a.duration,
              subtitles: a.auto.includes('Subtitles') ? 'Auto' : 'Off',
              editingStyle: 16,
              sample: a.items.every((i) => i.source.status === 'Sample')
            })
          }
          set(patch)
        }}
      >
        {names.map((x, i) => (
          <option key={i} value={values[i]}>
            {x}
          </option>
        ))}
      </select>
    </label>
  )
  const field = (key: keyof Request, name: string, numeric = false) => (
    <label>
      {name}
      <input
        data-testid={'oc-' + key}
        type={numeric ? 'number' : 'text'}
        value={String(r[key])}
        onChange={(e) => set({ [key]: numeric ? Number(e.target.value) : e.target.value })}
      />
    </label>
  )
  const list = (en: string, ko: string) => l(en, ko).split('|')
  const audio = p.mediaAssets.filter((m) => m.type === 'audio'),
    audioChoice = (key: keyof Request, title: string) =>
      choose(
        key,
        title,
        [l(...ui55.common.uiNone), ...audio.map((m) => m.name)],
        ['', ...audio.map((m) => m.id)]
      )
  const format = r.width + '×' + r.height
  const assets = p.mediaAssets.filter((m) => m.type === 'image' || m.type === 'video')
  return (
    <>
      <div className="oc-row">
        <button className={simple ? 'on' : ''} onClick={() => next(-1)}>
          {l(...ui55.oneclick.uiSimple)}
        </button>
        <button className={!simple ? 'on' : ''} onClick={() => next(0)}>
          {l(...ui55.oneclick.uiAdvancedSettings)}
        </button>
        <span className="oc-grow" />
        {!simple && <span>{step + 1} / 10</span>}
      </div>
      {!simple && (
        <nav>
          {steps.map((x, i) => (
            <button key={x} className={i === step ? 'on' : ''} onClick={() => next(i)}>
              {i + 1} {l(x, stepsKo[i])}
            </button>
          ))}
        </nav>
      )}
      {view(1) && (
        <>
          <h2>{l(...ui55.oneclick.uiWhatVideoWouldYouLikeTo)}</h2>
          <textarea
            className="oc-hero"
            maxLength={500}
            data-testid="oc-topic"
            value={r.topic}
            onChange={(e) => set({ topic: e.target.value })}
            placeholder={l(...ui55.oneclick.uiDescribeYourTopicOrEnterA)}
          />
          <div className="oc-row">
            <button onClick={() => document.getElementById('oc-script')?.focus()}>
              <Plus />
              {l(...ui55.common.uiScript)}
            </button>
            <button onClick={() => s.attach().catch(fail)}>
              <FileText />
              {l(...ui55.oneclick.uiDocument)}
            </button>
            <button onClick={() => s.media('image').catch(fail)}>
              <Images />
              {l(...ui55.oneclick.uiImages)}
            </button>
            <button onClick={() => s.media('video').catch(fail)}>
              <Video />
              {l(...ui55.common.uiVideo)}
            </button>
            <button onClick={() => s.media('audio').catch(fail)}>
              <Music />
              {l(...ui55.common.uiAudio2)}
            </button>
            <button data-testid="oc-add-data" onClick={() => s.attach(true).catch(fail)}>
              <Table />
              {l(...ui55.oneclick.uiData)}
            </button>
          </div>
          <label>
            {l(...ui55.oneclick.uiScriptOriginalWordingRetained)}
            <textarea
              data-testid="oc-script"
              id="oc-script"
              maxLength={160000}
              rows={4}
              disabled={r.overrides.some((x) => x.locked)}
              value={r.script}
              placeholder={l(...ui55.oneclick.uiPasteYourScriptOrCreateAn)}
              onChange={(e) =>
                set({
                  script: e.target.value,
                  inputType: r.inputType === 'Topic' ? 'Script' : r.inputType,
                  overrides: []
                })
              }
            />
          </label>
          <LocalDraft s={s} />
          {r.data && (
            <label>
              {l(...ui55.oneclick.uiTableCSV)}
              <textarea rows={3} value={r.data} onChange={(e) => set({ data: e.target.value })} />
            </label>
          )}
          {(!simple || r.data || r.source) && (
            <div className="oc-grid">
              {field('source', l(...ui55.oneclick.uiSourceReferenceDate))}
              <label className="tick">
                <input
                  type="checkbox"
                  checked={r.sample}
                  onChange={(e) => set({ sample: e.target.checked })}
                />
                {l(...ui55.oneclick.uiFictionalData)}
              </label>
            </div>
          )}
          {!simple && (
            <>
              {field('title', l(...ui55.common.uiOutputName))}
              {field('targetAudience', l(...ui55.oneclick.uiAudience))}
              {field('channel', l(...ui55.common.uiChannel))}
              <label>
                {l(...ui55.oneclick.uiPointsToIncludeOnePerLine)}
                <textarea value={r.description} onChange={(e) => set({ description: e.target.value })} />
              </label>
            </>
          )}
        </>
      )}
      <div className="oc-grid">
        {view(0) && (
          <>
            {choose(
              'inputType',
              l(...ui55.oneclick.uiStartWith),
              list(
                inputs.join('|'),
                '주제|대본|문서|데이터|이미지|음성|기사|순위|발표 자료|스토리|현재 프로젝트|혼합'
              ),
              inputs
            )}
            {choose('contentType', l(...ui55.oneclick.uiVideoType), list(types, typesKo))}
            {choose('language', l(...ui55.common.uiLanguage), list('Korean|English', '한국어|영어'), [
              'ko',
              'en'
            ])}
          </>
        )}
        {view(2) && (
          <>
            <label>
              {l(...ui55.oneclick.uiDurationSeconds)}
              <input
                type="number"
                min="15"
                max="3600"
                list="oc-durations"
                data-testid="oc-duration"
                value={r.targetDuration}
                onChange={(e) => set({ targetDuration: Number(e.target.value) })}
              />
              <datalist id="oc-durations">
                {[30, 60, 180, 300, 480, 600, 900, 1200, 1800].map((t) => (
                  <option value={t} key={t} />
                ))}
              </datalist>
            </label>
            {!simple && (
              <>
                {choose(
                  'durationMode',
                  l(...ui55.oneclick.uiTiming),
                  list('Strict|Flexible|Content first', '정확히|허용 범위|내용 우선'),
                  ['Strict', 'Flexible', 'Content']
                )}
                {field('durationTolerance', l(...ui55.oneclick.uiToleranceS), true)}
              </>
            )}
          </>
        )}
        {view(3) && (
          <>
            <label>
              {l(...ui55.oneclick.uiAspectRatioSize)}
              <select
                data-testid="oc-format"
                value={format}
                onChange={(e) => {
                  const [width, height] = e.target.value.split('×').map(Number)
                  set({ width, height })
                }}
              >
                {[...new Set([...formats, format])].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            {!simple && (
              <>
                {field('width', l(...ui55.common.uiWidth), true)}
                {field('height', l(...ui55.common.uiHeight), true)}
                {choose('frameRate', 'FPS', [...rates], rates)}
              </>
            )}
          </>
        )}
        {view(4) && (
          <>
            {choose('visualStyle', l(...ui55.oneclick.uiVisualStyle), list(styles, stylesKo))}
            {!simple && (
              <>
                {choose(
                  'editingStyle',
                  l(...ui55.oneclick.uiEditingRhythm),
                  list(titles.join('|'), korean.join('|'))
                )}
                {choose(
                  'graphicStyle',
                  l(...ui55.oneclick.uiGraphicsKit),
                  brands.slice(0, 10).map((b) => l(b.name, b.channelName))
                )}
                {choose('cameraStyle', l(...ui55.oneclick.uiCameraSequence), [
                  '01',
                  '02',
                  '03',
                  '04',
                  '05',
                  '06'
                ])}
              </>
            )}
          </>
        )}
        {view(5) &&
          choose(
            'mediaStrategy',
            l(...ui55.oneclick.uiMediaStrategy),
            list(
              'Local + graphics|User media|No footage · graphics|Still images|Video|Data visualization',
              '로컬 자료와 그래픽|보유 자료|촬영 영상 없이 제작|사진|영상|데이터 시각화'
            ),
            ['Mixed', 'Library', 'Graphics', 'Images', 'Videos', 'Charts']
          )}
        {view(6) && (
          <>
            {choose(
              'narration',
              l(...ui55.oneclick.uiNarration),
              list('No narration|Local TTS|Existing recording', '없음|로컬 음성 합성|녹음 파일'),
              ['None', 'Local', 'Recorded']
            )}
            {r.narration === 'Local' && (
              <>
                {choose(
                  'voice',
                  l(...ui55.common.uiInstalledVoice),
                  [l(...ui55.oneclick.uiChooseVoice), ...voices.map((v) => v.voice + ' · ' + v.locale)],
                  ['', ...voices.map((v) => v.voice)]
                )}
                <label>
                  {l(...ui55.common.uiSpeed)} ×{r.speed}
                  <input
                    type="range"
                    min=".75"
                    max="1.5"
                    step=".01"
                    value={r.speed}
                    onChange={(e) => set({ speed: +e.target.value })}
                  />
                </label>
              </>
            )}
            {r.narration === 'Recorded' && audioChoice('recording', l(...ui55.oneclick.uiRecording))}
          </>
        )}
        {view(7) &&
          choose(
            'subtitles',
            l(...ui55.common.uiCaptions),
            list('Auto · script language|Bilingual|Off', '자동 · 대본 언어|이중 언어|끄기'),
            ['Auto', 'Bilingual', 'Off']
          )}
        {step === 8 && (
          <>
            {audioChoice('music', l(...ui55.common.uiMusic))}
            {audioChoice('sound', l(...ui55.oneclick.uiOpeningSound))}
            {audioChoice('ambience', l(...ui55.oneclick.uiAmbience))}
          </>
        )}
        {view(9) &&
          choose(
            'productionMode',
            l(...ui55.common.uiAutomation),
            list(
              'Planning only|Guided|Assisted|Semi automatic|Full automatic|Batch|Custom',
              '기획만|단계별|보조|반자동|전체 자동|일괄|맞춤'
            ),
            modes
          )}
        {step === 9 && (
          <>
            {choose(
              'encoder',
              l(...ui55.common.uiEncoder),
              ['CPU', l(...ui55.common.uiAuto), 'NVIDIA', 'AMD', 'Intel'],
              ['cpu', 'auto', 'nvenc', 'amf', 'qsv']
            )}
            {choose(
              'quality',
              l(...ui55.common.uiQuality),
              list('Draft|Preview|Standard|High|Maximum', '초안|미리보기|표준|고품질|최고'),
              [30, 25, 21, 18, 14]
            )}
            {field('budget', l(...ui55.oneclick.uiExternalBudgetLocalOnly), true)}
          </>
        )}
      </div>
      {view(7) && r.subtitles === 'Bilingual' && (
        <textarea
          rows={5}
          placeholder={l(...ui55.oneclick.uiOneTranslatedLinePerScene)}
          value={r.translation}
          onChange={(e) => set({ translation: e.target.value })}
        />
      )}
      {view(5) && assets.length > 0 && (
        <details open={assets.length < 7}>
          <summary>
            {l(...ui55.oneclick.uiProjectMedia)} · {r.assets.length} / {assets.length}
          </summary>
          <div className="oc-assets">
            {assets.map((a) => (
              <label className="tick" key={a.id}>
                <input
                  data-testid="oc-asset"
                  type="checkbox"
                  checked={r.assets.includes(a.id)}
                  onChange={(e) =>
                    set({
                      assets: e.target.checked ? [...r.assets, a.id] : r.assets.filter((id) => id !== a.id),
                      rights: false
                    })
                  }
                />
                {a.name}
              </label>
            ))}
          </div>
        </details>
      )}
      {view(9) && ['Custom', 'Assisted'].includes(r.productionMode) && (
        <div className="oc-row">
          {switches.map((k, i) => (
            <label className="tick" key={k}>
              <input
                type="checkbox"
                checked={r.auto.includes(k)}
                onChange={(e) =>
                  set({ auto: e.target.checked ? [...r.auto, k] : r.auto.filter((x) => x !== k) })
                }
              />
              {l(k, '카메라|그래픽|편집|자막|믹싱|자동 연결|이미지 문안'.split('|')[i])}
            </label>
          ))}
        </div>
      )}
      <label className="tick">
        <input
          data-testid="oc-rights"
          type="checkbox"
          checked={r.rights}
          onChange={(e) => set({ rights: e.target.checked })}
        />
        {l(...ui55.oneclick.uiIHavePermissionToUseThe)}
      </label>
      {view(9) && (
        <label className="tick">
          <input
            type="checkbox"
            checked={r.copyMedia}
            onChange={(e) => set({ copyMedia: e.target.checked })}
          />
          {l(...ui55.oneclick.uiIncludeCopiesOfLocalOriginals)}
        </label>
      )}
      {!simple && (
        <div className="oc-row">
          <button disabled={!step} onClick={() => next(step - 1)}>
            {l(...ui55.common.uiBack)}
          </button>
          <button disabled={step === 9} onClick={() => next(step + 1)}>
            {l(...ui55.common.uiNext)}
          </button>
        </div>
      )}
    </>
  )
}
