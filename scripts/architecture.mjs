import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path/posix'
import ts from 'typescript'

const paths = new Set(
  readdirSync('src', { recursive: true })
    .filter((p) => /\.tsx?$/.test(p))
    .map((p) => 'src/' + p.replaceAll('\\', '/')),
)
const graph = new Map()
const problems = new Set()
const sharedFeatures = new Set([
  'statistiche/allenamenti',
  'calendario/partite',
  'distinte/piazzati',
  'impostazioni/classifica',
])
for (const path of paths) {
  const edges = new Set()
  graph.set(path, edges)
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
  function visit(node) {
    let spec
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) spec = node.moduleSpecifier
    if (ts.isExportDeclaration(node) && !node.isTypeOnly) spec = node.moduleSpecifier
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
      spec = node.arguments[0]
    if (spec && ts.isStringLiteral(spec) && spec.text.startsWith('.')) {
      const base = join(dirname(path), spec.text)
      const target = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
        .map((ext) => base + ext)
        .find((p) => paths.has(p))
      if (target) {
        edges.add(target)
        const [, area, name] = path.split('/')
        const [, dest, other] = target.split('/')
        if (
          (['core', 'shared', 'data'].includes(area) && ['features', 'app'].includes(dest)) ||
          (area === 'features' &&
            dest === 'features' &&
            name !== other &&
            !sharedFeatures.has(name + '/' + other))
        )
          problems.add('Dipendenza non prevista ' + path + ' → ' + target)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}
const visited = new Set()
const stack = []
function check(p) {
  if (stack.includes(p)) return problems.add('Ciclo ' + [...stack.slice(stack.indexOf(p)), p].join(' → '))
  if (visited.has(p)) return
  visited.add(p)
  stack.push(p)
  for (const dep of graph.get(p)) check(dep)
  stack.pop()
}
check('src/main.tsx')
for (const p of paths) {
  if (!visited.has(p) && !p.endsWith('.d.ts') && !p.endsWith('/types.ts'))
    problems.add('Modulo non raggiungibile ' + p)
}
if (problems.size) throw Error([...problems].join('\n'))
console.log(paths.size + ' moduli verificati')
