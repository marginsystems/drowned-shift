// Pictures of every screen of the interface with a pretend game behind it: node tools/ui/shots.ts [folder] [screen...]
import { mkdirSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.ts'
const [out = 'shots/ui', ...only] = process.argv.slice(2)
const SIZES = [
  [1440, 900],
  [1280, 720],
  [844, 390],
]
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5231 }, logLevel: 'warn' })
await server.listen()
const browser = await launch().catch(async e => {
    await server.close()
    throw e
  }),
  bad: string[] = []
try {
  await Promise.all(
    SIZES.map(async ([width, height]) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: height < 480,
        isMobile: height < 480,
      })
      page.on('pageerror', e => bad.push(e.message))
      page.on('console', m => {
        if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url)
      })
      for (const screen of only.length ? only : ['loading', 'menu', 'settings', 'controls', 'play', 'pause', 'over']) {
        await page.goto(`${server.resolvedUrls!.local[0]}dev/ui.html?screen=${screen}${height < 480 ? '&thumbs' : ''}`)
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
  await browser.close()
  await server.close()
}
if (bad.length) {
  console.error(bad.join('\n'))
  process.exit(1)
}
console.log('ok  ' + out)
