// Takes pictures of the stations in dev/stations.html: node tools/stations/look.ts <folder> [name ...]. Pictures go to shots/, which git ignores.
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import type { WebGLRenderer } from 'three'
import { createServer } from 'vite'
import type { Fake } from '../../test/stations/fake.ts'
type Cam = [x: number, y: number, z: number, yaw: number, pitch: number]
/** What dev/stations.ts leaves on the window of its page. */
interface Stage {
  fake: Fake
  renderer: WebGLRenderer
  buttons: Record<string, () => void>
  at(...cam: Cam): void
  play(seconds: number): void
  nail(id: string | null): void
  draw(): void
}
/** It runs in the page, so it goes there as text. code() is for one with a number in it. */
type Act = string | ((s: Stage) => void)
declare const window: Window & { stations: Stage }
const code = (body: string): Act => `s => { ${body} }`
const [folder = 'shots/stations', ...only] = process.argv.slice(2),
  P = Math.PI
// name: camera, then what happens before the picture.
const shots: Record<string, [cam: Cam, act: Act]> = {
  hall: [[-3, 1.65, 6, 0.0, -0.05], () => {}],
  boards: [[-6.4, 1.65, -4.6, 0, -0.1], () => {}],
  'boards-near': [[-5.6, 1.6, -5.9, 0.5, -0.15], () => {}],
  'boards-pull': [
    [-6.4, 1.65, -4.4, 0, -0.1],
    s => {
      s.buttons['somebody at it']()
      s.play(1.4)
      s.buttons['push one in']()
      s.play(0.18)
    },
  ],
  'boards-floor': [
    [-6.4, 1.65, -4.2, 0, -0.35],
    s => {
      for (let i = 0; i < 4; i++) {
        s.fake.tear('w2', true)
        s.play(0.5)
      }
      s.play(2)
    },
  ],
  'boards-nail': [
    [-6.4, 1.65, -5.2, 0, -0.1],
    s => {
      s.fake.tear('w2')
      s.fake.tear('w2')
      s.play(2.5)
      s.nail('w2')
      s.play(0.7)
    },
  ],
  ...Object.fromEntries(
    [0.12, 0.35, 0.51, 0.62, 0.9].map((p, i): [string, [Cam, Act]] => [
      `nail-${i + 1}`,
      [
        [-6.4, 1.65, -5.3, 0.08, -0.12],
        code(`s.fake.tear('w2'); s.fake.tear('w2'); s.play(2.5); s.nail('w2'); s.play(${p} * 1.1)`),
      ],
    ]),
  ),
  shutter: [[-2, 1.65, -3.6, 0, 0.02], () => {}],
  'shutter-half': [
    [-2, 1.65, -3.6, 0, 0.02],
    s => {
      s.fake.open('shutter')
      s.play(1.1)
    },
  ],
  freezer: [[3, 1.65, -3.6, 0, 0.02], () => {}],
  'freezer-half': [
    [3, 1.65, -3.6, 0, 0.02],
    s => {
      s.fake.open('freezer')
      s.play(1.35)
    },
  ],
  net: [[8.6, 1.65, -3.4, 0, 0.02], () => {}],
  'net-half': [
    [8.6, 1.65, -3.4, 0, 0.02],
    s => {
      s.fake.open('net')
      s.play(1.4)
    },
  ],
  'doors-open': [
    [3, 1.65, 3.5, 0, 0],
    s => {
      for (const d of ['shutter', 'freezer', 'net']) s.fake.open(d)
      s.play(4)
    },
  ],
  wall: [[-5, 1.65, 4.4, P, -0.05], () => {}],
  'wall-near': [[-8, 1.6, 5.6, P, -0.12], () => {}],
  lockers: [[8.6, 1.65, -3, -P / 2, -0.05], () => {}],
  'lockers-open': [
    [9.4, 1.65, -4.2, -P / 2, -0.08],
    s => {
      s.fake.perk('ironbelly')
      s.play(0.75)
    },
  ],
  eat: [
    [9.4, 1.65, -4.2, -P / 2, -0.08],
    s => {
      s.fake.perk('sealegs')
      s.play(1.2)
    },
  ],
  drink: [
    [9.4, 1.65, -4.2, -P / 2, -0.08],
    s => {
      s.fake.perk('ironbelly')
      s.play(1.9)
    },
  ],
  ...Object.fromEntries(
    [0.8, 1.1, 1.4, 1.65].map((t, i): [string, [Cam, Act]] => [
      `eat-${i + 1}`,
      [[9.4, 1.65, -4.2, -P / 2, -0.08], code(`s.fake.perk('ironbelly'); s.play(${t})`)],
    ]),
  ),
  crane: [[-5, 1.65, 5, 0, 0.05], () => {}],
  'crane-lift': [
    [-5, 1.65, 4.6, 0, -0.02],
    s => {
      s.fake.crate('lift', { seconds: 3.2 })
      s.play(1.35)
    },
  ],
  'crane-across': [
    [-5, 1.65, 4.8, 0, 0.05],
    s => {
      s.fake.crate('lift', { seconds: 3.2 })
      s.play(2.0)
    },
  ],
  'crane-lever': [
    [-4.4, 1.65, 3.6, 0, -0.25],
    s => {
      s.fake.crate('lift', { seconds: 3.2 })
      s.play(3.2)
      s.fake.crate('roll', { weapon: 'pump', seconds: 3.4 })
      s.play(0.28)
    },
  ],
  'crane-roll': [
    [-4.4, 1.65, 3.6, 0, -0.25],
    s => {
      s.fake.crate('lift', { seconds: 3.2 })
      s.play(3.2)
      s.fake.crate('roll', { weapon: 'pump', seconds: 3.4 })
      s.play(1.6)
    },
  ],
  'crane-offer': [
    [-4.4, 1.65, 3.6, 0, -0.25],
    s => {
      s.fake.crate('lift', { seconds: 3.2 })
      s.play(3.2)
      s.fake.crate('roll', { weapon: 'pump', seconds: 3.4 })
      s.play(3.4)
      s.fake.crate('offer', { weapon: 'pump', seconds: 9 })
      s.play(1)
    },
  ],
  'crane-drowned': [
    [-4.4, 1.65, 3.6, 0, -0.25],
    s => {
      s.fake.crate('lift', { seconds: 3.2 })
      s.play(3.2)
      s.fake.crate('roll', { seconds: 3.4 })
      s.play(3)
    },
  ],
  'lockers-spill': [[6.6, 1.65, -3.2, -P / 2 + 0.05, -0.28], () => {}],
  'crane-face': [
    [-4.3, 1.5, 2.9, 0.05, -0.3],
    s => {
      s.fake.crate('lift', { seconds: 3.2 })
      s.play(3.2)
      s.fake.crate('roll', { seconds: 3.4 })
      s.play(3)
    },
  ],
  'lockers-near': [[10.2, 1.3, -4.3, -P / 2 + 0.15, -0.15], () => {}],
  'crane-away': [
    [-5, 1.65, 5, 0, 0.05],
    s => {
      s.fake.crate('move', { seconds: 6, at: s.fake.ctx.world.crates[1].position })
      s.play(1.6)
    },
  ],
  pickups: [
    [0, 1.65, 2.2, 0, -0.25],
    s => {
      s.buttons.pickups()
      s.play(2)
    },
  ],
}
mkdirSync(folder, { recursive: true })
const server = await createServer({ server: { port: 5231 }, logLevel: 'error' })
await server.listen()
// CHROME=/path picks the browser, as in tools/check.ts.
const at =
  process.env.CHROME ??
  ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p))
const browser = await chromium.launch({
  ...(at ? { executablePath: at } : { channel: 'chrome' }),
  args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
let bad = 0
const todo = Object.entries(shots).filter(([name]) => !only.length || only.some(o => name.startsWith(o)))
async function work() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', e => {
    bad++
    console.log('error', e.message)
  })
  page.on('console', m => {
    if (m.type() === 'error' || (m.type() === 'warning' && /stations|THREE/.test(m.text()))) {
      bad++
      console.log(m.type(), m.text())
    }
  })
  await page.goto(`${server.resolvedUrls!.local[0]}dev/stations.html?still${process.env.DARK ? '&dark' : ''}`)
  await page.waitForSelector('body[data-ready]', { timeout: 20000 })
  for (let next: [string, [Cam, Act]] | undefined; (next = todo.shift());) {
    const [name, [cam, act]] = next
    const pose = (cam: Cam, act: (s: Stage) => void) => {
      const s = window.stations
      s.buttons.reset()
      s.at(...cam)
      s.play(0.1)
      act(s)
      s.draw()
      return s.renderer.info.render
    }
    const info = await page.evaluate<ReturnType<typeof pose>>(
      `(${pose.toString()})(${JSON.stringify(cam)}, ${act.toString()})`,
    )
    await page.screenshot({ path: `${folder}/${name}.png` })
    console.log(name.padEnd(16), info.calls, 'draws with the hall and its shadows,', info.triangles, 'triangles')
  }
}
// Three pages share the work: the drawing is done by the processor here.
try {
  await Promise.all([work(), work(), work()])
} finally {
  await browser.close()
  await server.close()
}
process.exit(bad ? 1 : 0)
