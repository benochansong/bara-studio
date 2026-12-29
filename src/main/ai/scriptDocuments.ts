import { BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { open, rename, readFile, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { zipSync, strToU8, unzipSync } from 'fflate'

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const schema = 'http://schemas.openxmlformats.org/'
export function docx(text: string) {
  const lines = escape(text)
    .split(/\r?\n/)
    .map(
      (v) =>
        '<w:p><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Malgun Gothic"/><w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">' +
        v +
        '</w:t></w:r></w:p>'
    )
    .join('')
  const data = zipSync({
    '[Content_Types].xml': strToU8(
      xml +
        '<Types xmlns="' +
        schema +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    ),
    '_rels/.rels': strToU8(
      xml +
        '<Relationships xmlns="' +
        schema +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        schema +
        'officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    ),
    'word/document.xml': strToU8(
      xml +
        '<w:document xmlns:w="' +
        schema +
        'wordprocessingml/2006/main"><w:body>' +
        lines +
        '<w:sectPr/></w:body></w:document>'
    )
  })
  return Buffer.from(data)
}
export async function pdf(text: string, images = new Map<number, string>()) {
  const w = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
      partition: 'print-' + randomUUID()
    }
  })
  try {
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    const html =
      '<!doctype html><meta charset="UTF-8"><title>BARA STUDIO</title><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>@page{margin:19mm}body{font:12pt/1.72 "Malgun Gothic",sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;color:#151923;orphans:3;widows:3}</style><body>' +
      escape(text)
        .split('\n\n')
        .map((v, i) =>
          images.has(i)
            ? '<img style="width:180px;display:block" src="data:image/png;base64,' + images.get(i) + '">' + v
            : v
        )
        .join('\n\n') +
      '</body>'
    await w.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64'))
    return await w.webContents.printToPDF({ pageSize: 'A4', preferCSSPageSize: true })
  } finally {
    if (!w.isDestroyed()) w.destroy()
  }
}
export async function writeBinary(path: string, data: Buffer) {
  const tmp = join(dirname(path), '.bara-' + randomUUID() + '.tmp')
  const h = await open(tmp, 'wx')
  try {
    try {
      await h.writeFile(data)
      await h.sync()
    } finally {
      await h.close()
    }
    if (!data.length || !data.equals(await readFile(tmp))) throw Error('invalid')
    await rename(tmp, path)
  } finally {
    await unlink(tmp).catch(() => {})
  }
}
export async function readDocument(path: string, format: 'docx' | 'pdf') {
  const h = await open(path, 'r')
  try {
    const st = await h.stat()
    if (!st.isFile() || st.size > 16000000) throw Error('size')
    const data = Buffer.alloc(st.size)
    let pos = 0
    while (pos < data.length) {
      const { bytesRead } = await h.read(data, pos, data.length - pos, pos)
      if (!bytesRead) throw Error('invalid')
      pos += bytesRead
    }
    if (format === 'pdf') {
      if (data.subarray(0, 5).toString() !== '%PDF-') throw Error('invalid')
      return data.toString('base64')
    }
    const key = 'word/document.xml'
    let found = false
    const files = unzipSync(data, {
      filter: (f) => {
        if (f.name !== key) return false
        if (found || f.originalSize > 6000000) throw Error('size')
        found = true
        return true
      }
    })
    if (!files[key]?.length || files[key].length > 6000000) throw Error('invalid')
    const value = new TextDecoder('utf-8', { fatal: true }).decode(files[key])
    if (/<!DOCTYPE|<!ENTITY/i.test(value)) throw Error('invalid')
    return value
  } finally {
    await h.close()
  }
}
