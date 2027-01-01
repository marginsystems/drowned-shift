import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import type { Body } from '../../src/player/index.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { onScreen } from '../../src/weapons/screen.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { armed } from './armed.ts'
import { play, pause, IDS } from './handled.ts'
import { V } from './vector.ts'

afterEach(pause)

describe('in the hand', () => {
  describe('the kick', () => {
    async function range60(id: keyof typeof GUNS, aimed: boolean, wall = -30, rail = 0, fewer = false) {
      const { ctx, keys, run, w } = await armed([], wall, rail)
      ctx.settings.fewerFlashes = fewer
      const arm = ctx.scene.getObjectByName('gun in hand')!.children[0],
        glare = ctx.scene.getObjectByName('glare')!,
        at = V(0, 0, 0)
      if (id !== 'sidearm') w.give(id)
      if (aimed) keys.press('aim')
      const look = () => {
        glare.getWorldPosition(at).applyMatrix4(ctx.camera.matrixWorldInverse)
        return { back: arm.position.z, up: (at.y / -at.z / Math.tan((ctx.camera.fov * Math.PI) / 360)) * 50 }
      }
      const frame = () => {
        run(STEP)
        keys.input.pressed('fire')
        ctx.player.frame(STEP, 1)
        w.frame(STEP, 1)
        ctx.scene.updateMatrixWorld(true)
        return look()
      }
      for (let i = 0; i < 150; i++) frame()
      const rest = look(),
        more = () => {
          const l = frame()
          return { back: l.back - rest.back, up: l.up - rest.up }
        }
      return { ctx, keys, w, more }
    }
    for (const id in GUNS)
      it(`of the ${id} is there on the frame of the click, and is seen`, async () => {
        for (const aimed of [false, true]) {
          const { keys, more } = await range60(id, aimed)
          keys.tap('fire')
          const seen = Array.from({ length: 12 }, more),
            back = seen.map(l => l.back),
            up = seen.map(l => l.up)
          expect(back[0], `aimed ${aimed}`).toBeGreaterThan(Math.max(...back) * 0.8)
          expect(up[0], `aimed ${aimed}`).toBeGreaterThan(Math.max(...up) * 0.5)
          expect(Math.max(...back)).toBeGreaterThan(aimed ? 0.013 : 0.018)
          expect(Math.max(...up)).toBeGreaterThan(aimed ? 1 : 2.7)
        }
      })
    for (const id of ['sidearm', 'carbine', 'smg', 'lmg'] as const)
      it(`of the ${id} is there with every shot of a burst, at a wall as well, and the sights stay on what is aimed at`, async () => {
        for (const wall of [-30, -0.5])
          for (const aimed of [false, true]) {
            const { ctx, keys, more } = await range60(id, aimed, wall),
              clicks: { by: number; up: number }[] = []
            let shots = 0,
              was = more(),
              n = 0
            ctx.bus.on('weapon:fire', () => {
              shots++
            })
            for (let i = 0; i < 240 && shots < 14; i++) {
              ctx.weapons.slots[ctx.weapons.active]!.mag = 9
              if (GUNS[id].stats.auto) keys.press('fire')
              else keys.tap('fire')
              const now = more()
              if (shots > n) {
                n = shots
                clicks.push({ by: now.back - was.back, up: was.up })
              }
              was = now
            }
            const say = `wall ${wall} aimed ${aimed}: ${clicks.map(c => (c.by * 1000).toFixed(0)).join()}`
            expect(clicks.length, say).toBe(14)
            for (const c of clicks) {
              expect(c.by, say).toBeGreaterThan(clicks[0].by * 0.6)
              expect(c.by, say).toBeGreaterThan(aimed ? 0.005 : wall > -1 ? 0.008 : 0.014)
            }
            if (aimed && wall < -1) for (const c of clicks) expect(Math.abs(c.up), say).toBeLessThan(1.5)

            expect(was.back, say).toBeLessThan(0.07)
            keys.release('fire')
            for (let i = 0; i < 45; i++) was = more()
            expect(Math.abs(was.back), say).toBeLessThan(0.004)
          }
      })

    const inHand = (scene: THREE.Object3D, id: string) => {
      const gun = scene.getObjectByName('gun in hand')!.children[0].children.find(c => c.name === id)!
      expect(gun.visible, id).toBe(true)
      return gun
    }

    const poses = async (id: string, aimed: boolean, level: number, fewer: boolean, fires: boolean, wall = -30) => {
      const { ctx, keys, more } = await range60(id, aimed, wall, 0, fewer)
      for (let i = 0; i < level; i++) ctx.weapons.overhaul!(id, 2)
      for (let i = 0; i < 240; i++) more()
      const gun = inHand(ctx.scene, id),
        parts: THREE.Object3D[] = [],
        arm = ctx.scene.getObjectByName('gun in hand')!.children[0],
        seen: number[][] = [],
        c = ctx.camera
      let shots = 0

      gun.traverse(o => {
        if (id !== 'pump' || o.name !== 'muzzle') parts.push(o)
      })
      ctx.bus.on('weapon:fire', () => {
        shots++
      })
      for (let i = 0; i < 100; i++) {
        ctx.weapons.slots[ctx.weapons.active]!.mag = id === 'pump' ? 2 : 5
        if (fires) {
          if (GUNS[id].stats.auto) keys.press('fire')
          else keys.tap('fire')
        }
        more()
        const at = [c.fov]
        for (const o of [arm, c, ...parts])
          at.push(o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z)
        seen.push(at)
      }
      return { seen, shots }
    }
    const furthest = (a: number[][], b: number[][]) =>
      Math.max(...a.map((at, i) => Math.max(...at.map((x, k) => Math.abs(x - b[i][k])))))
    for (const id in GUNS)
      it(`moves neither the ${id} nor a part of it nor the view with fewer flashes, and all three in normal play`, async () => {
        for (const aimed of [false, true])
          for (const level of [0, 3])
            for (const wall of id === 'flare' ? [-30] : [-30, -0.5]) {
              const calm = await poses(id, aimed, level, true, true, wall),
                idle = await poses(id, aimed, level, true, false, wall),
                say = `aimed ${aimed}, level ${level}, wall ${wall}`
              expect(calm.shots, say).toBeGreaterThan(1)
              expect(idle.shots, say).toBe(0)
              expect(furthest(calm.seen, idle.seen), say).toBeLessThan(1e-4)
            }
        const full = await poses(id, false, 0, false, true),
          idle = await poses(id, false, 0, false, false)
        expect(furthest(full.seen, idle.seen)).toBeGreaterThan(0.05)
        const part = (p: typeof full) => p.seen.map(at => at.slice(13))
        if (id !== 'harpoon' && id !== 'pump')
          expect(furthest(part(full), part(idle)), 'its parts').toBeGreaterThan(0.002)
      })
    it('of the lever draws its bolt back with the stroke, and leaves it shut with fewer flashes', async () => {
      const stroke = async (fewer: boolean) => {
        const { ctx, keys, more } = await range60('lever', false, -30, 0, fewer),
          bolt = inHand(ctx.scene, 'lever').getObjectByName('bolt')!,
          home = bolt.position.z
        keys.tap('fire')
        let far = 0
        for (let i = 0; i < 90; i++) {
          more()
          far = Math.max(far, bolt.position.z - home)
        }
        return { far, left: bolt.position.z - home }
      }
      const full = await stroke(false),
        calm = await stroke(true)
      expect(full.far).toBeCloseTo(0.02, 3)
      expect(full.left).toBeCloseTo(0, 5)
      expect(calm.far).toBeLessThan(0.0001)
    })
    it('changes with the setting in the middle of a run', async () => {
      const { ctx, keys, more } = await range60('lmg', false),
        burst = () => {
          const by: number[] = []
          let shots = 0,
            was = more()
          const off = ctx.bus.on('weapon:fire', () => {
            shots++
          })
          for (let i = 0; i < 60; i++) {
            ctx.weapons.slots[ctx.weapons.active]!.mag = 9
            keys.press('fire')
            const n = shots,
              now = more()
            if (shots > n) by.push(now.back - was.back)
            was = now
          }
          off()
          keys.release('fire')
          for (let i = 0; i < 120; i++) more()
          return Math.min(...by)
        }
      const full = burst()
      ctx.settings.fewerFlashes = true
      expect(burst()).toBeLessThan(full * 0.01)
      ctx.settings.fewerFlashes = false
      expect(burst()).toBeCloseTo(full, 3)
    })
    it('counts the shots with fewer flashes as well, so that the next one after the setting goes off is not the first of a burst', async () => {
      const second = async (fewer: boolean) => {
        const { ctx, keys, more } = await range60('lmg', false, -30, 0, fewer),
          blows: number[] = [],
          me = ctx.player as Body,
          punch = me.punch.bind(me)
        let shots = 0
        ctx.bus.on('weapon:fire', () => {
          shots++
        })
        me.punch = (by, tilt) => {
          blows.push(by)
          punch(by, tilt)
        }
        keys.press('fire')
        while (shots < 1) more()
        ctx.settings.fewerFlashes = false
        while (shots < 2) more()
        return blows.at(-1)!
      }
      const usual = await second(false)
      expect(usual).toBeGreaterThan(0)
      expect(await second(true)).toBeCloseTo(usual, 6)
    })
    it('leaves the Distress Call where it is with fewer flashes while its fire burns, though whoever fired is past the rail that held it back', async () => {
      const path = async (fewer: boolean, away: boolean) => {
        const { ctx, keys, more } = await range60('flare', true, -30, 1.63, fewer),
          arm = ctx.scene.getObjectByName('gun in hand')!.children[0],
          health = ctx.player.health,
          seen: THREE.Vector3[] = []
        keys.tap('fire')
        more()
        expect(ctx.player.health, 'it went off on the rail').toBeLessThan(health)
        if (away) ctx.player.position.z += 1
        for (let i = 0; i < 120; i++) {
          more()
          seen.push(arm.position.clone())
        }
        return seen
      }
      const furthest = async (fewer: boolean) => {
        const stay = await path(fewer, false),
          gone = await path(fewer, true)
        return Math.max(...stay.map((at, i) => at.distanceTo(gone[i])))
      }
      expect(await furthest(true)).toBeLessThan(0.002)
      expect(await furthest(false)).toBeGreaterThan(0.05)
    })
    it('does not swing a gun in and out when the recoil lifts the view onto a thin rail, and pulls it in for whoever looks at the rail', async () => {
      for (const id of ['pump', 'lmg', 'smg', 'sidearm'] as const)
        for (const aimed of [false, true]) {
          const eye = V(0, 0, 0),
            way = V(0, 0, 0),
            burst = async (rail: number) => {
              const { ctx, keys, more } = await range60(id, aimed, -30, rail),
                path: number[] = []
              let hits = 0
              for (let i = 0; i < 150; i++) {
                ctx.weapons.slots[ctx.weapons.active]!.mag = 5
                if (GUNS[id].stats.auto) keys.press('fire')
                else keys.tap('fire')
                const l = more()
                path.push(l.back, l.up)
                if (ctx.world.ray(ctx.player.eye(eye), ctx.camera.getWorldDirection(way), 1)) hits++
              }
              return { path, hits }
            }

          const held = await burst(1.653),
            free = await burst(0),
            say = `${id} aimed ${aimed}`
          expect(free.hits, say).toBe(0)
          expect(held.hits, say).toBeGreaterThan(3)
          expect(held.path, say).toEqual(free.path)
          const near = await range60(id, aimed, -30, 1.63),
            open = await range60(id, aimed)
          const at = (r: typeof near) => r.ctx.scene.getObjectByName('gun in hand')!.children[0].position.z
          expect(at(near) - at(open), say).toBeGreaterThan(0.05)
        }
    })
    it('takes a gun that a wall holds back out of the sights, so that the eye is not behind or inside it', async () => {
      for (const id in GUNS) {
        const place = async (wall: number) => {
          const { ctx } = await range60(id, true, wall)
          expect(ctx.weapons.aiming, id).toBe(1)
          return ctx.scene.getObjectByName('gun in hand')!.children[0].position.x
        }
        expect(Math.abs(await place(-30)), id).toBeLessThan(0.02)
        expect(await place(-0.5), id).toBeGreaterThan(0.08)
      }
    })
    it('is no string of flashes on a ribbed barrel or a polished one: the streaks of the lamp for the gun go down at a wall, and everywhere with fewer flashes', async () => {
      const seen = async (wall: number, fewer = true) => {
        const { more } = await range60('lmg', false, wall, 0, fewer),
          m = new THREE.MeshStandardMaterial(),
          shader = {
            uniforms: {} as Record<string, THREE.IUniform>,
            vertexShader: THREE.ShaderLib.standard.vertexShader,
            fragmentShader: THREE.ShaderLib.standard.fragmentShader,
          }
        onScreen(m, false)
        m.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null!)
        more()
        expect(shader.fragmentShader).toContain('gunGloss * (4.0')
        return shader.uniforms.gunGloss.value as number
      }
      expect(await seen(-30, false)).toBe(1)
      expect(await seen(-0.4, false)).toBeCloseTo(0.8, 2)
      for (const wall of [-30, -0.4]) expect(await seen(wall)).toBeLessThan(0.35)
    })
    it('of the smg stays pressed into the shoulder for as long as a burst lasts, and comes back to rest after it', async () => {
      for (const aimed of [false, true]) {
        const { ctx, keys, more } = await range60('smg', aimed)
        let shots = 0,
          was = more(),
          n = 0
        ctx.bus.on('weapon:fire', () => {
          shots++
        })
        const before: number[] = []
        for (let i = 0; i < 90 && shots < 8; i++) {
          keys.press('fire')
          const now = more()
          if (shots > n) {
            n = shots
            before.push(was.back)
          }
          was = now
        }
        expect(shots, `aimed ${aimed}`).toBe(8)
        if (!aimed) expect(before[7], 'held in the shoulder').toBeGreaterThan(0.004)
        keys.release('fire')
        for (let i = 0; i < 30; i++) was = more()
        expect(Math.abs(was.back)).toBeLessThan(0.0015)
      }
    })
    it('moves the picture closer for a blink, turns nothing, and is off when shaking is', async () => {
      for (const shake of [1, 0]) {
        const { ctx, w, keys, run } = await armed([]),
          wide = () => {
            ctx.player.frame(STEP, 1)
            w.frame(STEP, 1)
            return ctx.camera.fov
          }
        w.give('pump')
        ctx.settings.shake = shake
        for (let i = 0; i < 90; i++) {
          run(STEP)
          wide()
        }
        const before = wide()
        keys.tap('fire')
        run(STEP)
        const hit = wide()
        if (shake) {
          expect(hit).toBeLessThan(before * 0.985)
          expect(hit).toBeGreaterThan(before * 0.93)
          expect(Math.abs(ctx.camera.rotation.z)).toBeGreaterThan(0.002)
        } else {
          expect(hit).toBeCloseTo(before, 3)
          expect(ctx.camera.rotation.z).toBeCloseTo(0, 9)
        }
        for (let i = 0; i < 20; i++) {
          run(STEP)
          wide()
        }
        expect(wide()).toBeCloseTo(before, 0)
      }
    })
    it('gives the pistol a short stop on a body, a deeper one on a kill and none on a miss', async () => {
      const { ctx, keys, run, dummies } = await armed([V(0, 0, -3)])
      const stops: number[] = []
      ctx.fx.hitStop = t => stops.push(t)
      dummies.list[0].health = 150
      keys.press('aim')
      run(1)
      for (let i = 0; i < 3; i++) {
        keys.tap('fire')
        run(0.45)
      }
      expect(dummies.list[0].took).toHaveLength(2)
      expect(stops).toHaveLength(2)
      expect(stops[0]).toBeGreaterThan(0.01)
      expect(stops[0]).toBeLessThan(STEP)
      expect(stops[1]).toBeGreaterThan(3 * STEP)
      expect(stops[1]).toBeLessThan(4 * STEP)
    })
    it('holds the picture on a kill, longer for a slow gun, and not at every kill of a fast one', async () => {
      const longest: Record<string, number> = {}
      for (const id of ['pump', 'lever', 'smg'] as const) {
        const { ctx, w } = await armed([]),
          holds: number[] = []
        ctx.fx.hitStop = s => {
          holds.push(s)
        }
        if (!w.has(id)) w.give(id)
        const hit = (lethal: boolean) =>
          ctx.bus.emit('zombie:hit', {
            id: 1,
            part: 'torso',
            damage: 10,
            point: V(0, 1, -3),
            dir: V(0, 0, -1),
            weapon: id,
            lethal,
          })
        hit(false)
        if (id === 'smg') expect(holds).toEqual([])
        else expect(holds[0]).toBeLessThan(0.04)
        holds.length = 0
        for (let i = 0; i < 20; i++) {
          ctx.now += 0.05
          hit(true)
        }
        longest[id] = Math.max(...holds)
        expect(longest[id]).toBeLessThan(0.1)
        if (id === 'smg') expect(holds.length).toBeLessThanOrEqual(4)
      }
      expect(longest.pump).toBeGreaterThan(longest.smg * 1.8)
      expect(longest.lever).toBeGreaterThan(longest.smg * 1.8)
    })
  })
  for (const id of ['lever'])
    for (const aimed of [false, true])
      it(`works the ${id} of the ${id}${aimed ? ', aimed' : ''} after a shot and keeps the gun out of the view`, async () => {
        const { ctx, keys, run, w } = await armed(),
          show = () => {
            ctx.player.frame(STEP, 1)
            w.frame(STEP, 1)
            ctx.scene.updateMatrixWorld(true)
          }
        w.give(id)
        if (aimed) keys.press('aim')
        for (let i = 0; i < 150; i++) {
          run(STEP)
          show()
        }
        const gun = ctx.scene.getObjectByName('gun in hand')!.children[0].children.find(c => c.name === id)!,
          part = gun.children.map(c => c.getObjectByName(id)).find(o => o)!
        const ahead = () => V(0, 0, -1).applyQuaternion(gun.getWorldQuaternion(new THREE.Quaternion())),
          rest = ahead(),
          home = part.position.clone(),
          turn = part.rotation.x
        keys.press('fire')
        run(STEP)
        keys.release('fire')
        show()
        let worst = 0,
          moved = 0
        for (let t = 0; t < 1.1; t += STEP) {
          run(STEP)
          show()
          if (t > 0.2) worst = Math.max(worst, (ahead().angleTo(rest) * 180) / Math.PI)
          moved = Math.max(moved, part.position.distanceTo(home) / 0.08, Math.abs(part.rotation.x - turn) / 0.8)
        }
        expect(moved).toBeGreaterThan(1)
        expect(worst).toBeLessThan(12)
      })
})

it.each(IDS)(
  '%s: the arms come from below only for a gun that is held further out, and from where they were for all others and in a reload',
  async id => {
    const p = await play(id, 1),
      { arms } = p.look.reach,
      far = HOLDS[id].out !== undefined,
      was = (side: 'left' | 'right') => {
        const { shoulder, pole } = arms[side],
          x = side === 'left' ? -1 : 1
        return shoulder.distanceTo(V(0.2 * x, -0.27, 0.06)) + pole.distanceTo(V(0.75 * x, -1, 0).normalize())
      }
    const now = () => Math.max(was('left'), was('right')),
      least = () => Math.min(was('left'), was('right'))
    if (far) expect(least()).toBeGreaterThan(0.1)
    else expect(now()).toBeLessThan(1e-6)
    p.keys.press('aim')
    for (let i = 0; i < 60; i++) p.step()
    if (far) expect(least()).toBeGreaterThan(0.1)
    else expect(now()).toBeLessThan(1e-6)
    p.keys.clear()
    p.slot.mag = 0
    p.keys.tap('reload')
    for (let i = 0; i < 60; i++) p.step()
    expect(p.stage).not.toBe('none')
    expect(now()).toBeLessThan(0.01)
  },
)
