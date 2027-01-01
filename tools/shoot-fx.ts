// Pictures of every effect in the test room, in shots/. Uses the dev server.
import { mkdirSync } from 'node:fs'
import { createServer } from 'vite'
import { launch, watch } from './browser.ts'
/** What dev/fx.ts leaves on its window. */
interface Room {
  dev: { acts: Record<string, () => void>; hold(): void; run(seconds: number): void }
}
mkdirSync('shots', { recursive: true })
const server = await createServer({ server: { port: 5230, hmr: false }, logLevel: 'warn' })
await server.listen()
const browser = await launch(),
  bad: string[] = [],
  only = process.argv.slice(2)
const scenes: Record<string, [string, number][]> = {
  one: [['one', 0.017]],
  near: [
    ['near', 0],
    ['row', 0.8],
  ],
  far: [
    ['far', 0],
    ['rowB', 0.8],
  ],
  cases: [
    ['one', 0.1],
    ['one', 0.1],
    ['one', 0.25],
  ],
  shoot: [['shoot', 0.03]],
  marks: [
    ['shoot', 0.25],
    ['shoot', 0.25],
    ['pump', 1.5],
  ],
  dust: [['shoot', 0.16]],
  pump: [['pump', 0.02]],
  flare: [['flare', 0.7]],
  blast: [['flare', 0.05]],
  after: [['flare', 4]],
  knife: [['knife', 0.05]],
  hit: [['hit', 0.09]],
  gib: [['gib', 0.3]],
  gibbed: [['gib', 2.5]],
  board: [['board', 0.25]],
  hurt: [['hurt', 0.12]],
  low: [['low', 1]],
  over: [['over', 2.5]],
  sea: [
    ['sea', 9],
    ['hurt', 0.4],
  ],
  cold: [['cold', 6]],
  small: [
    ['quality', 0.1],
    ['shoot', 0.03],
  ],
}
try {
  await Promise.all(
    Object.entries(scenes)
      .filter(([n]) => !only.length || only.includes(n))
      .map(async ([name, acts]) => {
        const page = await browser.newPage({ viewport: { width: 1200, height: 675 } })
        watch(page, bad)
        await page.goto(server.resolvedUrls!.local[0] + 'dev/fx.html')
        await page.waitForFunction(() => (window as Partial<Room>).dev, null, { timeout: 60000 })
        await page.evaluate(acts => {
          const dev = (window as Partial<Room>).dev!
          document.querySelector('#keys')!.remove()
          dev.hold()
          dev.run(0.5)
          for (const [a, s] of acts) {
            dev.acts[a]()
            dev.run(s)
          }
        }, acts)
        await page.screenshot({ path: `shots/fx-${name}.png` })
        await page.close()
      }),
  )
  console.log(bad.length ? bad.join('\n') : 'no errors')
} finally {
  await browser.close()
  await server.close()
}
