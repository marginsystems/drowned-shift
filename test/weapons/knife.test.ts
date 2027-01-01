// The knife cuts what it is seen to touch, and nothing else.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { KNIFE } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  DEG = Math.PI / 180
const at = (deg: number, far: number, y = 0) => V(Math.sin(deg * DEG) * far, y, -Math.cos(deg * DEG) * far)
async function armed(places: THREE.Vector3[], pitch = 0) {
  const s = createStage([box(-30, -1, -30, 30, 0, 30)], places),
    { ctx } = s,
    stops: number[] = [],
    cuts: boolean[] = []
  ctx.fx = {
    hitStop: (t: number) => {
      stops.push(t)
    },
  } as never
  ctx.player = createPlayer(ctx)
  ctx.weapons = createWeapons(ctx)
  await ctx.player.init()
  await ctx.weapons.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  ctx.bus.on('melee', e => cuts.push(e.hit))
  ctx.player.pitch = pitch
  const run = (seconds: number, each?: () => void) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      ctx.now += STEP
      ctx.player.step(STEP)
      ctx.weapons.step(STEP)
      ctx.player.frame(STEP, 0)
      ctx.weapons.frame(STEP, 0)
      each?.()
    }
  }
  const knife = ctx.scene.getObjectByName('gun in hand')!.children.find(c => c.getObjectByName('knife'))!
  /** A point of the knife in front of the eye, as the picture shows it: the gun is drawn with its own field of view. */
  const seen = (x: number, y: number, z: number) => {
    ctx.scene.updateMatrixWorld(true)
    const p = knife.localToWorld(V(x, y, z)).applyMatrix4(ctx.camera.matrixWorldInverse),
      wide = Math.tan((ctx.camera.fov / 2) * DEG) / Math.tan(26 * DEG)
    return {
      right: Math.atan2(p.x * wide, -p.z) / DEG,
      up: Math.atan2(p.y * wide, -p.z) / DEG,
      far: p.length(),
      z: p.z,
    }
  }
  const body = (i = 0) => {
    const p = places[i]
        .clone()
        .setY(places[i].y + 1.3)
        .applyMatrix4(ctx.camera.matrixWorldInverse),
      flat = Math.hypot(places[i].x - ctx.player.position.x, places[i].z - ctx.player.position.z)
    return { right: Math.atan2(p.x, -p.z) / DEG, up: Math.atan2(p.y, -p.z) / DEG, flat }
  }
  run(0.5)
  return { ...s, run, stops, cuts, knife, seen, body }
}

describe('the knife', () => {
  it('has the tip of the blade in the body in the frame of the cut, near or far, to either side, on the way there and back', async () => {
    for (const deg of [0, 20, -20, 35, -35])
      for (const far of [0.75, 1.2, 1.8, 2.4]) {
        if (far > KNIFE.beside && Math.abs(deg) * DEG > KNIFE.cone) continue
        const { ctx, keys, run, dummies, seen, body, cuts } = await armed([at(deg, far)]),
          d = dummies.list[0],
          name = `${deg} degrees, ${far} m`
        for (const back of [false, true]) {
          if (back) {
            ctx.player.reset()
            d.health = 90
            cuts.length = 0
            run(0.5)
          }
          keys.tap('melee')
          let shown = false
          run(0.7, () => {
            if (shown || d.health > 0) return
            shown = true
            const tip = seen(0, 0, -0.175),
              b = body()
            expect(Math.abs(tip.right - b.right), name).toBeLessThan(5)
            expect(Math.abs(tip.up - b.up), name).toBeLessThan(5)
            const deep = tip.far - (b.flat - 0.2)
            expect(deep, name).toBeGreaterThan(-0.12)
            expect(deep, `${name}: out at the back`).toBeLessThan(0.3)
          })
          expect(cuts, name).toEqual([true])
          expect(shown, name).toBe(true)
        }
      }
  })
  it('does not cut who is out of its reach: too far, too far to the side, or behind', async () => {
    for (const [deg, far] of [
      [0, 2.65],
      [20, 2.65],
      [35, 2.1],
      [-35, 2.1],
      [50, 1],
      [-50, 1],
      [180, 0.8],
    ]) {
      const { keys, run, dummies, cuts, stops } = await armed([at(deg, far)])
      keys.tap('melee')
      run(0.7)
      expect(dummies.list[0].took, `${deg} degrees, ${far} m`).toEqual([])
      expect(cuts).toEqual([false])
      expect(stops).toEqual([])
    }
  })
  it("ends its lunge at arm's length", async () => {
    for (const far of [1.3, 1.8, 2.4]) {
      const { keys, run, body } = await armed([at(0, far)])
      keys.tap('melee')
      run(0.7)
      expect(body().flat, `${far} m`).toBeGreaterThan(0.8)
      expect(body().flat, `${far} m`).toBeLessThan(1.05)
    }
  })
  it('takes the one in the middle before one at the edge, and only one', async () => {
    const { keys, run, dummies } = await armed([at(38, 1.1), at(0, 1.2)])
    keys.tap('melee')
    run(0.7)
    expect(dummies.list.map(d => d.took.length)).toEqual([0, 1])
  })
  it('cuts who walks into the blade just after it is out, once', async () => {
    const places = [at(0, 5)],
      { keys, run, dummies, cuts } = await armed(places)
    keys.tap('melee')
    run(Math.ceil(KNIFE.hit / STEP) * STEP)
    expect(cuts).toEqual([false])
    places[0].copy(at(0, 1.1))
    run(0.5)
    expect(dummies.list[0].took).toHaveLength(1)
    expect(cuts).toEqual([false, true])
  })
  it('reaches one that crawls at the feet when the view goes down to it', async () => {
    const { keys, run, dummies } = await armed([at(0, 1.1, -0.95)], -0.6)
    keys.tap('melee')
    run(0.7)
    expect(dummies.list[0].took).toHaveLength(1)
  })
  it('stops the world for a moment and stays in the body for one, then comes out the way it went in', async () => {
    const { keys, run, dummies, stops, seen, knife } = await armed([at(0, 1)]),
      d = dummies.list[0]
    keys.tap('melee')
    while (d.health > 0) run(STEP)
    expect(stops).toEqual([KNIFE.stop])
    const first = seen(0, 0, -0.175)
    run(KNIFE.stick - STEP)
    const then = seen(0, 0, -0.175)
    expect(Math.abs(then.right - first.right)).toBeLessThan(6)
    expect(then.far).toBeGreaterThan(first.far - 0.05)
    run(0.5)
    expect(knife.visible).toBe(false)
  })
  it('never puts its own arm before the eye, on the way there or back, hit or miss', async () => {
    // Along the middle of the sleeve of public/weapons/hands.glb, which is what a player sees. It is a hand's breadth wide.
    const arm = [
      [-0.08, -0.03, 0.12],
      [-0.13, -0.05, 0.26],
      [-0.17, -0.07, 0.4],
      [-0.18, -0.08, 0.53],
    ]
    for (const deg of [0, 30, -30, 90]) {
      const { keys, run, seen, knife } = await armed([at(deg, 1.1)])
      for (const way of ['there', 'back']) {
        keys.tap('melee')
        run(0.6, () => {
          if (!knife.visible) return
          for (const [x, y, z] of arm) {
            const p = seen(x, y, z)
            if (p.z < 0)
              expect(
                Math.hypot(p.right, p.up) - Math.atan(0.07 / p.far) / DEG,
                `${way}, ${deg} degrees`,
              ).toBeGreaterThan(12)
          }
        })
      }
    }
  })
})
