import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { armed } from './armed.ts'
import { V } from './vector.ts'

describe('in the hand', () => {
  it('starts a run with the sidearm', async () => {
    const { w } = await armed()
    expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null])
    expect(w.has('sidearm')).toBe(true)
  })
  it('puts the cleaver in hand and a loaded Gullscare in reserve only for practice', async () => {
    const { ctx, keys, run, w } = await armed(),
      swaps: string[] = []
    const arm = ctx.scene.getObjectByName('gun in hand')!.children[0]
    const visible = () => arm.children.filter(o => o.visible).map(o => o.name)
    ctx.bus.on('weapon:swap', e => swaps.push(e.to))
    ctx.practice = true
    w.reset()
    expect(w.active).toBe(0)
    expect(visible()).toEqual(['cleaver'])
    expect(w.slots).toMatchObject([{ id: 'cleaver' }, { id: 'pump', mag: 2, reserve: 42 }])
    keys.tap('swap')
    run(1)
    w.frame(STEP, 1)
    expect(visible()).toEqual(['pump'])
    keys.tap('fire')
    run(STEP)
    expect(w.slots[1]!.mag).toBe(1)
    w.reset()
    expect(w.active).toBe(0)
    expect(w.slots[1]!.mag).toBe(2)
    ctx.practice = false
    w.reset()
    expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null])
    expect(visible()).toEqual(['sidearm'])
    expect(swaps).toEqual(['pump'])
  })
  it('keeps the light of the flare in the scene in the menu too, dark, so that no shader is built again at the start of a run', async () => {
    const { ctx, keys, run, w } = await armed(),
      light = ctx.scene.getObjectByName('flare light') as THREE.PointLight,
      seen = () => {
        for (let o: THREE.Object3D | null = light; o; o = o.parent) if (!o.visible) return false
        return true
      }
    expect(seen()).toBe(true)
    expect(light.intensity).toBe(0)
    w.give('flare')
    run(1)
    keys.tap('fire')
    run(STEP * 2)
    w.frame(STEP, 1)
    expect(light.intensity).toBeGreaterThan(5)
    ctx.bus.emit('screen', { screen: 'menu', from: 'pause' })
    expect(seen()).toBe(true)
    expect(light.intensity).toBe(0)
    expect(ctx.scene.getObjectByName('rounds in flight')!.visible).toBe(false)
  })
  it('fires in the step of the click, from the eye, at what is in the middle', async () => {
    const { ctx, keys, run, dummies, w } = await armed(),
      fired: number[] = []
    ctx.bus.on('weapon:fire', e => {
      fired.push(ctx.now)
      expect(e.origin.y).toBeCloseTo(1.65, 3)
    })
    keys.press('aim')
    run(0.5)
    expect(w.aiming).toBe(1)
    keys.look.pitch = -0.1
    keys.press('fire')
    const t = ctx.now
    run(STEP)
    expect(fired).toEqual([t + STEP])
    expect(dummies.list[0].took).toEqual([{ part: 'torso', amount: 34 }])
    expect(w.slots[0]!.mag).toBe(8)
  })
  it('tells the muzzle where the frame of the shot draws it, kick and all, so that the flash sits on the barrel', async () => {
    const { ctx, keys, run, w } = await armed(),
      told = V(0, 0, 0),
      drawn = V(0, 0, 0),
      show = () => {
        ctx.player.frame(STEP, 1)
        w.frame(STEP, 1)
      }
    ctx.bus.on('weapon:fire', e => told.copy(e.muzzle))
    const glare = ctx.scene.getObjectByName('glare')!
    for (const id of Object.keys(GUNS))
      for (const aimed of [false, true]) {
        keys.clear()
        ctx.player.reset()
        w.reset()
        if (id !== 'sidearm') w.give(id)
        if (aimed) keys.press('aim')
        for (let i = 0; i < 150; i++) {
          run(STEP)
          show()
        }
        keys.press('fire')
        run(STEP)
        show()
        ctx.scene.updateMatrixWorld(true)
        expect(told.distanceTo(glare.getWorldPosition(drawn)), `${id}${aimed ? ' aimed' : ''}`).toBeLessThan(0.012)
      }
  })
  it('the sights of the flare gun bring nothing closer, those of the others do', async () => {
    const { ctx, keys, run, w } = await armed([]),
      wide = () => {
        ctx.player.frame(STEP, 1)
        w.frame(STEP, 1)
        return ctx.camera.fov
      }
    for (const id in GUNS) {
      keys.clear()
      ctx.player.reset()
      w.reset()
      if (id !== 'sidearm') w.give(id)
      run(1.5)
      const hip = wide()
      keys.press('aim')
      run(1)
      const closer = hip - wide()
      expect(w.aiming).toBe(1)
      if (id === 'flare') expect(Math.abs(closer)).toBeLessThan(0.01)
      else expect(closer, id).toBeGreaterThan(3)
    }
  })
  it('follows the setting for fewer flashes: no glare, a flare that burns quietly, no kick, the flash still on the barrel, and all of it back with the setting off', async () => {
    const { ctx, keys, run, w } = await armed([]),
      show = () => {
        ctx.player.frame(STEP, 1)
        w.frame(STEP, 1)
      },
      glare = ctx.scene.getObjectByName('glare') as THREE.Mesh,
      light = ctx.scene.getObjectByName('flare light') as THREE.PointLight
    const told = V(0, 0, 0),
      drawn = V(0, 0, 0),
      aim = V(0, 0, 0),
      high = () => ctx.player.look(aim).y
    ctx.bus.on('weapon:fire', e => told.copy(e.muzzle))
    const shot = (id: string, fewer: boolean, aimed = false) => {
      ctx.settings.fewerFlashes = fewer
      keys.clear()
      ctx.player.reset()
      w.reset()
      if (id !== 'sidearm') w.give(id)
      if (aimed) keys.press('aim')
      for (let i = 0; i < 150; i++) {
        run(STEP)
        show()
      }
      const rest = high(),
        wide = ctx.camera.fov
      keys.press('fire')
      run(STEP)
      keys.release('fire')
      show()
      ctx.scene.updateMatrixWorld(true)
      const off = told.distanceTo(glare.getWorldPosition(drawn)),
        closer = 1 - Math.tan((ctx.camera.fov * Math.PI) / 360) / Math.tan((wide * Math.PI) / 360)
      const bright = glare.scale.x,
        up = high() - rest,
        lamp: number[] = []
      for (let i = 0; i < 90; i++) {
        run(STEP)
        show()
        lamp.push(light.intensity)
      }
      return { off, bright, up, closer, lamp }
    }
    for (const id in GUNS) {
      const was = shot(id, false),
        calm = shot(id, true),
        again = shot(id, false)
      expect(calm.bright, id).toBeLessThan(0.001)
      expect(calm.off, id).toBeLessThan(0.012)
      if (id !== 'harpoon') expect(was.bright, id).toBeGreaterThan(0.02)
      expect(calm.up, id).toBeCloseTo(0, 6)
      expect(calm.closer, id).toBeCloseTo(0, 6)
      expect(again.bright).toBeCloseTo(was.bright, 6)
      expect(was.up, id).toBeGreaterThan(0.001)
      expect(again.up).toBeCloseTo(was.up, 6)
      const quiet = shot(id, true, true)
      expect(quiet.up, `${id} aimed`).toBeCloseTo(0, 6)
      expect(quiet.closer, `${id} aimed`).toBeCloseTo(0, 6)
      expect(quiet.off, `${id} aimed`).toBeLessThan(0.012)
      if (id !== 'flare') continue

      const rises = (l: number[]) => l.filter((x, i) => i && x > l[i - 1] + 1e-6).length
      expect(Math.max(...calm.lamp)).toBeLessThan(20)
      expect(rises(calm.lamp)).toBeLessThanOrEqual(2)
      expect(Math.max(...was.lamp)).toBeGreaterThan(60)
      expect(rises(was.lamp)).toBeGreaterThan(5)
    }
  })
  it('leaves no smoke hanging in the picture when the run is over', async () => {
    const { ctx, keys, run, w } = await armed([]),
      dye = (ctx.scene.getObjectByName('smoke') as THREE.Mesh).geometry.attributes.color,
      thick = () => {
        let sum = 0
        for (let i = 0; i < dye.count; i++) sum += dye.getW(i)
        return sum
      }
    w.give('pump')
    for (let i = 0; i < 90; i++) {
      run(STEP)
      w.frame(STEP, 1)
    }
    keys.tap('fire')
    for (let i = 0; i < 20; i++) {
      run(STEP)
      ctx.player.frame(STEP, 1)
      w.frame(STEP, 1)
    }
    expect(thick()).toBeGreaterThan(0.5)
    ctx.bus.emit('screen', { screen: 'over', from: 'play' })
    expect(thick()).toBe(0)
  })
  it('opens the cone with moving and firing, and closes it again', async () => {
    const { keys, run, w } = await armed()
    run(0.5)
    const rest = w.spread
    keys.press('fire')
    run(STEP)
    expect(w.spread).toBeGreaterThan(rest)
    keys.clear()
    run(1)
    expect(w.spread).toBeCloseTo(rest, 6)
    keys.input.move.y = 1
    run(0.5)
    expect(w.spread).toBeGreaterThan(rest)
    keys.press('aim')
    run(0.5)
    expect(w.spread).toBeLessThan(0.002)
  })
  it('does nothing while both hands are busy, and drops a reload that has only begun', async () => {
    const { keys, run, w } = await armed()
    keys.press('fire')
    run(0.2)
    keys.clear()
    keys.tap('reload')
    run(0.12)
    expect(w.reloading).toBeGreaterThan(0)
    w.setBusy(true)
    keys.press('fire')
    run(1)
    expect(w.reloading).toBe(0)
    expect(w.slots[0]).toMatchObject({ mag: 8, reserve: 72 })
    keys.clear()
    w.setBusy(false)
    run(0.5)
    keys.press('fire')
    run(STEP)
    expect(w.slots[0]!.mag).toBe(7)
  })
  it('a gun that is owned is filled up, not taken twice, and ammo for another gun leaves a reload alone', async () => {
    const { keys, run, w } = await armed()
    keys.press('fire')
    run(0.2)
    keys.clear()
    w.give('sidearm')
    expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null])
    keys.press('fire')
    run(0.2)
    keys.clear()
    keys.tap('reload')
    run(0.3)
    w.refill('smg')
    expect(w.reloading).toBeGreaterThan(0)
  })
  it('has a stand-in with every part for all eight, and each kills on the first tide with at most four shots to the chest', async () => {
    const { w } = await armed()
    expect(Object.keys(GUNS)).toHaveLength(8)
    for (const id in GUNS) {
      const s = w.stats[id],
        m = w.model(id)
      expect(m.getObjectByName('muzzle'), id).toBeDefined()
      expect(m.getObjectByName('right')).toBeUndefined()
      expect(
        new THREE.Box3()
          .setFromObject(m)
          .getSize(V(0, 0, 0))
          .length(),
      ).toBeGreaterThan(0.2)
      expect(Math.ceil(90 / (s.damage * s.pellets))).toBeLessThanOrEqual(4)
    }
  })
  it('a shot in the middle of loading a round sends the left hand back from there, not in one frame', async () => {
    for (const id of ['pump', 'lever'] as const) {
      const { ctx, keys, run, w } = await armed(),
        step = () => {
          run(STEP)
          ctx.player.frame(STEP, 1)
          w.frame(STEP, 1)
        },
        r = GUNS[id].feel.reload
      w.give(id)
      for (let i = 0; i < 90; i++) step()
      const gun = ctx.scene.getObjectByName('gun in hand')!.children[0].children.find(c => c.name === id)!,
        left = gun.getObjectByName('left')!,
        pinch = gun.getObjectByName('pinch')!,
        rest = left.position.clone()
      expect(left.visible && !pinch.visible).toBe(true)
      w.slots[w.active]!.mag = id === 'pump' ? 1 : 2
      keys.tap('reload')
      for (let i = Math.round((r.kind === 'single' ? r.open + r.each * 0.4 : 0) * 60); i > 0; i--) step()
      expect(pinch.visible && !left.visible, id).toBe(true)
      if (id === 'pump') {
        const cast = gun.getObjectByName('cast')!
        expect(pinch.position.distanceTo(cast.position)).toBeLessThan(1e-6)
        expect(pinch.quaternion.angleTo(cast.quaternion)).toBeLessThan(1e-6)
      }
      keys.tap('fire')
      step()
      if (id === 'pump') {
        expect(pinch.visible && !left.visible).toBe(true)
        for (let i = 0; i < 60; i++) step()
        expect(w.slots[w.active]!.reserve).toBe(41)
      }
      expect(w.slots[w.active]!.mag).toBe(1)
      expect(left.visible && !pinch.visible).toBe(true)
      if (id === 'pump') {
        expect(left.position.distanceTo(rest)).toBeLessThan(0.002)
        continue
      }
      const first = left.position.distanceTo(rest)
      expect(first, id).toBeGreaterThan(0.05)
      step()
      expect(left.position.distanceTo(rest)).toBeLessThan(first)
      for (let i = 0; i < 90; i++) step()
      expect(left.position.distanceTo(rest)).toBeLessThan(0.002)
    }
  })
  it('chooses repeatable throws without alternating or drawing from the shared dice', async () => {
    const { ctx, run, w, keys } = await armed([]),
      times: number[] = []
    w.give('pump')
    run(1)
    ctx.bus.on('weapon:reload', e => {
      if (e.stage === 'start') times.push(e.seconds)
    })
    let draws = 0
    ctx.random = () => {
      draws++
      return 0.5
    }
    const series = (seed: number) => {
      ctx.bus.emit('run:start', { seed })
      w.refill()
      times.length = 0
      for (let i = 0; i < 12; i++) {
        w.slots[w.active]!.mag = 0
        keys.tap('reload')
        run(3)
      }
      return times.slice()
    }
    const normal = series(7)
    expect(normal).toHaveLength(12)
    expect(new Set(normal).size).toBe(2)
    expect(normal.some((v, i) => v === normal[i + 1])).toBe(true)
    expect(series(3)).not.toEqual(normal)
    ctx.settings.fewerFlashes = true
    expect(series(7)).toEqual(normal)
    expect(draws).toBe(0)
  })
  it('says what the hands do between the stages of a reload, once each, and nothing of what they never got to', async () => {
    const wants: Record<string, string> = {
        sidearm: 'spin',
        carbine: 'knock',
        smg: 'knock',
        lmg: 'knock',
        harpoon: 'knock',
        pump: 'throw',
        lever: 'throw',
        flare: 'throw',
      },
      flies = ['carbine', 'smg']
    for (const id of Object.keys(GUNS))
      for (const level of [0, 1])
        for (const left of [0, 1])
          for (const fast of [false, true]) {
            if (left && GUNS[id].stats.mag < 2) continue
            const { ctx, run, w, keys } = await armed([]),
              told: string[] = [],
              name = `${id} ${level} ${left} ${fast}`
            if (id !== 'sidearm') w.give(id)
            if (level) w.overhaul!(id, 1)
            if (fast) w.setPerks?.(new Set(['quickhands'] as const))
            run(3)
            ctx.bus.on('weapon:reload', e => told.push(e.stage))
            ctx.bus.on('weapon:handle', e => {
              expect(e.weapon).toBe(id)
              told.push(e.what)
            })
            const reload = (seconds: number) => {
                told.length = 0
                w.slots[w.active]!.mag = left
                if (id === 'pump') Object.assign(w.slots[w.active]!, { spent: left ? 1 : 3 })
                keys.tap('reload')
                run(seconds)
              },
              single = GUNS[id].feel.reload.kind === 'single'
            reload(9)
            const heard = told.filter(x => ['drop', 'knock', 'spin', 'throw'].includes(x)),
              drops = id === 'pump' || (!left && flies.includes(id))
            expect(heard, name).toEqual(
              id === 'pump'
                ? ['knock', 'drop', 'spin', ...(left ? [] : ['spin']), 'throw']
                : [...(drops ? ['drop'] : []), ...(level ? [wants[id]] : [])],
            )
            expect(told.at(-1), name).toBe('done')
            if (drops) expect(told.indexOf('drop'), name).toBeLessThan(told.indexOf('out'))
            if (level) expect(told.indexOf(wants[id]), name).toBeGreaterThan(told.lastIndexOf('in'))
            if (level && single && told.includes('rack'))
              expect(told.indexOf('throw'), name).toBeLessThan(told.indexOf('rack'))

            if (!single) {
              reload(STEP * 2)
              told.length = 0
              w.setBusy(true)
              run(0.5)
              expect(told, name).toEqual([])
            }
          }
  })
  it('climbs with every shot of a burst', () => {
    for (const id of ['smg', 'sidearm', 'lmg', 'carbine'] as const)
      for (const [p, yaw] of GUNS[id].feel.pattern) {
        expect(p, id).toBeGreaterThan(0.3)
        expect(Math.abs(yaw)).toBeLessThan(1.3)
      }
  })
  it('the same burst climbs the same way every time', async () => {
    const climb = async () => {
      const { ctx, keys, run, w } = await armed(),
        out: number[] = [],
        d = V(0, 0, 0)
      w.give('smg')
      run(1)
      keys.press('aim')
      run(0.4)
      keys.press('fire')
      for (let i = 0; i < 60; i++) {
        run(STEP)
        ctx.player.look(d)
        out.push(d.x, d.y)
      }
      return out
    }
    const a = await climb()
    expect(await climb()).toEqual(a)

    const { stats, feel } = GUNS.smg,
      thrown = feel.pattern.slice(0, feel.loop).reduce((n, [pitch]) => n + pitch, 0) * stats.recoil.pitch * 0.8,
      most = Math.max(...a.filter((_, i) => i % 2))
    expect(most).toBeGreaterThan(thrown * 0.64)
    expect(most).toBeLessThan(thrown * 0.8)
  })
  it('swaps, and the new gun has to be up before it fires', async () => {
    const { ctx, keys, run, w } = await armed(),
      swaps: string[] = []
    ctx.bus.on('weapon:swap', e => swaps.push(`${e.from}>${e.to}`))
    w.give('lmg')
    keys.press('fire')
    run(0.6)
    expect(w.slots[1]!.mag).toBe(90)
    run(0.5)
    expect(w.slots[1]!.mag).toBeLessThan(90)
    keys.clear()
    keys.tap('swap')
    run(STEP)
    expect(w.active).toBe(0)
    expect(swaps).toEqual(['sidearm>lmg', 'lmg>sidearm'])
    w.give('pump')
    expect(w.slots.map(s => s!.id)).toEqual(['pump', 'lmg'])
  })
  it('the knife lunges at a body in reach and cuts it once, and stops a reload that has only begun', async () => {
    const { ctx, keys, run, dummies, w } = await armed([V(0, 0, -2.4)]),
      cuts: boolean[] = []
    ctx.bus.on('melee', e => cuts.push(e.hit))
    keys.press('fire')
    run(0.2)
    keys.clear()
    keys.tap('reload')
    run(0.12)
    dummies.list[0].took.length = 0
    keys.tap('melee')
    run(0.6)
    expect(cuts).toEqual([true])
    expect(dummies.list[0].took).toEqual([{ part: 'torso', amount: 160 }])
    expect(w.reloading).toBe(0)
    expect(w.slots[0]).toMatchObject({ mag: 8, reserve: 72 })
    expect(-ctx.player.position.z).toBeGreaterThan(0.5)
    expect(-ctx.player.position.z).toBeLessThan(1.6)
  })
  it('the lunge does not go through a wall, and nobody is cut behind one', async () => {
    const { ctx, keys, run, dummies } = await armed([V(0, 0, -1.9)], -1.2)
    keys.tap('melee')
    run(0.6)
    expect(dummies.list[0].took).toEqual([])
    expect(ctx.player.position.z).toBeGreaterThan(-0.9)
  })
  it('helps to aim with a gamepad, never with the mouse', async () => {
    for (const [device, helps] of [
      ['mouse', false],
      ['pad', true],
      ['touch', true],
    ] as const) {
      const { ctx, keys, run } = await armed()
      const z = { id: 0, position: V(0.1, 0, -8), yaw: 0, gait: 'walk', state: 'chase', health: 90 }
      ;(ctx.zombies as { list: unknown }).list = [z]
      ctx.input.device = device
      keys.input.move.x = 0.3
      run(0.1)
      keys.look.yaw = 0.01
      const yaw = ctx.player.yaw
      run(STEP)
      const turned = ctx.player.yaw - yaw
      if (helps) expect(turned).not.toBeCloseTo(0.01, 4)
      else expect(turned).toBeCloseTo(0.01, 6)
    }
  })
  it('a full crate fills both guns, and a dead player does not shoot', async () => {
    const { ctx, keys, run, w } = await armed()
    w.give('pump')
    for (const slot of w.slots) Object.assign(slot!, { mag: 1, reserve: 1 })
    w.refill()
    for (const slot of w.slots) {
      const { mag, reserve } = w.stats[slot!.id]
      expect(slot).toMatchObject({ mag, reserve })
    }
    expect(w.slots[0]).toMatchObject({ mag: 9, reserve: 72 })
    keys.clear()
    ctx.player.hurt(999, V(0, 0, -1))
    const full = w.slots.map(slot => slot!.mag)
    keys.press('fire')
    run(0.5)
    expect(w.slots.map(slot => slot!.mag)).toEqual(full)
  })
})
