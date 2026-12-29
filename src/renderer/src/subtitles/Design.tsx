import { ui55 } from '../i18n/labels'
import { useRef, useEffect, useState } from 'react'
import { useLabel } from '../components/engine/state'
import { Fields, Group, Pick, Num, Toggle, Font, Ink } from '../titles/Fields'
import {
  type Cue,
  type Track,
  type Animation,
  type Highlight,
  highlight,
  makeCue,
  freshTrack,
  emptyBook
} from '../../../shared/subtitles/model'
import { baseShade, baseStroke, type Design as Detail, type Face } from '../../../shared/titles/model'
import { names, koNames, preset, motions, koMotions } from '../../../shared/subtitles/styles'
import { styleRange } from '../../../shared/titles/rich'
import { estimateWords } from '../../../shared/subtitles/timing'
import { TitleRenderer } from '../../../shared/titles/renderer'
import { captionLayer } from '../../../shared/subtitles/renderer'
import { set, useBook, useSub, change, edit, fail } from './state'
import css from './subtitles.module.css'
const make = (w: number, h: number) => {
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  return a
}
function Card({ id, active, on }: { id: number; active: boolean; on: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null),
    l = useLabel(),
    ko = l('en', 'ko') === 'ko'
  const [hover, play] = useState(false)
  useEffect(() => {
    const t = freshTrack('preview'),
      r = { num: 30, den: 1 }
    t.defaultStyleId = id
    const c = makeCue(t.id, ko ? '미래 산업 TOP 10' : 'Design for 2027', 0, 72, 'Estimated')
    c.wordTimings = estimateWords(c, r)
    const b = emptyBook({ id: 'preview' })
    const clip = captionLayer(b, t, c, r)
    if (clip.text.design) {
      clip.text.size = Math.max(115, clip.text.size)
      clip.text.design.box.y = 0.52
      clip.text.design.box.w = 0.95
    }
    const renderer = new TitleRenderer(make),
      g = ref.current!.getContext('2d')!
    const paint = (n: number) => {
      const gradient = g.createLinearGradient(0, 0, 320, 180)
      gradient.addColorStop(0, '#375069')
      gradient.addColorStop(1, '#101623')
      g.fillStyle = gradient
      g.fillRect(0, 0, 320, 180)
      renderer.draw(g, clip, { width: 320, height: 180 }, n, 30, new Map())
    }
    paint(35)
    const start = performance.now(),
      interval = hover
        ? setInterval(() => paint(Math.floor((performance.now() - start) * 0.03) % 72), 60)
        : undefined
    return () => {
      clearInterval(interval)
      renderer.dispose()
    }
  }, [id, hover, ko])
  return (
    <button
      data-caption-style={id}
      aria-pressed={active}
      onPointerEnter={() => play(true)}
      onPointerLeave={() => play(false)}
      onClick={on}
      title={preset(id).aspect}
    >
      <canvas ref={ref} width={320} height={180} />
      <span>
        {id} · {(ko ? koNames : names)[id - 1]}
      </span>
    </button>
  )
}
export function Design({ motion = false }: { motion?: boolean }) {
  const { b, t, c, ids } = useBook(),
    { scope, range } = useSub(),
    l = useLabel()
  const [cat, category] = useState('0')
  const cue = scope === 'current' || scope === 'selection' ? c : undefined
  const recipe = preset(cue?.styleId ?? t.defaultStyleId)
  const f = cue?.styleOverrides ?? (!cue?.styleId ? t.custom : undefined) ?? recipe.f
  const a = cue?.animation ?? (!cue?.styleId ? t.animation : undefined) ?? recipe.animation
  const h = cue?.highlight ?? (!cue?.styleId ? t.highlight : undefined) ?? recipe.highlight
  function apply(clips: Partial<Cue>, patch: Partial<Track>, key?: string) {
    if (!c && ['current', 'selection'].includes(scope)) return fail('empty')
    const tracks = b.tracks.map((v) => {
      if (v.locked || (scope !== 'all' && v.id !== t.id)) return v
      if (scope === 'all' || scope === 'track') {
        const clear: Partial<Cue> = {}
        if ('defaultStyleId' in patch)
          Object.assign(clear, {
            styleId: undefined,
            styleOverrides: undefined,
            highlight: undefined,
            animation: undefined
          })
        if ('custom' in patch) Object.assign(clear, { styleOverrides: undefined, styleId: undefined })
        if ('highlight' in patch) clear.highlight = undefined
        if ('animation' in patch) clear.animation = undefined
        return {
          ...v,
          ...patch,
          cues: v.cues.map((x) =>
            x.locked
              ? {
                  ...x,
                  styleId: x.styleId ?? v.defaultStyleId,
                  styleOverrides: x.styleOverrides ?? v.custom,
                  animation: x.animation ?? v.animation,
                  highlight: x.highlight ?? v.highlight
                }
              : { ...x, ...clear }
          )
        }
      }
      return {
        ...v,
        cues: v.cues.map((x) =>
          x.locked || !(scope === 'selection' ? ids.includes(x.id) : x.id === c?.id) ? x : { ...x, ...clips }
        )
      }
    })
    edit({ ...b, tracks }, key)
  }
  const face = (v: Partial<Face>, key?: string) => {
    const custom = { ...f, ...v }
    apply({ styleOverrides: custom }, { custom, brandLinked: false }, key)
  }
  const d = f.design
  const write = (v: Partial<Detail>, key?: string) => face({ design: { ...d, ...v } }, key)
  const anim = (animation: Animation) => apply({ animation }, { animation })
  const mark = (v: Partial<Highlight>) => {
    const highlight = { ...h, ...v }
    apply({ highlight }, { highlight })
  }
  const ko = l('a', 'b') === 'b'
  const easing = l('Linear|Smooth|Ease in|Ease out|Ease in out', '선형|부드럽게|가속|감속|가감속').split('|')
  return (
    <>
      <Pick
        label={l(...ui55.subtitles.uiApplyTo)}
        value={scope}
        options={['current', 'selection', 'track', 'all']}
        labels={l(
          'Current cue|Selected|Current track|All tracks',
          '현재 자막|선택 항목|현재 트랙|모든 트랙'
        ).split('|')}
        on={(scope) => set({ scope })}
      />
      {!c && scope === 'current' && <small>{l(...ui55.subtitles.uiSelectACaptionOrSwitchTo)}</small>}
      {motion ? (
        <>
          {(['enter', 'exit'] as const).map((k) => {
            const v = a[k],
              save = (patch: Partial<Animation['enter']>) => anim({ ...a, [k]: { ...v, ...patch } })
            return (
              <Group
                key={k}
                label={k === 'enter' ? l(...ui55.subtitles.uiEntrance) : l(...ui55.subtitles.uiExit)}
                open={k === 'enter'}
              >
                <Pick
                  label={l(...ui55.common.uiAnimation)}
                  value={String(v.id)}
                  options={motions.map((_, i) => String(i + 1))}
                  labels={ko ? koMotions : motions}
                  on={(id) => save({ id: +id })}
                />
                <Fields
                  obj={v}
                  fields="duration:0:999 delay:0:999 intensity:0:3:.01 direction:-360:360:.1 stagger:0:600:.1 scale:.1:4:.01 opacity:0:1:.01"
                  on={save}
                />
                <Pick
                  label={l(...ui55.subtitles.uiEase)}
                  options={highlight.shape.ease.options}
                  value={v.ease}
                  labels={easing}
                  on={(ease) => save({ ease })}
                />
              </Group>
            )
          })}
          <Group label={l(...ui55.subtitles.uiWordHighlightKaraoke)} open>
            {!c?.wordTimings?.length && (
              <small className={css.alert}>{l(...ui55.subtitles.uiUseWordsToAddOrEstimate)}</small>
            )}
            <Pick
              label={l(...ui55.common.uiMode)}
              options={highlight.shape.mode.options}
              value={h.mode}
              labels={l(
                'Off|Current|Previous|Upcoming|Progressive|Word only|Phrase|Keywords|Range|Karaoke',
                '꺼짐|현재|이전|다음|누적|한 단어|구절|키워드|범위|노래방'
              ).split('|')}
              on={(mode) => mark({ mode })}
            />
            <Pick
              label={l(...ui55.common.uiEffect)}
              options={highlight.shape.effect.options}
              value={h.effect}
              labels={l(
                'Color|Bold|Scale|Box|Underline|Glow|Stroke|Pop|Sweep',
                '색|굵게|배율|상자|밑줄|발광|외곽선|팝|훑기'
              ).split('|')}
              on={(effect) => mark({ effect })}
            />
            <Num
              label={l(...ui55.subtitles.uiWords0All)}
              value={h.words}
              max={100}
              on={(words) => mark({ words })}
            />
            {h.mode === 'range' && <Fields obj={h} fields="start end" on={mark} />}
            {(['active', 'completed', 'upcoming'] as const).map((k, i) => (
              <Ink
                key={k}
                label={l('Active|Completed|Upcoming', '현재|완료|예정').split('|')[i]}
                value={h[k]}
                on={(v) => mark({ [k]: v })}
              />
            ))}
            <Pick
              label={l(...ui55.common.uiFill)}
              options={highlight.shape.fill.options}
              value={h.fill}
              labels={l(
                'Word|Character|Continuous|Line|Progressive|Dual',
                '단어|글자|연속|줄|누적|두 색상'
              ).split('|')}
              on={(fill) => mark({ fill })}
            />
            <Pick
              label={l(...ui55.subtitles.uiEase)}
              value={h.ease}
              options={highlight.shape.ease.options}
              labels={easing}
              on={(ease) => mark({ ease })}
            />
            {(['scale', 'speed', 'duration', 'soft', 'glow', 'offset'] as const).map((k, i) => (
              <Num
                key={k}
                label={
                  l(
                    'Scale|Speed|Pop s|Soft edge|Glow|Offset s',
                    '배율|속도|팝 길이(초)|경계|발광|시간차(초)'
                  ).split('|')[i]
                }
                min={[0.1, 0.01, 0, 0, 0, -60][i]}
                max={[4, 20, 60, 1, 1, 60][i]}
                step={0.01}
                value={h[k]}
                on={(v) => mark({ [k]: v })}
              />
            ))}
            <Toggle
              label={l(...ui55.subtitles.uiReverseFill)}
              value={h.reverse}
              on={(reverse) => mark({ reverse })}
            />
          </Group>
        </>
      ) : (
        <>
          <div className={css.row}>
            <select
              aria-label={l(...ui55.subtitles.uiStyleCategory)}
              value={cat}
              onChange={(e) => category(e.target.value)}
            >
              {l(
                'Basic|YouTube|Documentary & news|Dynamic & karaoke|Shorts',
                '기본|유튜브|다큐와 뉴스|동적 및 노래방|쇼츠'
              )
                .split('|')
                .map((name, i) => (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ))}
            </select>
            <b>{(ko ? koNames : names)[(cue?.styleId ?? t.defaultStyleId) - 1]}</b>
          </div>
          <Group label={l(...ui55.subtitles.uiPresets50)} open>
            <div className={css.cards}>
              {Array.from({ length: 10 }, (_, i) => i + 1 + Number(cat) * 10).map((id) => (
                <Card
                  key={id}
                  id={id}
                  active={id === (cue?.styleId ?? t.defaultStyleId)}
                  on={() =>
                    apply(
                      { styleId: id, styleOverrides: undefined, animation: undefined, highlight: undefined },
                      {
                        defaultStyleId: id,
                        custom: undefined,
                        animation: undefined,
                        highlight: undefined,
                        brandLinked: false
                      }
                    )
                  }
                />
              ))}
            </div>
          </Group>
          <Group label={l(...ui55.subtitles.uiTypography)}>
            <Font label={l(...ui55.common.uiFont)} value={f.font} on={(font) => face({ font })} />
            <Num
              label={l(...ui55.common.uiSize)}
              min={1}
              max={500}
              value={f.size}
              on={(size) => face({ size }, 'size')}
            />
            <Fields
              obj={d}
              fields="weight:100:1000 leading:.5:5:.05 tracking:-100:500:.1 spacing:-100:500:.1"
              on={write}
            />
            <Pick
              label={l(...ui55.common.uiAlign)}
              value={d.align}
              options={['left', 'center', 'right', 'justify']}
              labels={l('Left|Center|Right|Justify', '왼쪽|가운데|오른쪽|양쪽').split('|')}
              on={(align) => write({ align })}
            />
            {c && range[0] !== range[1] && (
              <div className={css.row}>
                {[{ weight: 900 }, { underline: true }, { color: '#ffe54e' }, null].map((v, i) => (
                  <button
                    key={i}
                    onClick={() =>
                      change(c, { textRuns: styleRange(c.textRuns ?? [], range[0], range[1], v) })
                    }
                  >
                    {['B', 'U', l(...ui55.subtitles.uiGold), l(...ui55.common.uiClear)][i]}
                  </button>
                ))}
              </div>
            )}
          </Group>
          <Group label={l(...ui55.subtitles.uiFillAndGradient)}>
            <Ink label={l(...ui55.common.uiColor)} value={f.color} on={(color) => face({ color })} />
            <Toggle
              label={l(...ui55.common.uiGradient)}
              value={d.fill.mode === 'linear'}
              on={(v) => write({ fill: { ...d.fill, mode: v ? 'linear' : 'solid' } })}
            />
            {d.fill.mode === 'linear' &&
              d.fill.stops.map((m, i) => (
                <Ink
                  key={i}
                  label={String(i + 1)}
                  value={m.color}
                  on={(color) =>
                    write({
                      fill: { ...d.fill, stops: d.fill.stops.map((v) => (v === m ? { ...m, color } : v)) }
                    })
                  }
                />
              ))}
            <Fields obj={d.fill} fields="alpha:0:1:.01 angle:-360:360" on={(fill) => write({ fill })} />
          </Group>
          <Group label={l(...ui55.subtitles.uiStrokeAndShadow)}>
            {d.strokes.map((s, i) => (
              <div className={css.stack} key={i}>
                <Ink
                  label={l(...ui55.subtitles.uiStroke)}
                  value={s.color}
                  on={(color) => write({ strokes: d.strokes.map((v) => (v === s ? { ...s, color } : v)) })}
                />
                <Fields
                  obj={s}
                  fields="width:0:60:.1 alpha:0:1:.01"
                  on={(v) => write({ strokes: d.strokes.map((x) => (x === s ? v : x)) })}
                />
                <button onClick={() => write({ strokes: d.strokes.filter((x) => x !== s) })}>
                  {l(...ui55.common.uiRemove2)}
                </button>
              </div>
            ))}
            <button
              disabled={d.strokes.length >= 6}
              onClick={() =>
                write({ strokes: [{ ...baseStroke, width: (d.strokes[0]?.width ?? 0) + 3 }, ...d.strokes] })
              }
            >
              {l(...ui55.subtitles.uiAddOutline)}
            </button>
            <Toggle
              label={l(...ui55.subtitles.uiShadow)}
              value={!!d.shadows.length}
              on={(v) => write({ shadows: v ? [baseShade] : [] })}
            />
            {d.shadows[0] && (
              <>
                <Ink
                  label={l(...ui55.subtitles.uiShadowColor)}
                  value={d.shadows[0].color}
                  on={(color) => write({ shadows: [{ ...d.shadows[0], color }] })}
                />
                <Fields
                  obj={d.shadows[0]}
                  fields="x:-200:200 y:-200:200 blur:0:128 alpha:0:1:.01"
                  on={(v) => write({ shadows: [v] })}
                />
              </>
            )}
          </Group>
          <Group label={l(...ui55.subtitles.uiBoxAndPosition)}>
            <Toggle
              label={l(...ui55.common.uiBackground)}
              value={d.back.kind !== 'none'}
              on={(v) => write({ back: { ...d.back, kind: v ? 'round' : 'none' } })}
            />
            <Ink
              label={l(...ui55.common.uiBackground)}
              value={d.back.color}
              on={(color) => write({ back: { ...d.back, color } })}
            />
            <Ink
              label={l(...ui55.common.uiBorder)}
              value={d.back.border}
              on={(border) => write({ back: { ...d.back, border } })}
            />
            <Fields
              obj={d.back}
              fields="auto alpha:0:1:.01 pad:0:256 radius:0:256 width:0:50"
              on={(back) => write({ back })}
            />
            <Fields
              obj={d.box}
              fields="x:0:1:.01 y:0:1:.01 w:.02:1:.01 maxLines:1:100 wrap fit"
              on={(box) => write({ box })}
            />
          </Group>
        </>
      )}
    </>
  )
}
