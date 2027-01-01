// Pictures of a gun file on the bench of dev/guns.html, all sides and from close by: node tools/weapons/models/look.ts <gun.glb> <out folder> [name of a view ...]
import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import type { Browser } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import { launch, watch } from '../../browser.ts'
type View = [at: number[], from: number[], wide: number]
/** dev/guns.ts makes it. */
declare const bench: { look(...v: View): void }
const [file, out = 'shots', ...only] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
mkdirSync('public/local', { recursive: true })
const here = `public/local/bench-${process.pid}.glb`,
  bad: string[] = [] // git does not see this folder
const VIEWS: Record<string, View> = {
  left: [[0, 0.01, -0.16], [-1, 0.1, 0], 1.03],
  right: [[0, 0.01, -0.16], [1, 0.1, 0], 1.03],
  top: [[0, 0.01, -0.16], [-0.12, 1, 0.02], 1.03],
  under: [[0, 0, -0.16], [-0.25, -1, 0.05], 1.03],
  receiver: [[0, 0.01, -0.1], [-1, 0.12, 0.1], 0.24],
  other: [[0, 0.01, -0.1], [1, 0.15, 0.1], 0.24],
  shoulder: [[0, 0.02, -0.1], [-0.55, 0.6, 0.9], 0.3],
  barrel: [[0, 0.02, -0.25], [-1, 0.35, -0.1], 0.26],
  front: [[0, 0.015, -0.6], [-0.5, 0.25, -1], 0.2],
  muzzle: [[0, 0.03, -0.64], [-0.12, 0.08, -1], 0.07],
  belly: [[0, -0.01, -0.1], [-0.55, -1, 0.35], 0.26],
  grip: [[0, 0, 0.07], [-0.9, 0.6, 0.35], 0.26],
  shell: [[-0.03, -0.12, -0.08], [-1, 0.25, 0.5], 0.09],
  head: [[-0.03, -0.12, -0.08], [-0.6, 0.35, 1], 0.09],
}
let server: ViteDevServer | undefined, browser: Browser | undefined
try {
  copyFileSync(file, here)
  server = await createServer({ server: { port: 5231 + (process.pid % 500) }, logLevel: 'error' })
  await server.listen()
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  watch(page, bad)
  await page.goto(`${server.resolvedUrls!.local[0]}dev/guns.html?file=/${here.replace('public/', '')}`)
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
  for (const name of only.length ? only : Object.keys(VIEWS)) {
    await page.evaluate(v => bench.look(...v), VIEWS[name])
    await page.screenshot({ path: `${out}/${name}.png` })
  }
  if (bad.length) throw new Error([...new Set(bad)].join('\n'))
} finally {
  await browser?.close()
  await server?.close()
  rmSync(here, { force: true })
}
