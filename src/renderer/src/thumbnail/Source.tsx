import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'

import { context } from '../../../shared/thumbnail/context'
import { copy, profiles, templates, backgroundPrompt, layouts } from '../../../shared/thumbnail/catalog'
import {
  type Brand,
  type Doc,
  type Source as Input,
  make,
  source,
  sizes,
  modes,
  uid
} from '../../../shared/thumbnail/model'
import { colorize, edit } from '../../../shared/thumbnail/editing'
import { place, compose } from '../../../shared/thumbnail/compose'
import { program } from '../preview/transport'
import { openAI } from '../ai/state'
import { ui, init, set } from '../imageGen/state'
import { word } from './words'
import { type Studio } from './session'
export function Source({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { d, l, p, b, field, layer, video: v, sampling: q, asset: a } = s,
    t = d.source
  const [seconds, time] = useState(0)
  const raw = (n: number) => s.load({ op: 'frame', id: s.vid, seconds: n })
  const scan = (marks: number[] = []) => s.load({ op: 'scan', id: s.vid, scan: { ...q, marks } })
  return (
    <>
      <button className="wide" data-testid="th-pick" onClick={() => s.load({ op: 'pick' })}>
        ＋ {l(...ui55.thumbnail.uiImportImagesOrVideos)}
      </button>
      <select
        data-testid="th-media"
        value=""
        onChange={(e) => s.load({ op: 'asset', id: e.target.value, job: false })}
      >
        <option value="" disabled>
          {l(...ui55.common.uiMediaLibrary)}
        </option>
        {p.mediaAssets
          .filter((a) => ['image', 'video'].includes(a.type))
          .map((a) => (
            <option key={a.id} value={a.id}>
              {p.canvasLinks?.find((v) => v.current.assetId === a.id)?.role.startsWith('thumbnail')
                ? 'BARA CANVAS · '
                : ''}
              {a.name}
            </option>
          ))}
      </select>
      <div className="row">
        <button onClick={() => s.timeline()}>{l(...ui55.thumbnail.uiMonitor)}</button>
        <button onClick={() => s.timeline(true)}>{l(...ui55.thumbnail.uiRawFrame)}</button>
        <button onClick={() => field(context(p))}>{l(...ui55.thumbnail.uiSync)}</button>
      </div>
      {!!s.videos.length && (
        <select
          value={s.vid}
          onChange={(e) => {
            s.pick(e.target.value)
            s.results([])
          }}
        >
          {s.videos.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      )}
      {v && (
        <>
          <p>
            {v.width} × {v.height} · {v.duration.toFixed(2)}s · {v.fps.toFixed(2)} fps
          </p>
          <div className="row">
            <input
              type="number"
              step=".1"
              min={0}
              max={v.duration}
              value={seconds}
              onChange={(e) => time(+e.target.value)}
            />
            <button onClick={() => raw(seconds)}>{l(...ui55.thumbnail.uiExtractAtTime)}</button>
          </div>
          <details>
            <summary>{l(...ui55.thumbnail.uiRangeAnalysis)}</summary>
            {(['start', 'end', 'count', 'interval', 'minimum', 'space', 'diversity'] as const).map(
              (key, i) => (
                <label key={key}>
                  {l(
                    ['In', 'Out', 'Best N', 'Step (s)', 'Sharpness', 'Text space', 'Diversity'][i],
                    ['시작', '끝', '추천 개수', '간격(초)', '최소 선명도', '문구 공간', '다양성'][i]
                  )}
                  <input
                    type="number"
                    min={0}
                    step={i >= 5 ? 0.1 : 1}
                    max={i >= 5 ? 1 : i === 2 ? 40 : undefined}
                    value={q[key] ?? v.duration}
                    onChange={(e) => s.sample({ ...q, [key]: +e.target.value })}
                  />
                </label>
              )
            )}
            <button disabled={!v.chapters.length} onClick={() => scan(v.chapters)}>
              {l(...ui55.common.uiChapters)}
            </button>
            <button
              disabled={!t.frames.length}
              onClick={() => scan(t.frames.slice(0, 120).map((f) => f / v.fps))}
            >
              {l(...ui55.thumbnail.uiSceneMarkers)}
            </button>
          </details>
          <button data-testid="th-scan" className="wide blue" onClick={() => scan()}>
            {l(...ui55.thumbnail.uiFindBestFrames)} · {q.count}
          </button>
          <div className="th-tiles">
            {s.options.map((o, i) => (
              <button
                key={i}
                data-testid="th-option"
                onClick={() => raw(o.seconds)}
                title={
                  l(...ui55.thumbnail.uiSharpnessContrastExposure) +
                  ' · ' +
                  [o.sharpness, o.contrast, o.exposure].join(' / ')
                }
              >
                <img alt={uiText55('aPreview')} src={o.preview} />
                {o.seconds.toFixed(3)}s · {o.score}/100
                <br />
                {l(...ui55.common.uiText2)} {word(l, o.space)}
              </button>
            ))}
          </div>
        </>
      )}
      {b.assets.length > 0 && (
        <>
          <h4>
            {l(...ui55.thumbnail.uiAssets)} · {b.assets.length}
          </h4>
          <div className="th-tiles">
            {b.assets.map((x) => (
              <button key={x.id} aria-pressed={a === x} title={x.name} onClick={() => s.choose(x.id)}>
                {x.preview ? (
                  <img alt={uiText55('aPreview')} src={x.preview} />
                ) : (
                  <span>{l(...ui55.thumbnail.uiRelink)}</span>
                )}
                {x.width} × {x.height}
              </button>
            ))}
          </div>
          {a && (
            <>
              <p>
                {a.name} {a.seconds?.toFixed(4)}
              </p>
              <div className="row">
                <button onClick={() => s.add(make('image', { ...place(a), w: 0.6, h: 0.6 }))}>
                  {l(...ui55.thumbnail.uiInsert)}
                </button>
                <button disabled={!layer} onClick={() => s.modify({ asset: a.id, bounds: a.bounds })}>
                  {l(...ui55.common.uiReplace)}
                </button>
                {a.frame !== undefined && (
                  <button
                    onClick={() => {
                      time(a.seconds ?? 0)
                      if (a.origin === 'timeline') program.seek(a.frame!)
                    }}
                  >
                    {l(...ui55.thumbnail.uiLocate)}
                  </button>
                )}
              </div>
            </>
          )}
          <label>
            <input
              data-testid="th-rights"
              type="checkbox"
              checked={b.assets.every((a) => a.permission === 'local')}
              onChange={(e) =>
                s.change({
                  ...edit(b, { ...d, source: { ...t, rights: e.target.checked } }),
                  assets: b.assets.map((a) => ({
                    ...a,
                    permission:
                      a.permission === 'restricted' ? 'restricted' : e.target.checked ? 'local' : 'review'
                  }))
                })
              }
            />
            {l(...ui55.thumbnail.uiRightsConfirmedEmbedAllPermittedImages)}
          </label>
        </>
      )}
    </>
  )
}
function Presets({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { l, d, b } = s
  return (
    <>
      <select
        value={d.mode}
        onChange={(e) => {
          const mode = e.target.value as Doc['mode']
          const id =
            (
              { Ranking: 3, Data: 11, Education: 43, Emotional: 61, Documentary: 51, Shorts: 92 } as Record<
                string,
                number
              >
            )[mode] || 0
          s.patch({
            mode,
            templateId: id,
            ...(mode === 'Shorts' ? { width: 1080, height: 1920, source: { ...d.source, short: true } } : {})
          })
          if (mode === 'Batch' || mode === 'Template') s.go(mode === 'Batch' ? 'Batch' : 'Templates')
        }}
      >
        {modes.map((v) => (
          <option key={v} value={v}>
            {word(l, v)}
          </option>
        ))}
      </select>
      <select
        value={d.width + '×' + d.height}
        onChange={(e) => {
          const [width, height] = e.target.value.split('×').map(Number)
          s.patch({ width, height, source: { ...d.source, short: height > width } })
        }}
      >
        {sizes.map((v) => (
          <option key={v.join('×')}>{v.join('×')}</option>
        ))}
      </select>
      <div className="row">
        {(['width', 'height'] as const).map((k) => (
          <input
            key={k}
            type="number"
            min={64}
            max={8192}
            defaultValue={d[k]}
            onBlur={(e) => s.patch({ [k]: +e.target.value })}
          />
        ))}
        <input
          type="color"
          value={d.background || '#000000'}
          onChange={(e) => s.patch({ background: e.target.value }, 'bg')}
        />
        <button aria-label={uiText55('aTransparent')} onClick={() => s.patch({ background: null })}>
          α
        </button>
      </div>
      <select value={s.layout} onChange={(e) => s.position(+e.target.value)}>
        <option value={-1}>{l(...ui55.thumbnail.uiAutoLayout)}</option>
        {layouts.map((v, i) => (
          <option key={v} value={i}>
            {word(l, v)}
          </option>
        ))}
      </select>
      <label>
        <input type="checkbox" checked={d.protected} onChange={() => s.patch({ protected: !d.protected })} />
        {l(...ui55.thumbnail.uiProtectInBatch)}
      </label>
      {b.documents.length > 1 && (
        <button
          onClick={() =>
            s.change({
              ...b,
              documents: b.documents.filter((x) => x !== d),
              active: b.documents.find((x) => x !== d)!.id,
              selected: b.selected.filter((x) => x !== d.id)
            })
          }
        >
          {l(...ui55.thumbnail.uiRemoveDesign)}
        </button>
      )}
    </>
  )
}
export function Design({ s, close }: { s: Studio; close: () => void }) {
  const { l, d, field } = s,
    t = d.source
  const [side, sideTo] = useState('right'),
    [scene, style] = useState(0),
    [details, change] = useState(''),
    [neg, exclude] = useState('text, letters, numbers, logo, watermark, captions, typography')
  const sets = [
    'Cinematic environment',
    'Industrial factory',
    'Construction site',
    'Modern office',
    'Data center',
    'Technology background',
    'Futuristic city',
    'Economic chart background',
    'Stock market concept',
    'Science laboratory',
    'AI technology',
    'Space industry',
    'Nature landscape',
    'Warm room',
    'Oil painting landscape',
    'Emotional illustration',
    'Abstract gradient',
    'Dark professional',
    'Bright minimal',
    'Custom'
  ]
  const ko =
    '영화풍 환경|산업 공장|공사 현장|현대식 사무실|데이터센터|기술 배경|미래 도시|경제 차트|주식 시장|과학 실험실|인공지능|우주 산업|자연 풍경|따뜻한 방|유화 풍경|감성 일러스트|추상 색상|어두운 전문 디자인|밝은 미니멀|직접 작성'.split(
      '|'
    )
  const prompt = {
    ...backgroundPrompt(
      t,
      [scene === 19 ? '' : sets[scene], t.description, details, d.brand.background, d.brand.accent].join(' '),
      side
    ),
    negative: neg
  }
  return (
    <>
      <Presets s={s} />
      <button data-testid="th-layout" className="wide" onClick={() => s.variations(1, true)}>
        {l(...ui55.thumbnail.uiApplyLayout)}
      </button>
      {(
        [
          'series',
          'channel',
          'description',
          'script',
          'keywords',
          'numbers',
          'ranking',
          'references'
        ] as const
      ).map((k, i) => (
        <label key={k}>
          {l(
            ['Badge', 'Channel', 'Description', 'Script', 'Keywords', 'Numbers', 'Ranks', 'Sources'][i],
            ['배지', '채널', '설명', '대본', '키워드', '수치', '순위', '출처'][i]
          )}
          <textarea
            value={Array.isArray(t[k]) ? (t[k] as string[]).join('\n') : t[k]}
            onChange={(e) => field({ [k]: i >= 4 ? e.target.value.split('\n') : e.target.value })}
          />
        </label>
      ))}
      <label>
        <input type="checkbox" checked={t.hideWinner} onChange={() => field({ hideWinner: !t.hideWinner })} />
        {l(...ui55.thumbnail.uiHideWinner)}
      </label>
      <h4>{l(...ui55.thumbnail.uiCopyIdeasVerifySource)}</h4>
      {copy(t).map((c, i) => (
        <button
          className="wide"
          key={i}
          onClick={() =>
            s.layer?.type === 'text' ? s.modify({ text: c.main }) : s.variations(1, true, c.main)
          }
        >
          {c.main}
        </button>
      ))}
      <h4>{l(...ui55.thumbnail.uiAiBackground)}</h4>
      <select value={scene} onChange={(e) => style(+e.target.value)}>
        {sets.map((name, i) => (
          <option key={name} value={i}>
            {l(name, ko[i])}
          </option>
        ))}
      </select>
      <select value={side} onChange={(e) => sideTo(e.target.value)}>
        <option value="right">{l(...ui55.thumbnail.uiSubjectRight)}</option>
        <option value="left">{l(...ui55.thumbnail.uiSubjectLeft)}</option>
      </select>
      <textarea
        value={details}
        placeholder={l(...ui55.thumbnail.uiAdditionalPrompt)}
        onChange={(e) => change(e.target.value)}
      />
      <label>
        {l(...ui55.thumbnail.uiNegative)}
        <textarea value={neg} onChange={(e) => exclude(e.target.value)} />
      </label>
      <p>{prompt.prompt}</p>
      <button
        disabled={ui.getState().busy}
        onClick={() =>
          s.save(true, () => {
            init()
            set({ ...prompt, tab: 'Generate', shot: '', ref: '', parent: '', mask: undefined })
            close()
            openAI('imageGen')
          })
        }
      >
        {l(...ui55.thumbnail.uiSaveDraftReviewInImageStudio)}
      </button>
    </>
  )
}
export function Library({ s }: { s: Studio }) {
  const { b, d, l } = s
  const [fav, filter] = useState(false)
  return (
    <>
      <input
        placeholder={l(...ui55.thumbnail.uiSearch100Templates)}
        value={s.query}
        onChange={(e) => s.search(e.target.value)}
      />
      <button aria-pressed={fav} onClick={() => filter(!fav)}>
        ★ {l(...ui55.common.uiFavorites)}
      </button>
      {templates
        .filter(
          (v) =>
            (v.name + v.ko).toLowerCase().includes(s.query.toLowerCase()) &&
            (!fav || b.favorites.includes(v.id))
        )
        .map((t) => (
          <div key={t.id} className="row">
            <button
              aria-pressed={d.templateId === t.id}
              className="grow"
              title={word(l, layouts[t.layout]) + ' · ' + t.ratio}
              onClick={() => {
                const v = t.category === 9,
                  base = {
                    ...d,
                    templateId: t.id,
                    width: v ? 1080 : 1920,
                    height: v ? 1920 : 1080,
                    source: { ...d.source, short: v }
                  }
                const result = compose(base, s.asset ? [s.asset] : [], 0, t.id, s.bind)
                s.patch({ ...result, id: d.id })
                s.select([])
              }}
            >
              <i style={{ color: t.profile.accent }}>▰</i> {t.id} {l(t.name, t.ko)}
            </button>
            <button
              onClick={() =>
                s.change({
                  ...b,
                  favorites: b.favorites.includes(t.id)
                    ? b.favorites.filter((x) => x !== t.id)
                    : [...b.favorites, t.id]
                })
              }
            >
              {b.favorites.includes(t.id) ? '★' : '☆'}
            </button>
          </div>
        ))}
    </>
  )
}
export function BrandPanel({ s }: { s: Studio }) {
  const { b, d, l } = s,
    t = d.brand
  function apply(v: Brand) {
    s.patch(colorize(d, v))
    s.brand(true)
  }
  return (
    <>
      <select
        value={t.id}
        onChange={(e) => apply([...profiles, ...b.brands].find((v) => v.id === e.target.value)!)}
      >
        {[...profiles, ...b.brands].map((v, i) => (
          <option key={i} value={v.id}>
            {l(v.name, v.channelName || v.name)}
          </option>
        ))}
      </select>
      <label>
        <input type="checkbox" checked={s.bind} onChange={() => s.brand(!s.bind)} />
        {l(...ui55.thumbnail.uiUseThisBrand)}
      </label>
      <label>
        <input type="checkbox" checked={t.locked} onChange={() => apply({ ...t, locked: !t.locked })} />
        {l(...ui55.thumbnail.uiLockBrandLayout)}
      </label>
      {(
        [
          'name',
          'channelName',
          'font',
          'secondaryFont',
          'numberFont',
          'primary',
          'text',
          'background',
          'accent'
        ] as const
      ).map((k, i) => (
        <label key={k}>
          {l(
            k,
            ['이름', '채널명', '글꼴', '보조 글꼴', '숫자 글꼴', '기본색', '문자색', '배경색', '강조색'][i]
          )}
          <input
            type={i > 4 ? 'color' : 'text'}
            list={i >= 2 && i <= 4 ? 'th-fonts' : undefined}
            value={t[k]}
            onChange={(e) => apply({ ...t, [k]: e.target.value })}
          />
        </label>
      ))}
      <button
        disabled={!s.asset}
        onClick={() => {
          apply({ ...t, logo: s.asset?.id })
        }}
      >
        {l(...ui55.thumbnail.uiUseSelectedImageAsLogo)}
      </button>
      <button onClick={() => s.change({ ...b, brands: [...b.brands, { ...t, id: uid() }] })}>
        {l(...ui55.thumbnail.uiSaveCopy)}
      </button>
      <button onClick={() => s.load({ op: 'brandIn' })}>{l(...ui55.common.uiImport)}</button>
      <button onClick={() => s.load({ op: 'brandOut', value: t })}>{l(...ui55.common.uiExport)}</button>
      <button
        onClick={() =>
          s.change({ ...b, documents: b.documents.map((v) => (v.protected ? v : colorize(v, t))) })
        }
      >
        {l(...ui55.thumbnail.uiApplyToAll)}
      </button>
    </>
  )
}
export function Batch({ s }: { s: Studio }) {
  const { l, b, d } = s
  const [auto, setAuto] = useState(false)
  const inputs: Input[] = s.titles
    .split('\n')
    .filter(Boolean)
    .map((x) =>
      source.parse({
        title: x.split(',')[0].slice(0, 500),
        series: x.split(',')[1]?.slice(0, 500),
        short: d.height > d.width
      })
    )
  return (
    <>
      <textarea
        rows={5}
        placeholder={l(...ui55.thumbnail.uiTitleBadgeOnePerLine)}
        value={s.titles}
        onChange={(e) => s.write(e.target.value)}
      />
      <button onClick={() => s.load({ op: 'project' })}>{l(...ui55.thumbnail.uiLoadProjects)}</button>
      <label>
        <input type="checkbox" checked={auto} onChange={() => setAuto(!auto)} />
        {l(...ui55.thumbnail.uiAutoExportPassedDesigns)}
      </label>
      <button
        className="blue wide"
        onClick={() => s.run('Batch', () => s.generate([], inputs.concat(s.sources), s.videos, auto))}
      >
        {l(...ui55.thumbnail.uiGenerateAll)} ·{' '}
        {(inputs.length + s.sources.length + s.videos.length) * s.count}
      </button>
      <button
        onClick={() =>
          s.change({
            ...b,
            documents: b.documents.map((v) =>
              v.protected
                ? v
                : {
                    ...compose(
                      v,
                      b.assets.filter((a) => a.id === v.sourceMediaId),
                      0,
                      d.templateId || undefined,
                      s.bind
                    ),
                    id: v.id,
                    variant: v.variant
                  }
            )
          })
        }
      >
        {l(...ui55.thumbnail.uiApplyTemplateToAll)}
      </button>
      <button onClick={() => s.compareAll(true)}>{l(...ui55.thumbnail.uiCheckAll)}</button>
    </>
  )
}
