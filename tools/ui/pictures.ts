// The pictures of the README, out of the real game: a tool board, and the time card after a night that the pilot played.
// node tools/ui/pictures.ts [folder] [seed] [tide]
import { mkdirSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.ts'
const [out = 'docs/pictures', seed = '4', tide = '5'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5291 }, logLevel: 'warn' })
await server.listen()
const browser = await launch().catch(async e => {
  await server.close()
  throw e
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }),
    on = (s: string) =>
      page.waitForFunction(s => document.body.dataset.screen === s, s, { timeout: 90000, polling: 50 }),
    take = async (name: string) => {
      for (let i = 0; i < 3; i++) {
        await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 84 })
        await page.waitForTimeout(200)
      } /* what fades in needs a few frames */
    }
  page.on('pageerror', e => console.error(e.message))
  await page.addInitScript(() => {
    try {
      localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high' }))
    } catch {
      /* then it is what this computer can do */
    }
  })
  await page.goto(`${server.resolvedUrls!.local[0]}?seed=${seed}`)
  await on('menu')
  await page.keyboard.press('Enter')
  await on('play')
  // In front of the first tool board of the hall, with enough in the purse.
  await page.evaluate(() => {
    const { ctx, hold, run, draw } = __shift,
      at = ctx.world.wallWeapons.find(w => w.weapon === 'pump')!,
      p = ctx.player
    hold()
    ctx.rules.earn(400, 'kill')
    run(8)
    p.position.set(at.position.x - Math.sin(at.yaw) * 1.6, 0, at.position.z - Math.cos(at.yaw) * 1.6)
    p.yaw = at.yaw + Math.PI
    p.pitch = -0.04
    run(1.5)
    for (let i = 0; i < 4; i++) draw(1 / 60)
  })
  await page.waitForTimeout(1500)
  await take('board')
  const night = await page.evaluate(
    ([seed, tide]) => {
      const { ctx, start, pilot, run, screen } = __shift
      start(seed)
      pilot(true)
      for (let i = 0; i < 4000 && ctx.rules.tide < tide && screen() === 'play'; i++) run(0.5)
      run(8)
      pilot(false)
      for (let i = 0; i < 60 && ctx.player.alive; i++) {
        ctx.player.hurt(9999, ctx.player.position.clone().add({ x: 1, y: 0, z: 1 }))
        run(1)
      }
      run(4)
      __shift.hold(false)
      return [ctx.rules.tide, ctx.rules.kills]
    },
    [Number(seed), Number(tide)],
  )
  await on('over')
  await page.waitForTimeout(6000)
  await take('card')
  console.log(`tide ${night[0]}, ${night[1]} down, pictures in ${out}`)
} finally {
  await browser.close()
  await server.close()
}
