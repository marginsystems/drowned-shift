import { mkdirSync } from 'node:fs'
import type { ZombieView } from '../../src/contract.ts'
import { openStage, playInHigh } from './browser.ts'

declare global {
  interface Window {
    moment(seconds: number): number
  }
}

const [out = 'shots/ui/cover', seed = '7', tide = '4', gun = 'pump', many = '12', room = 'packing'] =
  process.argv.slice(2)
mkdirSync(out, { recursive: true })
const stage = await openStage(5260 + (Number(seed) % 30))
try {
  const page = await playInHigh(stage, seed, 1600, 900)
  await page.addStyleTag({ content: '#ui{display:none!important}' })
  const reached = await page.evaluate(
    ([tide, gun, room]) => {
      const shift = window.__shift,
        { ctx, input } = shift
      shift.hold()
      const { player, zombies, weapons } = ctx
      for (let i = 0; i < 1200 && ctx.rules.tide < tide; i++) {
        zombies.killAll('pickup')
        player.health = player.maxHealth
        shift.run(0.5)
      }
      const bot = (input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 })
      if (room === 'slipway') {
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
            shift.run(0.3)
            bot.tap.add('use')
            shift.run(0.3)
          }
        if (!ctx.rules.openDoors.has(door.id)) throw new Error('the shutter stays shut')
        player.position.set(10.6, 0, -3.4)
        player.yaw = 0
        zombies.killAll('pickup')
        shift.run(1)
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
      let wet = 0
      ctx.bus.on('player:hurt', () => {
        wet = ctx.now
      })
      ctx.bus.on('zombie:die', e => {
        if (e.point.distanceTo(player.position) < 2.6) wet = ctx.now
      })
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
          shift.run(1 / 60)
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
  await stage.close()
}
