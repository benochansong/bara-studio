import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import {
  baseShade,
  baseStroke,
  fill,
  boxStyle,
  shade,
  type Face,
  type Title,
  type Design,
  type RunStyle
} from '../../../shared/titles/model'
import { atRun } from '../../../shared/titles/rich'
import { useLabel } from '../components/engine/state'
import { Fields, Group, Ink, Media, Num, Pick, Font } from './Fields'
import { format } from './Editor'
import { useTitles } from './state'
import css from './titles.module.css'
export type Props = {
  c: Title
  f: Face
  write: (v: Partial<Design>, key?: string) => void
  setFace: (v: Partial<Face>, key?: string) => void
}
export function Style({ c, f, write, setFace }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    range = useTitles((s) => s.range),
    d = f.design
  const selected = range[0] !== range[1] && !!useTitles.getState().edit
  const run = selected ? atRun(d.runs, range[0]) : {}
  const style = (delta: RunStyle, key?: string) => {
    if (selected) return format(c, delta)
    const { font = f.font, size = f.size, color = f.color, ...rest } = delta
    setFace({ font, size, color, design: { ...d, ...rest, edited: true } }, key)
  }
  const o = run.fill ?? d.fill,
    b = run.back ?? d.back,
    strokes = run.strokes ?? d.strokes,
    shadows = run.shadows ?? d.shadows
  const back = (a: Partial<typeof b>, key?: string) => style({ back: { ...b, ...a } }, key)
  const gradient = (a: Partial<typeof o>, key?: string) => style({ fill: { ...o, ...a } }, key)
  const basic = {
    weight: run.weight ?? d.weight,
    shift: run.shift ?? d.shift,
    italic: run.italic ?? d.italic,
    underline: run.underline ?? d.underline,
    strike: run.strike ?? d.strike
  }
  return (
    <>
      {selected && (
        <div className={css.row}>
          <small>
            {l(...ui55.titles.uiSelection)} {range[0]}–{range[1]}
          </small>
          <button onClick={() => format(c, null)}>{l(...ui55.titles.uiClearStyle)}</button>
        </div>
      )}
      <Font label={l(...ui55.common.uiFont)} value={run.font ?? f.font} on={(font) => style({ font })} />
      <Num
        label={l(...ui55.common.uiSize)}
        value={run.size ?? f.size}
        min={1}
        max={2048}
        slider={!selected}
        on={(size) => style({ size }, 'size')}
      />
      <div className={css.row}>
        <button
          aria-pressed={basic.weight >= 700}
          onClick={() => style({ weight: basic.weight >= 700 ? 400 : 700 })}
        >
          <b>B</b>
        </button>
        <button aria-pressed={basic.italic} onClick={() => style({ italic: !basic.italic })}>
          <i>I</i>
        </button>
        <button aria-pressed={basic.underline} onClick={() => style({ underline: !basic.underline })}>
          <u>U</u>
        </button>
        <button aria-pressed={basic.strike} onClick={() => style({ strike: !basic.strike })}>
          <s>S</s>
        </button>
      </div>
      <Ink
        label={l(...ui55.common.uiFill)}
        value={run.color ?? f.color}
        on={(color) => style({ color }, 'fill')}
      />
      {selected && (
        <Ink
          label={l(...ui55.titles.uiHighlight)}
          value={run.highlight ?? '#ffbc43'}
          on={(highlight) => style({ highlight })}
        />
      )}
      <Group label={l(...ui55.titles.uiTypography)}>
        <Fields obj={basic} fields="weight:100:1000 shift:-500:500" on={(v, k) => style(v, k)} />
        <Fields
          obj={d}
          fields="tracking:-100:500:.1 spacing:-100:500:.1 leading:.5:5:.05 sx:.1:5:.05 sy:.1:5:.05"
          on={write}
        />
        <Pick
          label={l(...ui55.common.uiCase)}
          value={d.caps}
          options={['none', 'upper', 'small']}
          labels={l('Original|All caps|Small caps', '원본|대문자|작은 대문자').split('|')}
          on={(caps) => write({ caps })}
        />
      </Group>
      <Group label={l(...ui55.titles.uiParagraphBox)}>
        <Pick
          label={l(...ui55.common.uiAlign)}
          options={['left', 'center', 'right', 'justify']}
          value={d.align}
          labels={l('Left|Center|Right|Justify', '왼쪽|가운데|오른쪽|양쪽').split('|')}
          on={(align) => write({ align })}
        />
        <Pick
          label={l(...ui55.titles.uiVertical)}
          options={['top', 'middle', 'bottom']}
          value={d.vertical}
          labels={l('Top|Middle|Bottom', '위|가운데|아래').split('|')}
          on={(vertical) => write({ vertical })}
        />
        <Pick
          label={l(...ui55.titles.uiDirection)}
          options={['auto', 'ltr', 'rtl']}
          value={d.direction}
          labels={l('Auto|Left to right|Right to left', '자동|왼쪽에서 오른쪽|오른쪽에서 왼쪽').split('|')}
          on={(direction) => write({ direction })}
        />
        <Pick
          label={l(...ui55.titles.uiWriting)}
          options={['horizontal', 'vertical']}
          value={d.writing}
          labels={l('Horizontal|Vertical', '가로|세로').split('|')}
          on={(writing) => write({ writing })}
        />
        <Fields obj={d} fields="indent:0:2048 paragraph:0:2048" on={write} />
        <Pick
          label={l(...ui55.titles.uiBox)}
          options={['autoHeight', 'autoWidth', 'fixed']}
          value={d.box.mode}
          labels={l('Auto height|Auto width|Fixed size', '자동 높이|자동 너비|고정 크기').split('|')}
          on={(mode) => write({ box: { ...d.box, mode } })}
        />
        <Fields
          obj={d.box}
          fields="x:0:1:.01 y:0:1:.01 w:.02:1:.01 h:.01:1:.01 pad:0:2048 wrap fit maxLines:1:1000 min:1:500 max:1:2048 margin:0:.4:.01 portraitMargin:0:.4:.01 responsive"
          on={(box, k) => write({ box }, k)}
        />
      </Group>
      <Group label={l(...ui55.titles.uiFillGradient)}>
        <Pick
          label={l(...ui55.common.uiMode)}
          options={fill.shape.mode.options}
          value={o.mode}
          labels={l(
            'Solid|Linear|Radial|Multi-stop|Image|Transparent',
            '단색|선형|방사형|다색|이미지|투명'
          ).split('|')}
          on={(mode) => gradient({ mode })}
        />
        <Fields obj={o} fields="alpha:0:1:.01" on={gradient} />
        {o.mode === 'image' ? (
          <Media label={l(...ui55.common.uiImage)} value={o.image} on={(image) => gradient({ image })} />
        ) : (
          !['solid', 'transparent'].includes(o.mode) && (
            <>
              <Fields
                obj={o}
                fields="angle:-360:360 x:0:1:.01 y:0:1:.01 scale:.01:8:.01 individual reverse"
                on={gradient}
              />
              {o.stops.map((s, i) => {
                const patch = (v: Partial<typeof s>) =>
                  gradient({ stops: o.stops.map((a, j) => (j === i ? { ...a, ...v } : a)) })
                return (
                  <Group label={l(...ui55.titles.uiStop) + (i + 1)} key={i}>
                    <Ink label={l(...ui55.common.uiColor)} value={s.color} on={(color) => patch({ color })} />
                    <Fields obj={s} fields="at:0:1:.01 alpha:0:1:.01" on={patch} />
                    <button
                      disabled={o.stops.length <= 2}
                      onClick={() => gradient({ stops: o.stops.filter((v) => v !== s) })}
                    >
                      {l(...ui55.common.uiRemove)}
                    </button>
                  </Group>
                )
              })}
              <button
                disabled={o.stops.length >= 12}
                onClick={() => gradient({ stops: [...o.stops, { at: 0.5, color: '#ffde72', alpha: 1 }] })}
              >
                {l(...ui55.titles.uiAddStop)}
              </button>
            </>
          )
        )}
      </Group>
      <Group label={l(...ui55.titles.uiStrokes) + ' · ' + strokes.length}>
        {strokes.map((s, i) => {
          const patch = (v: Partial<typeof s>, k?: string) =>
            style({ strokes: strokes.map((a, j) => (j === i ? { ...a, ...v } : a)) }, k)
          return (
            <section key={i} className={css.body}>
              <Ink label={l(...ui55.common.uiColor)} value={s.color} on={(color) => patch({ color })} />
              <Fields obj={s} fields="width:0:2048:.1 alpha:0:1:.01" on={patch} />
              <Pick
                label={l(...ui55.titles.uiSide)}
                value={s.side}
                options={['outer', 'center', 'inner']}
                labels={l('Outer|Center|Inner', '바깥|중앙|안쪽').split('|')}
                on={(side) => patch({ side })}
              />
              <Pick
                label={l(...ui55.titles.uiJoin)}
                value={s.join}
                options={['round', 'bevel', 'miter']}
                labels={l('Round|Bevel|Miter', '둥글게|경사|각지게').split('|')}
                on={(join) => patch({ join })}
              />
              <div className={css.row}>
                <button
                  aria-label={uiText55('aUp')}
                  disabled={!i}
                  onClick={() => {
                    const a = strokes.slice()
                    a.splice(i, 1)
                    a.splice(i - 1, 0, s)
                    style({ strokes: a })
                  }}
                >
                  ↑
                </button>
                <button onClick={() => style({ strokes: strokes.filter((v) => v !== s) })}>
                  {l(...ui55.common.uiRemove)}
                </button>
              </div>
            </section>
          )
        })}
        <button
          disabled={strokes.length >= 6}
          onClick={() =>
            style({ strokes: [...strokes, { ...baseStroke, width: Math.max(1, 8 - strokes.length * 3) }] })
          }
        >
          {l(...ui55.titles.uiAddStroke)}
        </button>
      </Group>
      <Group label={l(...ui55.titles.uiShadowGlow) + ' · ' + shadows.length}>
        {shadows.map((s, i) => {
          const patch = (v: Partial<typeof s>, k?: string) =>
            style({ shadows: shadows.map((a, j) => (j === i ? { ...a, ...v } : a)) }, k)
          return (
            <section key={i} className={css.body}>
              <Pick
                label={l(...ui55.common.uiEffect)}
                value={s.kind}
                options={shade.shape.kind.options}
                labels={l(
                  'Drop shadow|Inner shadow|Long shadow|Soft shadow|Outer glow|Inner glow|Neon',
                  '그림자|내부 그림자|긴 그림자|부드러운 그림자|외부 발광|내부 발광|네온'
                ).split('|')}
                on={(kind) => patch({ kind })}
              />
              <Ink label={l(...ui55.common.uiColor)} value={s.color} on={(color) => patch({ color })} />
              <Fields
                obj={s}
                fields="alpha:0:1:.01 distance:0:2048 angle:-360:360 x:-500:500 y:-500:500 blur:0:128 spread:0:50 intensity:0:4:.01"
                on={patch}
              />
              <button onClick={() => style({ shadows: shadows.filter((v) => v !== s) })}>
                {l(...ui55.common.uiRemove)}
              </button>
            </section>
          )
        })}
        <button disabled={shadows.length >= 6} onClick={() => style({ shadows: [...shadows, baseShade] })}>
          {l(...ui55.titles.uiAddShadow)}
        </button>
      </Group>
      <Group label={l(...ui55.titles.uiBackgroundHighlight)}>
        <Pick
          label={l(...ui55.common.uiBackground)}
          value={b.kind}
          options={boxStyle.shape.kind.options}
          labels={l(
            'None|Solid|Gradient|Rounded|Capsule|Marker|Underline|Accent|Badge|Panel|Speech bubble',
            '없음|단색|그라데이션|둥근 사각형|캡슐|형광펜|밑줄|강조선|배지|패널|말풍선'
          ).split('|')}
          on={(kind) => back({ kind })}
        />
        <Ink label={l(...ui55.common.uiColor)} value={b.color} on={(color) => back({ color })} />
        {b.kind === 'gradient' && (
          <Ink label={l(...ui55.common.uiEnd2)} value={b.end} on={(end) => back({ end })} />
        )}
        <Ink label={l(...ui55.common.uiBorder)} value={b.border} on={(border) => back({ border })} />
        <Fields obj={b} fields="alpha:0:1:.01 pad:0:2048 radius:0:2048 width:0:2048 shadow auto" on={back} />
      </Group>
      <Group label={l(...ui55.titles.uiDepthLighting25D)}>
        <Pick
          label={l(...ui55.titles.uiMaterial)}
          options={['flat', 'gold', 'silver', 'metal']}
          value={d.depth.material}
          labels={l('Flat|Gold|Silver|Metal', '기본|금|은|금속').split('|')}
          on={(material) => write({ depth: { ...d.depth, material } })}
        />
        <Fields
          obj={d.depth}
          fields="depth:0:80 bevel:0:24 emboss rx:-360:360 ry:-360:360 rz:-360:360 light:-360:360 power:0:2:.01 perspective:0:1:.01"
          on={(depth, k) => write({ depth }, k)}
        />
        <Ink
          label={l(...ui55.titles.uiSides)}
          value={d.depth.side}
          on={(side) => write({ depth: { ...d.depth, side } })}
        />
        <Ink
          label={l(...ui55.titles.uiHighlights)}
          value={d.depth.highlight}
          on={(highlight) => write({ depth: { ...d.depth, highlight } })}
        />
      </Group>
    </>
  )
}
