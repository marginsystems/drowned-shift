// Pictures for cover.jpg, out of the real game: a pilot stands its ground, and every good moment of the fight is kept.
// node tools/ui/cover.ts [folder] [seed] [tide] [weapon] [how many] [packing or slipway]
// The same words give the same pictures. Choose one by eye and copy it to cover.jpg.
import { mkdirSync } from 'node:fs'
import { createServer } from 'vite'
import type { ZombieView } from '../../src/contract.ts'
import { launch } from './browser.ts'

declare global {
  interface Window {
    moment(seconds: number): number
  }
}

const [out = 'shots/ui/cover', seed = '7', tide = '4', gun = 'pump', many = '12', room = 'packing'] =
  process.argv.slice(2)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5260 + (Number(seed) % 30) }, logLevel: 'warn' })
await server.listen()
const browser = await launch().catch(async e => {
  await server.close()
  throw e
})
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }),
    on = (s: string) =>
      page.waitForFunction(s => document.body.dataset.screen === s, s, { timeout: 90000, polling: 50 })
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
  await page.addStyleTag({ content: '#ui{display:none!important}' })
  const reached = await page.evaluate(
    ([tide, gun, room]) => {
      const { ctx, input, hold, run } = window.__shift
      hold()
      const { player, zombies, weapons } = ctx
      // The first tides are not worth a picture: whoever comes in goes down again at once.
      for (let i = 0; i < 1200 && ctx.rules.tide < tide; i++) {
        zombies.killAll('pickup')
        player.health = player.maxHealth
        run(0.5)
      }
      const bot = (input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 })
      if (room === 'slipway') {
        // Pays for the shutter like everybody else, and then stands over the slip with the sea in front.
        const door = ctx.world.doors.find(d => d.id === 'dock-shutter')!
        ctx.rules.earn(door.cost, 'kill')
        for (const side of [1, -1])
          if (!ctx.rules.openDoors.has(door.id)) {
            player.position.set(
              door.position.x - Math.sin(door.yaw) * 1.2 * side,
              0,
              door.position.z - Math.cos(door.yaw) * 1.2 * side,
            )
            player.yaw = door.yaw + (side > 0 ? Math.PI : 0)
            run(0.3)
            bot.tap.add('use')
            run(0.3)
          }
        if (!ctx.rules.openDoors.has(door.id)) throw new Error('the shutter stays shut')
        player.position.set(10.6, 0, -3.4)
        player.yaw = 0
        zombies.killAll('pickup')
        run(1)
      }
      weapons.give(gun)
      const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
        clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))
      const inView = () =>
        (zombies.list as readonly (ZombieView & { alive: boolean })[])
          .filter(z => z.alive !== false)
          .map(z => {
            const dx = z.position.x - player.position.x,
              dz = z.position.z - player.position.z
            return { z, d: Math.hypot(dx, dz), off: turn(Math.atan2(-dx, -dz) - player.yaw) }
          })
          .filter(o => o.d < 14)
          .sort((a, b) => a.d - b.d)
      const away = () => Math.hypot(player.position.x - 10.6, player.position.z + 3.4)
      let shot = 0,
        struck = false
      ctx.bus.on('zombie:hit', () => {
        struck = true
      })
      // A blow, or a body that bursts close by, leaves drops on the lens for a while. They belong to the game, but in a picture that stands still they look like a mistake.
      let wet = 0
      ctx.bus.on('player:hurt', () => {
        wet = ctx.now
      })
      ctx.bus.on('zombie:die', e => {
        if (e.point.distanceTo(player.position) < 2.6) wet = ctx.now
      })
      // Aims at the chest: the arcade writes over the lower half, so the heads have to be above the middle.
      // Plays until a shot hits while several are close in front. Answers how full the picture is, or 0 when the time is over.
      window.moment = seconds => {
        for (const end = ctx.now + seconds; ctx.now < end;) {
          if (room === 'slipway' && away() > 4) {
            player.position.set(10.6, 0, -3.4)
            player.yaw = 0
          }
          const all = inView(),
            near = all[0]
          bot.yaw = bot.pitch = 0
          bot.move.x = bot.move.y = 0
          struck = false
          const front = all.filter(o => Math.abs(o.off) < 0.6 && o.d < 9)
          // On the slipway it looks at the sea and holds its fire until three are in front. Whoever gets too close is shot at once.
          if (near && room === 'slipway' && front.length < 3 && near.d > 2.8) {
            bot.yaw = clamp(turn(-player.yaw) * 0.25, 0.07)
            bot.pitch = clamp(-player.pitch * 0.25, 0.05)
          } else if (near) {
            bot.yaw = clamp(near.off * 0.25, 0.07)
            bot.pitch = clamp(
              (Math.atan2(near.z.position.y + 1.05 - player.position.y - 1.62, near.d) - player.pitch) * 0.25,
              0.05,
            )
            if (near.d < 2.4) bot.move.y = -1
            if (((front.length > 2 && near.d < 5) || near.d < 2.8) && Math.abs(near.off) < 0.06 && ctx.now > shot) {
              bot.tap.add('fire')
              shot = ctx.now + 0.9
            }
          }
          const slot = weapons.slots[weapons.active]
          if (slot) {
            slot.reserve = 90
            if (!slot.mag) bot.tap.add('reload')
          }
          player.health = player.maxHealth
          run(1 / 60)
          // On the slipway the sea has to be in the picture.
          if (
            struck &&
            front.length > 2 &&
            near.d > 1.9 &&
            ctx.now - wet > 3 &&
            (room !== 'slipway' || Math.abs(turn(player.yaw)) < 0.45)
          )
            return front.reduce((n, o) => n + 1 / Math.max(1.5, o.d), 0)
        }
        return 0
      }
      return ctx.rules.tide
    },
    [Number(tide), gun, room] as const,
  )
  const kept: [string, string][] = []
  for (let tries = 0; tries < 60 && kept.length < Number(many); tries++) {
    const full = await page.evaluate(() => {
      const n = window.moment(3)
      if (n) for (let i = 0; i < 4; i++) window.__shift.draw(1 / 60)
      return n
    })
    if (!full) continue
    const file = `${out}/${room}-${seed}-${tide}-${gun}-${String(kept.length).padStart(2, '0')}.jpg`
    await page.screenshot({ path: file, type: 'jpeg', quality: 90 })
    kept.push([full.toFixed(2), file])
    await page.evaluate(() => window.__shift.run(0.3))
  }
  if (!kept.length) {
    console.error(`tide ${reached}: no moment worth a picture, nothing written; try another seed`)
    process.exitCode = 1
  } else console.log(`tide ${reached}, the fullest first:`)
  for (const [full, file] of kept.sort((a, b) => Number(b[0]) - Number(a[0]))) console.log(full, file)
} finally {
  await browser.close()
  await server.close()
}
