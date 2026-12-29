import ts from 'typescript'
import { readFileSync as read, readdirSync, writeFileSync as write } from 'node:fs'
import { posix } from 'node:path'
const files = readdirSync('src', { recursive: true })
  .map((x) => 'src/' + x.replaceAll('\\', '/'))
  .filter((f) => /\.tsx?$/.test(f))
const code = new Set(files),
  edges = new Map(),
  duplicates = new Map(),
  any = [],
  unresolved = [],
  model = [],
  controls = []
const target = (file, spec) => {
  const base = posix.join(posix.dirname(file), spec)
  return [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx'].find((p) => code.has(p))
}
for (const file of files) {
  const text = read(file, 'utf8'),
    source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const imports = []
  edges.set(file, imports)
  function walk(n) {
    const pos = () => ({ file, line: source.getLineAndCharacterOfPosition(n.getStart()).line + 1 })
    if (
      (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) &&
      n.moduleSpecifier &&
      ts.isStringLiteral(n.moduleSpecifier) &&
      !n.isTypeOnly &&
      !n.importClause?.isTypeOnly
    ) {
      const list = n.importClause?.namedBindings ?? n.exportClause
      if (!n.importClause?.name && list?.elements?.length && list.elements.every((e) => e.isTypeOnly)) return
      const spec = n.moduleSpecifier.text
      if (spec.startsWith('.') && !/\.(css|json|svg|png|html)$|\?/.test(spec)) {
        const dep = target(file, spec)
        if (dep) imports.push(dep)
        else unresolved.push({ ...pos(), spec })
      }
    }
    if (n.kind === ts.SyntaxKind.AnyKeyword) any.push(pos())
    if (ts.isFunctionDeclaration(n) && n.body && n.body.getWidth() > 200) {
      const k = n.body.getText(source)
      if (!duplicates.has(k)) duplicates.set(k, [])
      duplicates.get(k).push({ ...pos(), name: n.name?.getText(source) })
    }
    if (
      ts.isJsxAttribute(n) &&
      n.name.getText(source) === 'onClick' &&
      n.initializer &&
      ts.isJsxExpression(n.initializer)
    ) {
      const body = n.initializer.expression?.getText(source) || ''
      if (/^\s*\([^)]*\)\s*=>\s*(?:\{\s*\}|console\.log\([^)]*\))\s*$/.test(body)) controls.push(pos())
    }
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'useEffect')
      model.push(pos())
    ts.forEachChild(n, walk)
  }
  walk(source)
}
let index = 0
const low = new Map(),
  idx = new Map(),
  stack = [],
  inStack = new Set(),
  cycles = []
function visit(v) {
  idx.set(v, index)
  low.set(v, index++)
  stack.push(v)
  inStack.add(v)
  for (const w of edges.get(v)) {
    if (!idx.has(w)) {
      visit(w)
      low.set(v, Math.min(low.get(v), low.get(w)))
    } else if (inStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)))
  }
  if (idx.get(v) === low.get(v)) {
    const group = []
    while (stack.length) {
      const w = stack.pop()
      group.push(w)
      inStack.delete(w)
      if (w === v) break
    }
    if (group.length > 1) cycles.push(group)
  }
}
for (const file of files) if (!idx.has(file)) visit(file)
const clones = [...duplicates.values()].filter((v) => v.length > 1)
const summary = {
  sources: files.length,
  explicitAny: any.length,
  largeDuplicateFunctions: clones.length,
  emptyOrLogClicks: controls.length,
  useEffects: model.length,
  cycles: cycles.map((x) => x.length),
  unresolved: unresolved.length
}
console.log(summary)
write(
  'qa-results/inventory/imports.json',
  JSON.stringify({ summary, any, clones, controls, cycles, unresolved, model }, null, 2)
)
