// Pictures of the interface over the real game. node tools/ui/real.ts [folder] [seconds of play]
import { mkdirSync } from 'node:fs'
import type { BrowserContextOptions } from 'playwright-core'
import { createServer } from 'vite'
import { launch } from './browser.ts'
const out = process.argv[2] ?? 'shots/ui/real',
  time = Number(process.argv[3] ?? 6)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5233 }, logLevel: 'warn' })
await server.listen()
const browser = await launch().catch(async e => {
  await server.close()
  throw e
})
async function shoot(name: string, options: BrowserContextOptions) {
  const page = await browser.newPage(options),
    on = (s: string) =>
      page.waitForFunction(s => document.body.dataset.screen === s, s, { timeout: 60000, polling: 50 }),
    snap = async (what: string) => {
      await page.waitForTimeout(900)
      await page.screenshot({ path: `${out}/${what}-${name}.png` })
    }
  page.on('pageerror', e => console.error(name, e.message))
  await page.goto(server.resolvedUrls!.local[0] + '?seed=7')
  await on('menu')
  await snap('menu')
  if (options.hasTouch) await page.tap('.page.menu .main')
  else await page.keyboard.press('Enter')
  await on('play')
  await page.evaluate(n => {
    __shift.hold()
    __shift.run(n)
    __shift.hold(false)
  }, time)
  await snap('play')
  if (options.hasTouch) await page.tap('.halt')
  else await page.keyboard.press('KeyP')
  await on('pause')
  await snap('pause')
  await page.close()
}
try {
  await Promise.all(
    (
      [
        ['1440', { viewport: { width: 1440, height: 900 } }],
        ['1280', { viewport: { width: 1280, height: 720 } }],
        ['844', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
      ] as [string, BrowserContextOptions][]
    ).map(a => shoot(...a)),
  )
} finally {
  await browser.close()
  await server.close()
}
console.log('ok ', out)
