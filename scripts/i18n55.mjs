import ts from 'typescript'
import {
  readFileSync as read,
  readdirSync as files,
  writeFileSync as write,
  mkdirSync as mkdir,
  existsSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const tags = ['en-US', 'ko-KR']
const names = (v) =>
  [...v.matchAll(/\{\{(\w+)\}\}/g)]
    .map((a) => a[1])
    .sort()
    .join('|')
export function audit(root) {
  const errors = [],
    counts = { missing: 0, variables: 0, empty: 0, duplicates: 0, plural: 0, structure: 0, json: 0 },
    modules = {},
    registered = []
  const issue = (code, key) => {
    errors.push({ code, key })
    counts[code]++
  }
  function resource(file) {
    if (!existsSync(file)) {
      issue('structure', file)
      return {}
    }
    const source = read(file, 'utf8')
    let parsed
    try {
      parsed = JSON.parse(source)
    } catch {
      issue('json', file)
      return {}
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      issue('structure', file)
      return {}
    }
    const seen = new Set()
    for (const prop of ts.parseJsonText(file, source).statements[0].expression.properties) {
      const key = prop.name.text
      if (seen.has(key)) issue('duplicates', file + '.' + key)
      seen.add(key)
      const value = parsed[key]
      if (!/^[A-Za-z0-9_]+$/.test(key) || typeof value !== 'string') {
        issue('structure', file + '.' + key)
        delete parsed[key]
        continue
      }
      if (!value.trim()) issue('empty', file + '.' + key)
      if (value.replace(/\{\{\w+\}\}/g, '').match(/\{\{|\}\}/)) issue('variables', file + '.' + key)
      if (/_(one|other)$/.test(key)) {
        const other = key.replace(/_(one|other)$/, key.endsWith('_one') ? '_other' : '_one')
        if (
          !value.includes('{{count}}') ||
          !Object.hasOwn(parsed, other) ||
          names(value) !== names(String(parsed[other]))
        )
          issue('plural', file + '.' + key)
      }
    }
    return parsed
  }
  const list = new Set([
    'base',
    ...tags.flatMap((t) =>
      files(join(root, 'locales', t))
        .filter((n) => n.endsWith('.json'))
        .map((n) => n.slice(0, -5))
    )
  ])
  const flat = new Set()
  for (const mod of list) {
    const [en, ko] = tags.map((t) =>
      resource(mod === 'base' ? join(root, t.slice(0, 2) + '.json') : join(root, 'locales', t, mod + '.json'))
    )
    const keys = new Set([...Object.keys(en), ...Object.keys(ko)])
    const m = (modules[mod] = { total: keys.size, en: 0, ko: 0 })
    for (const k of keys) {
      const id = mod + '.' + k
      if (['base', 'region', 'accessibility', 'recovery', 'guidance', 'canvas', 'scene3d'].includes(mod)) {
        if (flat.has(k)) issue('duplicates', id)
        flat.add(k)
      }
      registered.push(id)
      if (!Object.hasOwn(en, k) || !Object.hasOwn(ko, k)) issue('missing', id)
      else if (names(en[k]) !== names(ko[k])) issue('variables', id)
      if (en[k]?.trim?.()) m.en++
      if (ko[k]?.trim?.()) m.ko++
    }
  }
  const sum = (k) => Object.values(modules).reduce((n, v) => n + v[k], 0)
  return {
    totals: { total: sum('total'), en: sum('en'), ko: sum('ko'), ...counts },
    errors,
    modules,
    registered
  }
}
function scan() {
  const hardcoded = [],
    accessibility = [],
    words = new Set(),
    categories = {}
  const counts = (k) => {
    categories[k] = (categories[k] ?? 0) + 1
  }
  for (const path of files('src', { recursive: true }).filter((n) => /\.tsx?$/.test(n))) {
    const file = 'src/' + path.replaceAll('\\', '/')
    const src = read(file, 'utf8')
    for (const token of src.match(/[\w]+/g) ?? []) words.add(token)
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true)
    const record = (n, value, kind, out = hardcoded) => {
      const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1
      out.push({ file, line, kind, value: value.trim().slice(0, 100) })
    }
    function visit(n) {
      if (ts.isStringLiteralLike(n) && /[a-zA-Z가-힣]/.test(n.text)) {
        const category = /prompt|script\/generate/i.test(file)
          ? 'prompt/code'
          : /\.tsx$/.test(file)
            ? 'renderer'
            : file.startsWith('src/main/')
              ? 'main'
              : file.startsWith('src/preload/')
                ? 'preload'
                : file.startsWith('src/shared/')
                  ? 'schema/content/logic'
                  : 'renderer services'
        counts(category)
        if (
          ts.isCallExpression(n.parent) &&
          /^(alert|confirm|prompt|notify)$/.test(n.parent.expression.getText())
        )
          record(n, n.text, 'dialog')
        if (
          ts.isPropertyAssignment(n.parent) &&
          /^(message|detail|title|buttons|label|tooltip)$/.test(n.parent.name.getText()) &&
          /[a-z가-힣] [a-z가-힣]/i.test(n.text)
        )
          record(n, n.text, 'possible copy/data')
        if (
          ts.isJsxAttribute(n.parent) &&
          /^(aria-label|aria-description|title|alt|placeholder)$/.test(n.parent.name.getText())
        )
          record(n, n.text, n.parent.name.getText())
      }
      if (ts.isJsxText(n) && /[a-zA-Z가-힣]/.test(n.text)) record(n, n.text, 'JSX')
      if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
        const tag = n.tagName.getText(),
          attrs = n.attributes.properties.map((p) => p.name?.getText())
        if (tag === 'img' && !attrs.includes('alt')) record(n, tag, 'missing alt', accessibility)
        if (
          tag === 'button' &&
          !attrs.some((k) => ['title', 'aria-label', 'aria-labelledby'].includes(k)) &&
          (!ts.isJsxElement(n.parent) ||
            !n.parent.children.some(
              (c) =>
                ts.isJsxExpression(c) || (ts.isJsxText(c) && /[\w가-힣]/.test(c.text)) || ts.isJsxElement(c)
            ))
        )
          record(n, tag, 'check name', accessibility)
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  return { hardcoded, accessibility, categories, words }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { registered, ...report } = audit('src/renderer/src/i18n')
  const { words, ...scanResult } = scan()
  const unused = registered.filter((id) => !words.has(id.split('.')[1].replace(/_(one|other)$/, '')))
  const summary = {
    ...report.totals,
    unusedCandidates: unused.length,
    uiCandidates: scanResult.hardcoded.length,
    accessibilityCandidates: scanResult.accessibility.length
  }
  console.log(summary)
  if (report.errors.length) console.error(report.errors.slice(0, 20))
  const op = process.argv[2]
  if (op === 'report' || op === 'extract') {
    mkdir('reports', { recursive: true })
    const data = op === 'report' ? { summary, ...report, unused, ...scanResult } : scanResult
    write('reports/i18n-' + op + '.json', JSON.stringify(data, null, 2) + '\n')
  }
  if (report.errors.length) process.exitCode = 1
}
