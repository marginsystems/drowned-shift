// A reload as a strip of pictures, twelve moments a weapon: node tools/weapons/film.ts <out folder> [--moments=24] [weapon ...]
// The gun is empty, so that every stage is in it. dev/player.html, 960 x 600.
import { mkdirSync } from 'node:fs'
import { createServer } from 'vite'
import { launch, watch } from '../browser.ts'
import type { DevWindow } from './dev.d.ts'
declare const window: DevWindow
const [out = 'shots', ...only] = process.argv.slice(2).filter(a => !a.startsWith('--')),
  MOMENTS = +(process.argv.find(a => a.startsWith('--moments='))?.slice(10) ?? 12)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5213 }, logLevel: 'warn' })
await server.listen()
const browser = await launch(),
  bad: string[] = []
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
  watch(page, bad)
  await page.goto(server.resolvedUrls!.local[0] + 'dev/player.html?hold')
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
  for (const id of only.length ? only : await page.evaluate(() => Object.keys(window.dev.ctx.weapons.stats))) {
    const steps = await page.evaluate(id => {
      const { dev } = window,
        w = dev.ctx.weapons,
        all = w.stats[id].reload * 60
      dev.keys.clear()
      dev.ctx.player.reset()
      w.reset()
      w.give(id)
      dev.run(150)
      const s = w.slots[w.active]!
      s.mag = 0
      dev.keys.tap('reload')
      return Math.round(all)
    }, id)
    for (let i = 0; i < MOMENTS; i++) {
      await page.evaluate(
        n => {
          const { dev } = window
          for (let i = 0; i < n; i++) dev.advance(1 / 60, false)
          dev.run(1)
        },
        Math.round(steps / MOMENTS) - 1,
      )
      await page.screenshot({ path: `${out}/${id}-film-${String(i + 1).padStart(2, '0')}.png` })
    }
  }
  if (bad.length) throw new Error(bad.join('\n'))
  console.log('ok ')
} finally {
  await browser.close()
  await server.close()
}
