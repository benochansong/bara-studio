import Worker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker'
export async function extract(id: string, source: string, pageRead?: (index: number, text: string) => void) {
  if (id === 'docx') {
    const dom = new DOMParser().parseFromString(source, 'application/xml')
    if (dom.querySelector('parsererror')) throw Error('invalid')
    return Array.from(dom.getElementsByTagNameNS('*', 'p'), (p) =>
      Array.from(p.getElementsByTagNameNS('*', 't'), (v) => v.textContent).join('')
    ).join('\n')
  }
  const { getDocument, PDFWorker } = await import('pdfjs-dist')
  const data = Uint8Array.from(atob(source), (c) => c.charCodeAt(0))
  const port = new Worker()
  const worker = PDFWorker.create({ port })
  const job = getDocument({
    data,
    worker,
    useWorkerFetch: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: true
  })
  const timeout = window.setTimeout(() => void job.destroy(), 45000)
  try {
    const doc = await job.promise
    if (doc.numPages > 300) throw Error('size')
    let text = ''
    for (let i = 1; i <= doc.numPages; i++) {
      const start = text.length
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      for (const item of content.items)
        if ('str' in item) {
          text += item.str + (item.hasEOL ? '\n' : '')
          if (text.length > 500000) throw Error('size')
        }
      text += '\n'
      pageRead?.(i, text.slice(start))
      page.cleanup()
    }
    return text
  } finally {
    clearTimeout(timeout)
    await job.destroy().catch(() => {})
    worker.destroy()
    port.terminate()
  }
}
