import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import ts from 'typescript'

export type Sources = ReadonlyMap<string, string>

const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/
const PLAIN = /\.(?:[cm]?js|jsx)$/
const MOST_LINES = 1000
const KEPT = /^(?:\/\*|<!--|\/\/|#)[\s*!#]*(?:@?licen[cs]e|(?:©\s*)?copyright|SPDX|CC(?:0| BY)\b|SIL Open Font)/i
const YAML = /(?<=^\s*|[:-]\s+|[,[{]\s*)(?:"(?:\\[\s\S]|[^"\\])*"|'(?:''|[^'])*')|(?<=^|\s)#[^\n]*/gm
const STRING_OR_COMMENT: Readonly<Record<string, RegExp>> = {
  css: /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g,
  glsl: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
  html: /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g,
  sh: /\\.|"(?:\\[\s\S]|[^"\\])*"|'[^']*'|(?<=^|[\s;&|()])#[^\n]*/gm,
  yml: YAML,
  yaml: YAML,
  py: /("{3}|'{3})(?:\\[\s\S]|[^\\])*?\1|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g,
}
const SHADERS = /^(?:src|dev)\/.+\.ts$/
const REMARK = /(?<![:/])\/\/|\/\*/g
const NOT_OURS = /^(?:\.claude|dist|node_modules|public)\//
const TEST = /\.(?:test|spec)\.[a-z]+$/
const RUNS = /^test\/(?!.*\.config\.).+\.test\.ts$/

const ending = (file: string): string => posix.extname(file).slice(1)
const isWritten = (file: string): boolean => CODE.test(file) || ending(file) in STRING_OR_COMMENT

export function plainScripts(files: Iterable<string>): string[] {
  return [...files]
    .filter(file => PLAIN.test(file))
    .map(file => `${file} is plain JavaScript. Write it as strict TypeScript: node runs .ts files directly.`)
}

export function lostTests(files: Iterable<string>): string[] {
  return [...files]
    .filter(file => TEST.test(file) && !RUNS.test(file))
    .map(file => `${file} never runs. Tests are test/<folder>/<name>.test.ts.`)
}

export function longFiles(sources: Sources): string[] {
  return [...sources].flatMap(([file, text]) => {
    const lines = text.trimEnd().split('\n').length
    return lines > MOST_LINES
      ? [`${file} has ${lines} lines. Split it by what its parts do, ${MOST_LINES} is the most.`]
      : []
  })
}

export function comments(sources: Sources): string[] {
  return [...sources].flatMap(([file, text]) => {
    const pattern = STRING_OR_COMMENT[ending(file)]
    if (!pattern) return []
    return [...text.matchAll(pattern)]
      .filter(({ 0: found, index }) => {
        const shebang = index === 0 && found.startsWith('#!')
        return /^(?:\/\*|\/\/|<!--|#)/.test(found) && !shebang && !KEPT.test(found)
      })
      .map(({ index }) => {
        const line = text.slice(0, index).split('\n').length
        return `${file}:${line} has a comment. Names and tests carry the meaning, reasons go to docs/notes.`
      })
  })
}

export function shaderComments(sources: Sources): string[] {
  return [...sources].flatMap(([file, text]) => {
    if (!SHADERS.test(file)) return []
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest)
    const found: string[] = []
    const visit = (node: ts.Node): void => {
      if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node))
        for (const { index } of node.getText(source).matchAll(REMARK)) {
          const line = source.getLineAndCharacterOfPosition(node.getStart(source) + index).line + 1
          found.push(`${file}:${line} has a comment inside a text. What a shader needs explained goes to docs/notes.`)
        }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return found
  })
}

function importsOf(file: string, text: string): string[] {
  const found: string[] = []
  const add = (from: ts.Node | undefined): void => {
    if (from && ts.isStringLiteralLike(from) && from.text.startsWith('.')) found.push(from.text)
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) add(node.moduleSpecifier)
    if (ts.isExportDeclaration(node) && !node.isTypeOnly) add(node.moduleSpecifier)
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0])
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest))
  return found
}

const BUNDLED: ts.CompilerOptions = { moduleResolution: ts.ModuleResolutionKind.Bundler }

export function circles(sources: Sources): string[] {
  const found: string[] = []
  const done = new Set<string>()
  const host: ts.ModuleResolutionHost = {
    fileExists: path => sources.has(path.slice(1)),
    readFile: path => sources.get(path.slice(1)),
  }
  const visit = (file: string, path: readonly string[]): void => {
    const start = path.indexOf(file)
    if (start >= 0) found.push(`These files import each other: ${[...path.slice(start), file].join(' -> ')}`)
    if (start >= 0 || done.has(file)) return
    for (const named of importsOf(file, sources.get(file) ?? '')) {
      const next = ts.resolveModuleName(named, `/${file}`, BUNDLED, host).resolvedModule
      if (next) visit(next.resolvedFileName.slice(1), [...path, file])
    }
    done.add(file)
  }
  for (const file of sources.keys()) visit(file, [])
  return found
}

function main(): void {
  const root = resolve(import.meta.dirname, '..')
  const all = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\0')
    .filter(file => existsSync(join(root, file)))
  const files = all.filter(file => isWritten(file) && !NOT_OURS.test(file))
  const sources: Sources = new Map(files.map(file => [file, readFileSync(join(root, file), 'utf8')]))
  const code: Sources = new Map([...sources].filter(([file]) => CODE.test(file)))
  const problems = [
    ...plainScripts(all),
    ...lostTests(files),
    ...longFiles(sources),
    ...comments(sources),
    ...shaderComments(code),
    ...circles(code),
  ]
  for (const problem of problems) console.error(problem)
  if (problems.length > 0) process.exitCode = 1
  else console.log(`${files.length} source files checked`)
}

if (import.meta.main) main()
