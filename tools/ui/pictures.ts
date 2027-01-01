import { mkdirSync } from 'node:fs'
import { onScreen, openStage, playInHigh } from './browser.ts'
const [out = 'docs/pictures', seed = '4', tide = '5'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const stage = await openStage(5291)
try {
  const page = await playInHigh(stage, seed, 1280, 720),
    take = async (name: string) => {
      for (let i = 0; i < 3; i++) {
        await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 84 })
        await page.waitForTimeout(200)
      }
    }
  await page.evaluate(() => {
    const { ctx } = __shift,
      at = ctx.world.wallWeapons.find(w => w.weapon === 'pump')!,
      p = ctx.player
    __shift.hold()
    ctx.rules.earn(400, 'kill')
    __shift.run(8)
    p.position.set(at.position.x - Math.sin(at.yaw) * 1.6, 0, at.position.z - Math.cos(at.yaw) * 1.6)
    p.yaw = at.yaw + Math.PI
    p.pitch = -0.04
    __shift.run(1.5)
    for (let i = 0; i < 4; i++) __shift.draw(1 / 60)
  })
  await page.waitForTimeout(1500)
  await take('board')
  const night = await page.evaluate(
    ([seed, tide]) => {
      const { ctx } = __shift
      __shift.start(seed)
      __shift.pilot(true)
      for (let i = 0; i < 4000 && ctx.rules.tide < tide && __shift.screen() === 'play'; i++) __shift.run(0.5)
      __shift.run(8)
      __shift.pilot(false)
      for (let i = 0; i < 60 && ctx.player.alive; i++) {
        ctx.player.hurt(9999, ctx.player.position.clone().add({ x: 1, y: 0, z: 1 }))
        __shift.run(1)
      }
      __shift.run(4)
      __shift.hold(false)
      return [ctx.rules.tide, ctx.rules.kills]
    },
    [Number(seed), Number(tide)],
  )
  await onScreen(page, 'over', 90000)
  await page.waitForTimeout(6000)
  await take('card')
  console.log(`tide ${night[0]}, ${night[1]} down, pictures in ${out}`)
} finally {
  await stage.close()
}
