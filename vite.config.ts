import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vitest/config'

const files = resolve(import.meta.dirname, 'public'),
  manifest = join(files, 'local/manifest.json')
// What a clone of the private files holds besides the files the game reads. See AGENTS.md: it may never be in a build.
const RAW = ['.git', '.gitignore', 'raw', 'build', 'README.md']

/** Numbers and models shrink to half, and servers do not pack them by themselves. src/core/packed.ts unpacks them. */
const packed = new Map<string, Buffer>()
function pack(name: string, at: string): number {
  const data = readFileSync(at),
    small = gzipSync(data, { level: 9 })
  if (small.length > data.length * 0.9) return data.length
  packed.set(name, small)
  return small.length
}

/** How big every file in public/ is, so that the loading bar can tell the truth. In a build some of them are packed. */
function sizes(build: boolean) {
  const out: Record<string, number> = {}
  const walk = (dir: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (dir === join(files, 'local') && RAW.includes(f.name)) continue
      const at = join(dir, f.name)
      if (f.isDirectory()) walk(at)
      else if (f.isFile()) {
        const name = relative(files, at).split(sep).join('/')
        out[name] = build && /\.(bin|glb)$/.test(name) ? pack(name, at) : statSync(at).size
      }
    }
  }
  if (existsSync(files)) walk(files)
  return out
}
/** Names in public/local/manifest.json: a list, an object by name, or either of them under "files". Without the file, none. */
function local(): string[] {
  if (!existsSync(manifest)) return []
  const all = JSON.parse(readFileSync(manifest, 'utf8')) as { files?: object } | unknown[],
    at = 'files' in all && all.files ? all.files : all
  return Array.isArray(at) ? at.map(String) : Object.keys(at)
}

let out = ''
export default defineConfig(({ mode, command }) => ({
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  define:
    mode === 'test'
      ? { __SIZES__: '{}', __LOCAL__: '[]' }
      : { __SIZES__: JSON.stringify(sizes(command === 'build')), __LOCAL__: JSON.stringify(local()) },
  // The game also runs in a frame without an origin of its own, and there every file is a request from elsewhere.
  server: { cors: true },
  preview: { cors: true },
  plugins: [
    {
      name: 'files-of-the-build',
      apply: 'build',
      configResolved(c) {
        out = resolve(c.root, c.build.outDir)
      },
      closeBundle() {
        for (const f of RAW) rmSync(join(out, 'local', f), { recursive: true, force: true })
        for (const [name, data] of packed) if (existsSync(join(out, name))) writeFileSync(join(out, name), data)
      },
    },
  ],
  // Long simulations share the processor with everything else that runs.
  test: { include: ['test/**/*.test.ts'], testTimeout: 30000 },
}))
