import { mkdirSync } from 'node:fs'
import type { BrowserContextOptions } from 'playwright-core'
import { onScreen, openStage } from './browser.ts'
const out = process.argv[2] ?? 'shots/ui/real',
  time = Number(process.argv[3] ?? 6)
mkdirSync(out, { recursive: true })
const stage = await openStage(5233)

async function shoot(name: string, options: BrowserContextOptions) {
  const page = await stage.browser.newPage(options),
    snap = async (what: string) => {
      await page.waitForTimeout(900)
      await page.screenshot({ path: `${out}/${what}-${name}.png` })
    }
  page.on('pageerror', e => console.error(name, e.message))
  await page.goto(stage.url + '?seed=7')
  await onScreen(page, 'menu')
  await snap('menu')
  if (options.hasTouch) await page.tap('.page.menu .main')
  else await page.keyboard.press('Enter')
  await onScreen(page, 'play')
  await page.evaluate(n => {
    __shift.hold()
    __shift.run(n)
    __shift.hold(false)
  }, time)
  await snap('play')
  if (options.hasTouch) await page.tap('.halt')
  else await page.keyboard.press('KeyP')
  await onScreen(page, 'pause')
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
  await stage.close()
}
console.log('ok ', out)
