import { ui55 } from '../i18n/labels'
import { useLayoutEffect, useRef, type ClipboardEvent } from 'react'
import { z } from 'zod'
import { face, design, type Title, type Design, type RunStyle } from '../../../shared/titles/model'
import { revise, styleRange, cutRuns, spliceRuns, atRun } from '../../../shared/titles/rich'
import { get, set, update, finish, reset, undoText } from './state'
import { useLabel } from '../components/engine/state'
import css from './titles.module.css'
const mime = 'application/x-bara-title'
export function parseClipboard(markup: string) {
  const root = document.createElement('template')
  root.innerHTML = markup.slice(0, 300000)
  let text = ''
  const runs: Design['runs'] = []
  function visit(node: Node, style: RunStyle, depth = 0) {
    if (depth > 32 || text.length > 20000) return
    if (node.nodeType === Node.TEXT_NODE) {
      const start = text.length
      text += node.nodeValue ?? ''
      if (text.length > start && Object.keys(style).length) runs.push({ start, end: text.length, style })
      return
    }
    if (
      !(node instanceof HTMLElement) ||
      ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TEMPLATE'].includes(node.tagName)
    )
      return
    const delta = { ...style }
    if (
      ['B', 'STRONG'].includes(node.tagName) ||
      ['bold', '700', '800', '900'].includes(node.style.fontWeight)
    )
      delta.weight = 700
    if (['I', 'EM'].includes(node.tagName) || node.style.fontStyle === 'italic') delta.italic = true
    if (node.tagName === 'U' || node.style.textDecoration.includes('underline')) delta.underline = true
    if (['S', 'STRIKE', 'DEL'].includes(node.tagName)) delta.strike = true
    const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(node.style.color)
    if (rgb)
      delta.color =
        '#' +
        rgb
          .slice(1)
          .map((s) => Number(s).toString(16).padStart(2, '0'))
          .join('')
    if (node.tagName === 'BR' || (['P', 'DIV', 'LI'].includes(node.tagName) && text && !text.endsWith('\n')))
      text += '\n'
    for (const child of node.childNodes) visit(child, delta, depth + 1)
  }
  for (const node of root.content.childNodes) visit(node, {})
  return { text, runs }
}
export function format(c: Title, change: RunStyle | null) {
  const [start, end] = get().range,
    f = face(c.text)
  if (start >= end) return
  update({
    ...c,
    text: { ...f, design: { ...f.design, edited: true, runs: styleRange(f.design.runs, start, end, change) } }
  })
}
export function Editor({ clip }: { clip: Title }) {
  const ref = useRef<HTMLTextAreaElement>(null),
    ime = useRef(false),
    l = useLabel()
  const f = face(clip.text),
    d = f.design
  const select = (el: HTMLTextAreaElement) => set({ range: [el.selectionStart, el.selectionEnd] })
  useLayoutEffect(() => {
    const el = ref.current!
    el.focus()
    el.select()
    select(el)
  }, [clip.id])
  useLayoutEffect(() => {
    const el = ref.current!
    if (!ime.current && el.value !== f.value) {
      const [a, b] = get().range
      el.value = f.value
      el.setSelectionRange(a, b)
    }
  }, [f.value])
  function replace(value: string, runs?: Design['runs']) {
    const latest = get().edit
    if (!latest || value.length > 20000) return
    const prior = face(latest.text)
    if (prior.value === value && !runs) return
    const next = {
      ...prior,
      value,
      design: { ...prior.design, edited: true, runs: runs ?? revise(prior.value, value, prior.design.runs) }
    }
    update({ ...latest, name: value.trim().slice(0, 160) || latest.name, text: next })
  }
  function paste(e: ClipboardEvent<HTMLTextAreaElement>) {
    if (ime.current) return
    e.preventDefault()
    const el = e.currentTarget,
      start = el.selectionStart,
      end = el.selectionEnd
    let text = e.clipboardData.getData('text/plain').replaceAll('\r', ''),
      runs: Design['runs'] | undefined
    const custom = e.clipboardData.getData(mime)
    try {
      if (custom && custom.length < 1500000) {
        const entry = z
          .object({ text: z.string().max(20000), runs: design.shape.runs })
          .parse(JSON.parse(custom))
        if (entry.runs.every((r) => r.end <= entry.text.length)) {
          text = entry.text
          runs = entry.runs.slice().sort((a, b) => a.start - b.start)
          if (runs.some((r, i) => r.start >= r.end || (i > 0 && r.start < runs![i - 1].end))) runs = undefined
        }
      } else if (e.clipboardData.getData('text/html')) {
        const parsed = parseClipboard(e.clipboardData.getData('text/html'))
        if (parsed.text) {
          text = parsed.text
          runs = parsed.runs
        }
      }
    } catch {
      runs = undefined
    }
    text = text.slice(0, 20000 - el.value.length + end - start)
    el.setRangeText(text, start, end, 'end')
    replace(el.value, spliceRuns(d.runs, start, end, text.length, runs && cutRuns(runs, 0, text.length)))
    select(el)
  }
  function copy(e: ClipboardEvent<HTMLTextAreaElement>, cut = false) {
    const el = e.currentTarget,
      a = el.selectionStart,
      b = el.selectionEnd
    if (a === b || ime.current) return
    e.preventDefault()
    const text = el.value.slice(a, b)
    e.clipboardData.setData('text/plain', text)
    e.clipboardData.setData(mime, JSON.stringify({ text, runs: cutRuns(d.runs, a, b) }))
    if (cut) {
      el.setRangeText('', a, b, 'end')
      replace(el.value, spliceRuns(d.runs, a, b, 0))
      select(el)
    }
  }
  return (
    <textarea
      className={css.editor}
      data-title-editor=""
      ref={ref}
      defaultValue={f.value}
      spellCheck={false}
      aria-label={l(...ui55.titles.uiEditTextCtrlEnterToFinish)}
      maxLength={20000}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{
        fontFamily: '"' + f.font + '", "Malgun Gothic"',
        fontSize: f.size,
        fontWeight: d.weight,
        fontStyle: d.italic ? 'italic' : 'normal',
        textAlign: d.align,
        lineHeight: d.leading,
        letterSpacing: d.tracking,
        wordSpacing: d.spacing,
        color: f.color,
        padding: d.box.pad
      }}
      dir={d.direction}
      wrap={d.box.wrap ? 'soft' : 'off'}
      onSelect={(e) => select(e.currentTarget)}
      onBeforeInput={(e) => e.stopPropagation()}
      onCompositionStart={() => {
        ime.current = true
      }}
      onCompositionUpdate={() => {
        ime.current = true
      }}
      onCompositionEnd={(e) => {
        ime.current = false
        replace(e.currentTarget.value)
        select(e.currentTarget)
      }}
      onInput={(e) => {
        if (!ime.current && !(e.nativeEvent as InputEvent).isComposing) {
          replace(e.currentTarget.value)
          select(e.currentTarget)
        }
      }}
      onPaste={paste}
      onCopy={(e) => copy(e)}
      onCut={(e) => copy(e, true)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (ime.current || e.nativeEvent.isComposing || e.keyCode === 229) return
        if (e.key === 'Escape') reset()
        else if (e.ctrlKey && e.key === 'Enter') finish()
        else if (e.ctrlKey && ['KeyZ', 'KeyY'].includes(e.code)) undoText(e.shiftKey || e.code === 'KeyY')
        else if (e.ctrlKey && ['KeyB', 'KeyU', 'KeyI'].includes(e.code)) {
          const { selectionStart: a, selectionEnd: b } = e.currentTarget
          const st = atRun(d.runs, a)
          const delta =
            e.code === 'KeyB'
              ? { weight: (st.weight ?? d.weight) >= 700 ? 400 : 700 }
              : e.code === 'KeyI'
                ? { italic: !(st.italic ?? d.italic) }
                : { underline: !(st.underline ?? d.underline) }
          if (a !== b) format(clip, delta)
          else update({ ...clip, text: { ...f, design: { ...d, ...delta, edited: true } } })
        } else return
        e.preventDefault()
      }}
    />
  )
}
