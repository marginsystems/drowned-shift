// Weapons in the real game, against the drowned: node tools/weapons/play.ts <out folder> [weapon ...]
// Plays seed 7 until somebody comes close, then takes each gun: at the hip, aimed, on the frame of a shot, and reloading.
import { mkdirSync } from 'node:fs'
import { createServer } from 'vite'
import { launch, watch } from '../browser.ts'
import type { ZombieView } from '../../src/contract.ts'
import type { Bot } from '../../src/core/input.ts'
/** What open() leaves on the window for the pictures. */
interface Play {
  bot: Bot
  face(): number
  wait(): void
}
declare const play: Play, window: Window & { play: Play }
const [out = 'shots', ...only] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5214 }, logLevel: 'error' })
await server.listen()
const browser = await launch(),
  bad: string[] = []
try {
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    watch(page, bad)
    await page.goto(server.resolvedUrls!.local[0] + '?check&seed=7')
    await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 100000 })
    await page.evaluate(() => {
      __shift.hold()
      __shift.start(7)
      __shift.hold()
      const { player, zombies } = __shift.ctx,
        chest = (z: ZombieView) => z.position.clone().sub(player.position),
        up = () => zombies.list.filter(z => z.state === 'chase' || z.state === 'attack')
      player.hurt = () => {} // nobody bites while the picture is taken
      const bot = (__shift.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 })
      const face = () => {
        const d = up()
          .map(chest)
          .sort((a, b) => a.length() - b.length())[0]
        if (d) {
          player.yaw = Math.atan2(-d.x, -d.z)
          player.pitch = -0.02
        }
        return d?.length() ?? 0
      }
      const wait = () => {
        for (let i = 0; i < 160 && !up().some(z => chest(z).length() < 8); i++) __shift.run(0.5)
      }
      window.play = { bot, face, wait }
    })
    return page
  }
  const first = await open(),
    ids = only.length ? only : await first.evaluate(() => Object.keys(__shift.ctx.weapons.stats)),
    left = [...ids]
  await Promise.all(
    [first, ...(await Promise.all(Array.from({ length: Math.min(2, left.length - 1) }, open)))].map(async page => {
      for (let id: string | undefined; (id = left.shift());) {
        const snap = async (name: string) => {
          await page.evaluate(() => __shift.draw(1e-4))
          await page.screenshot({ path: `${out}/${id}-play-${name}.png` })
        }
        const far = await page.evaluate(id => {
          __shift.ctx.weapons.give(id)
          play.wait()
          __shift.run(1.2, 60)
          const d = play.face()
          __shift.run(0.3, 60)
          return d
        }, id)
        await snap('1-hip')
        await page.evaluate(() => {
          play.bot.held.add('aim')
          play.face()
          __shift.run(0.6, 60)
        })
        await snap('2-aim')
        await page.evaluate(() => {
          play.face()
          play.bot.tap.add('fire')
          __shift.run(1 / 60, 60)
        })
        await snap('3-fire')
        await page.evaluate(() => {
          play.bot.held.clear()
          __shift.run(0.9, 60)
          play.bot.tap.add('reload')
          __shift.run(0.75, 60)
        })
        await snap('4-reload')
        console.log('ok ', id, `the nearest at ${far.toFixed(1)} m`)
      }
    }),
  )
  if (bad.length) throw new Error([...new Set(bad)].join('\n'))
} finally {
  await browser.close()
  await server.close()
}
