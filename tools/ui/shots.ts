import { mkdirSync } from 'node:fs'
import { openStage } from './browser.ts'
const [out = 'shots/ui', ...only] = process.argv.slice(2)
const SIZES = [
  [1440, 900],
  [1280, 720],
  [844, 390],
]
mkdirSync(out, { recursive: true })
const stage = await openStage(5231),
  bad: string[] = []
try {
  await Promise.all(
    SIZES.map(async ([width, height]) => {
      const page = await stage.browser.newPage({
        viewport: { width, height },
        hasTouch: height < 480,
        isMobile: height < 480,
      })
      page.on('pageerror', e => bad.push(e.message))
      page.on('console', m => {
        if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url)
      })
      for (const screen of only.length ? only : ['loading', 'menu', 'settings', 'controls', 'play', 'pause', 'over']) {
        await page.goto(`${stage.url}dev/ui.html?screen=${screen}${height < 480 ? '&thumbs' : ''}`)
        await page.evaluate(() => document.fonts.ready)
        await page.evaluate(s => {
          if (s === 'play') window.fake.hold()
        }, screen)
        await page.waitForTimeout(screen === 'over' ? 3000 : 1500)
        if (screen === 'play') {
          await page.evaluate(() => window.fake.busy())
          await page.waitForTimeout(700)
        }
        await page.screenshot({ path: `${out}/${screen}-${width}.png` })
      }
      await page.close()
    }),
  )
} finally {
  await stage.close()
}
if (bad.length) {
  console.error(bad.join('\n'))
  process.exit(1)
}
console.log('ok  ' + out)
