import WorkerPDF from 'pdfjs-dist/build/pdf.worker.min.mjs?worker'
import TextWorker from './text.worker?worker'
import { type Parsed, parsed, type Asset } from '../../../shared/research/model'
import { sheet } from '../../../shared/research/documents'
import { office } from './office'
async function pdf(
  data: Uint8Array,
  signal: AbortSignal,
  render?: { page: number; canvas: HTMLCanvasElement }
): Promise<Parsed> {
  const { getDocument, PDFWorker } = await import('pdfjs-dist')
  const port = new WorkerPDF(),
    worker = PDFWorker.create({ port })
  const job = getDocument({
    data: data.slice(),
    worker,
    disableFontFace: !render,
    useSystemFonts: !!render,
    useWorkerFetch: false,
    stopAtErrors: true,
    maxImageSize: 18000000
  })
  const kill = () => void job.destroy().catch(() => {})
  signal.addEventListener('abort', kill)
  const timeout = setTimeout(kill, 90000)
  try {
    const doc = await job.promise
    if (doc.numPages > 500) throw Error('size')
    const out: Parsed = { meta: { extraction: 'partial' }, pages: [], tables: [], links: [], toc: [] }
    if (render) {
      const page = await doc.getPage(render.page + 1),
        canvas = render.canvas
      const v = page.getViewport({ scale: 1 }),
        viewport = page.getViewport({ scale: Math.min(2.5, 2400 / Math.max(v.width, v.height)) })
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
      return out
    }
    const labels = await doc.getPageLabels()
    const meta = (await doc.getMetadata()).info as Record<string, string>
    out.meta.title = /^(data:|file:|BARA STUDIO$)/i.test(meta.Title ?? '') ? '' : meta.Title?.slice(0, 500)
    out.meta.author = meta.Author?.slice(0, 500)
    for (const item of ((await doc.getOutline()) ?? []).slice(0, 200)) {
      const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest
      if (dest?.length)
        try {
          out.toc.push({ title: item.title.slice(0, 500), page: await doc.getPageIndex(dest[0]) })
        } catch {
          continue
        }
    }
    let total = 0
    for (let page = 0; page < doc.numPages; page++) {
      signal.throwIfAborted()
      const p = await doc.getPage(page + 1),
        content = await p.getTextContent()
      let x = 0,
        y = 0,
        text = '',
        columns = false
      for (const v of content.items)
        if ('str' in v) {
          const [left, top] = v.transform.slice(4)
          const gap = left - x
          if (text && !text.endsWith('\n') && Math.abs(y - top) > 6) text += '\n'
          if (text && !text.endsWith('\n') && gap > 15) text += '\t'
          if (gap > 80 || (top > y + 40 && y > 0)) columns = true
          text += v.str + (v.hasEOL ? '\n' : '')
          x = left + v.width
          y = top
          if (text.length + total > 3000000) throw Error('size')
        }
      total += text.length
      out.pages.push({
        text,
        label: labels?.[page] ?? '',
        columns,
        scan: !text.trim(),
        title: text.trim().split('\n')[0].slice(0, 160)
      })
      const rows = text
        .split('\n')
        .map((r) => r.trim().split(/\t| {3,}/))
        .filter((r) => r.length > 1)
      if (rows.length > 1) out.tables.push(sheet(out.pages[page].title, rows, page))
      p.cleanup()
    }
    return parsed.parse(out)
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', kill)
    await job.destroy().catch(() => {})
    worker.destroy()
    port.terminate()
  }
}
export async function draw(
  a: Asset,
  data: Uint8Array,
  canvas: HTMLCanvasElement,
  page: number,
  signal: AbortSignal
) {
  if (a.format === 'pdf') await pdf(data, signal, { canvas, page })
  else {
    const img = await createImageBitmap(new Blob([data.slice()]))
    const scale = Math.min(1, 3000 / Math.max(img.width, img.height))
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    img.close()
  }
}
export async function parse(a: Asset, data: Uint8Array, url: string, signal: AbortSignal) {
  if (a.format === 'pdf') return pdf(data, signal)
  if (['docx', 'xlsx', 'hwpx'].includes(a.format)) return office(a, data)
  if (['png', 'jpg'].includes(a.format))
    return parsed.parse({
      pages: [{ scan: true, text: '' }],
      tables: [],
      toc: [],
      links: [],
      meta: { title: a.name }
    })
  return new Promise<Parsed>((resolve, reject) => {
    const w = new TextWorker()
    function stop() {
      w.terminate()
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      stop()
      reject(Error(signal.aborted ? 'cancelled' : 'invalid'))
    }
    const timer = setTimeout(cancel, 30000)
    signal.addEventListener('abort', cancel)
    w.onmessage = (e) => {
      stop()
      if (!e.data) return cancel()
      resolve(e.data)
    }
    w.onerror = cancel
    w.postMessage({ asset: a, data, url })
  })
}
