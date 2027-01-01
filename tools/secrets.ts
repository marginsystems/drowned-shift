import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export interface Finding {
  file: string
  line: number
  what: string
}

const KEYS: readonly (readonly [what: string, shape: RegExp])[] = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['a GitHub token', /\b(?:gh[opsur]_\w{36,}|github_pat_\w{50,})/],
  ['an AWS key', /\bA(?:KIA|SIA)[A-Z\d]{16}\b/],
  ['an API key', /\bsk-[\w-]{32,}/],
  ['a Google key', /\bAIza[\w-]{35}/],
  ['a Slack token', /\bxox[abprs]-[\w-]{10,}/],
  ['a payment key', /\b[rs]k_(?:live|test)_\w{16,}/],
]
const PRIVATE: readonly (readonly [what: string, name: RegExp])[] = [
  ['a file of the private recordings', /^public\/local\/|\.(?:fbx|bvh)$/i],
  ['a file with settings for one computer', /(?:^|\/)\.env(?:\.|$)/],
]

export function secretsIn(file: string, text: string): Finding[] {
  return text
    .split('\n')
    .flatMap((line, i) => KEYS.filter(([, shape]) => shape.test(line)).map(([what]) => ({ file, line: i + 1, what })))
}

export function privateFiles(files: readonly string[]): Finding[] {
  return files.flatMap(file => PRIVATE.filter(([, name]) => name.test(file)).map(([what]) => ({ file, line: 1, what })))
}

function main(): void {
  const root = resolve(import.meta.dirname, '..')
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
  const found = privateFiles(files)
  for (const file of files) {
    const data = readFileSync(join(root, file))
    if (!data.subarray(0, 8000).includes(0)) found.push(...secretsIn(file, data.toString('utf8')))
  }
  for (const { file, line, what } of found) console.error(`${file}:${line} holds ${what}`)
  if (found.length > 0) process.exitCode = 1
  else console.log(`${files.length} files, none holds a key or a private recording`)
}

if (import.meta.main) main()
