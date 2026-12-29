import ts from 'typescript'
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
const scripts = readdirSync('src', { recursive: true })
  .filter((p) => /\.tsx?$/.test(p))
  .map((f) => 'src/' + f.replaceAll('\\', '/'))
const controls = [],
  terms = {},
  ipc = [],
  findings = []
const patterns = [
  /TODO|FIXME|HACK|NOT_IMPLEMENTED|not implemented|coming soon/i,
  /placeholder/i,
  /\b(mock|dummy|fake|stub|simulated)\b/i,
  /\b(sample|demo|temporary)\b/i,
  /\bdisabled\b/i,
  /return null/,
  /=>\s*\{\s*\}/,
  /hardcoded|simulated progress/i
]
for (const path of scripts) {
  const body = readFileSync(path, 'utf8'),
    src = ts.createSourceFile(path, body, ts.ScriptTarget.Latest, true)
  for (const [i, line] of body.split(/\r?\n/).entries()) {
    for (const pattern of patterns) {
      if (!pattern.test(line)) continue
      terms[pattern.source] = (terms[pattern.source] ?? 0) + 1
      if ([patterns[0], patterns[2], patterns[6], patterns[7]].includes(pattern))
        findings.push({ path, line: i + 1, term: pattern.source, source: line.trim().slice(0, 112) })
    }
    if (path.startsWith('src/main/') && /ipcMain\.(on|handle)\(/.test(line))
      ipc.push({ path, line: i + 1, call: line.trim().slice(0, 110) })
  }
  if (!path.endsWith('tsx')) continue
  function walk(n) {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const tag = n.tagName.getText(src)
      const attrs = n.attributes.properties
      const names = attrs.map((a) => (ts.isJsxSpreadAttribute(a) ? '...' : a.name.getText(src)))
      const events = names.filter((k) => /^on[A-Z]/.test(k))
      if (
        events.length ||
        /^(button|a|input|select|textarea|Button|Toggle|Slider|IconButton|MenuItem|Tab|Switch|Range)$/.test(
          tag
        )
      ) {
        const line = src.getLineAndCharacterOfPosition(n.getStart()).line + 1
        const empty = attrs.some(
          (a) =>
            !ts.isJsxSpreadAttribute(a) &&
            events.includes(a.name.getText(src)) &&
            /=>\s*\{\s*\}/.test(a.getText(src))
        )
        const disposition = empty
          ? 'inspect-empty'
          : events.length
            ? 'bound'
            : names.includes('...')
              ? 'spread'
              : names.includes('disabled') || names.includes('readOnly')
                ? 'guarded'
                : names.includes('href')
                  ? 'link'
                  : 'inspect-parent'
        controls.push({ path, line, tag, events, disposition })
      }
    }
    ts.forEachChild(n, walk)
  }
  walk(src)
}
const counts = Object.fromEntries(
  [...new Set(controls.map((c) => c.disposition))].map((k) => [
    k,
    controls.filter((c) => c.disposition === k).length
  ])
)
mkdirSync('reports', { recursive: true })
writeFileSync(
  process.argv.includes('--qa') ? 'qa-results/inventory/ui-audit.json' : 'reports/ui-audit.json',
  JSON.stringify(
    {
      method:
        'TypeScript JSX call sites, not runtime clicks. Repeated rows count once per source expression.',
      scripts: scripts.length,
      counts,
      terms,
      ipc,
      findings,
      controls
    },
    null,
    2
  )
)
console.log(scripts.length, counts, terms, ipc.length)
console.log(
  findings
    .filter((x) => !x.source.includes('catch('))
    .slice(0, 34)
    .map((x) => [x.path, x.line, x.source])
)
console.log(
  controls
    .filter(
      (x) => x.disposition === 'inspect-empty' || (x.tag === 'button' && x.disposition === 'inspect-parent')
    )
    .map((x) => [x.path, x.line])
    .slice(0, 40)
)
