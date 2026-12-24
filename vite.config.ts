import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { defineConfig } from 'vitest/config'

const files = resolve(import.meta.dirname, 'public'), manifest = join(files, 'local/manifest.json')
// What a clone of the private files holds besides the files the game reads. See AGENTS.md: it may never be in a build.
const RAW = ['.git', '.gitignore', 'raw', 'build', 'README.md']

/** How big every file in public/ is, so that the loading bar can tell the truth. */
function sizes() {
  const out: Record<string, number> = {}
  const walk = (dir: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (dir === join(files, 'local') && RAW.includes(f.name)) continue
      const at = join(dir, f.name)
      if (f.isDirectory()) walk(at); else if (f.isFile()) out[relative(files, at).split(sep).join('/')] = statSync(at).size
    }
  }
  if (existsSync(files)) walk(files)
  return out
}
/** Names in public/local/manifest.json: a list, an object by name, or either of them under "files". Without the file, none. */
function local(): string[] {
  if (!existsSync(manifest)) return []
  const all = JSON.parse(readFileSync(manifest, 'utf8')), at = all.files ?? all
  return Array.isArray(at) ? at.map(String) : Object.keys(at)
}

export default defineConfig(({ mode }) => ({
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  define: mode === 'test' ? { __SIZES__: '{}', __LOCAL__: '[]' } : { __SIZES__: JSON.stringify(sizes()), __LOCAL__: JSON.stringify(local()) },
  // The game also runs in a frame without an origin of its own, and there every file is a request from elsewhere.
  server: { cors: true }, preview: { cors: true },
  plugins: [{ name: 'without-raw-files', apply: 'build', closeBundle() { for (const f of RAW) rmSync(resolve(import.meta.dirname, 'dist/local', f), { recursive: true, force: true }) } }],
  // A shared runner is several times slower than a desk: a long random run must not fail for that. A hang still does.
  test: { include: ['test/**/*.test.ts'], testTimeout: 60_000 },
}))
