import { z } from 'zod'
import { strToU8, zipSync } from 'fflate'
export function xlsx(raw: string, name: 'Storyboard' | 'Data' = 'Storyboard') {
  const rows = z
    .array(z.array(z.string().max(32767)).max(26))
    .max(50000)
    .parse(JSON.parse(raw))
  const root = 'http://schemas.openxmlformats.org/',
    rel = root + 'officeDocument/2006/relationships',
    sheet = root + 'spreadsheetml/2006/main'
  const links = (type: string, target: string) =>
    strToU8(
      '<Relationships xmlns="' +
        root +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        rel +
        '/' +
        type +
        '" Target="' +
        target +
        '"/></Relationships>'
    )
  return Buffer.from(
    zipSync({
      '[Content_Types].xml': strToU8(
        '<Types xmlns="' +
          root +
          'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
      ),
      '_rels/.rels': links('officeDocument', 'xl/workbook.xml'),
      'xl/_rels/workbook.xml.rels': links('worksheet', 'worksheets/sheet1.xml'),
      'xl/workbook.xml': strToU8(
        '<workbook xmlns="' +
          sheet +
          '" xmlns:r="' +
          rel +
          '"><sheets><sheet name="' +
          name +
          '" sheetId="1" r:id="rId1"/></sheets></workbook>'
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        '<worksheet xmlns="' +
          sheet +
          '"><sheetData>' +
          rows
            .map(
              (row, i) =>
                '<row r="' +
                (i + 1) +
                '">' +
                row
                  .map(
                    (s, j) =>
                      '<c r="' +
                      String.fromCharCode(65 + j) +
                      (i + 1) +
                      '" t="inlineStr"><is><t xml:space="preserve">' +
                      s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') +
                      '</t></is></c>'
                  )
                  .join('') +
                '</row>'
            )
            .join('') +
          '</sheetData></worksheet>'
      )
    })
  )
}
