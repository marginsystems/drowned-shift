import assert from 'node:assert/strict'
import type { Vector3 } from 'three'
import type { WeaponId } from '../../src/contract.ts'
import type { CoreFx } from '../../src/fx/index.ts'
import { openBlind } from '../browser.ts'
import type { Game } from './game.ts'

export async function hits({ browser, url, bad, drowned }: Game): Promise<void> {
  if (!drowned) return console.log('--  not checked: hits and kills, because src/zombies is still empty')
  const page = await openBlind(browser, url, bad)
  const r = await page.evaluate(() => {
    const s = __shift,
      c = s.ctx,
      z = c.zombies,
      V = c.player.position.constructor as typeof Vector3,
      seen = { hit: new Set<string>(), die: new Set<string>() },
      spawn = z.spawn.bind(z)
    s.hold()
    c.settings.quality = 'high'
    c.settings.save()
    s.start(3)
    z.spawn = () => null
    s.run(1)
    c.bus.on('zombie:hit', e => seen.hit.add(e.part))
    c.bus.on('zombie:die', e => seen.die.add(e.by))
    let i = 0
    const one = () => {
      const id = spawn(c.world.windows[i++ % c.world.windows.length], { health: 100, gait: 'walk', damage: 0 })
      s.run(0.2)
      return z.list.find(v => v.id === id)
    }
    for (const gore of [true, false]) {
      c.settings.gore = gore
      c.settings.save()
      for (const by of ['gun', 'melee'] as const)
        for (const part of ['head', 'torso', 'arm', 'leg'] as const) {
          const v = one()
          if (!v) throw Error('nobody came out of the sea at window ' + (i - 1))
          const hit = {
              id: v.id,
              part,
              point: v.position.clone().add(new V(0, 1.2, 0)),
              normal: new V(0, 0, 1),
              distance: 2,
            },
            dir = new V(0, 0, -1),
            weapon = by === 'gun' ? 'lever' : 'knife'
          z.damage(hit, 20, { weapon, dir, push: 1, by })
          s.run(0.2)
          z.damage(hit, 900, { weapon, dir, push: 3, by })
          s.run(0.5)
        }
      const v = one()!
      z.blast(v.position.clone().add(new V(0, 1, 0)), 3.4, 900, 'flare')
      c.bus.emit('blast', { at: v.position.clone(), radius: 3.4, weapon: 'flare' })
      s.run(0.5)
      one()
      z.killAll('pickup')
      s.run(1)
    }
    return { quality: c.quality, hit: [...seen.hit].sort(), die: [...seen.die].sort(), left: z.alive }
  })
  assert.deepEqual(r, {
    quality: 'high',
    hit: ['arm', 'head', 'leg', 'torso'],
    die: ['blast', 'gun', 'melee', 'pickup'],
    left: 0,
  })
  console.log('ok  answers every hit and every kill, on high quality')

  const shoot = (weapon: WeaponId) =>
    page.evaluate(weapon => {
      const s = __shift,
        c = s.ctx,
        r = c.renderer,
        V = c.player.position.constructor as typeof Vector3,
        air = c.scene.getObjectByName('fx:particles')!
      s.start(3)
      s.run(0.2)
      s.draw(0)
      const lit = () => {
        const target = (c.fx as CoreFx).target.clone(),
          size = 64,
          half = new Uint16Array(size * size * 4)
        target.setSize(size, size)
        r.setRenderTarget(target)
        r.setClearColor(0, 0)
        r.clear()
        r.render(air, c.camera)
        r.readRenderTargetPixels(target, 0, 0, size, size, half)
        r.setRenderTarget(null)
        target.dispose()
        let n = 0
        for (let i = 0; i < half.length; i += 4) if (half[i] > 0x3c00) n++
        return n
      }
      const before = lit(),
        eye = c.player.eye(new V()),
        dir = c.player.look(new V()),
        muzzle = eye.clone().addScaledVector(dir, 0.6)
      c.bus.emit('weapon:fire', { weapon, origin: eye, dir, muzzle })
      s.draw(0)
      const click = lit()
      s.run(1 / 60)
      s.draw(0)
      return { before, click, next: lit() }
    }, weapon)
  const flash = await shoot('lever'),
    fast = await shoot('carbine')
  assert.ok(
    flash.before === 0 && flash.click > 12 && flash.click > flash.next * 0.7,
    `points of the muzzle flash, before, at and after the click: ${JSON.stringify(flash)}`,
  )
  assert.ok(
    fast.before === 0 && fast.click > 2 && fast.click < flash.click,
    `the same for a gun that shoots fast: ${JSON.stringify(fast)}`,
  )
  console.log('ok  shows the flash on the frame of the click')
  await page.close()
}
