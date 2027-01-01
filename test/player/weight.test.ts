// The weight of the body: what the eye and the gun do when it starts, stops, lands and turns, and what they must never do to the aim.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from './room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
async function stage(id = 'carbine', height = 0) {
  const s = createStage([box(-60, -1, -90, 60, 0, 60)], [], V(0, 0, 0)),
    { ctx } = s,
    player = createPlayer(ctx),
    w = createWeapons(ctx)
  ctx.player = player
  ctx.weapons = w
  await player.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  if (id !== 'sidearm') w.give(id)
  const arm = ctx.scene.getObjectByName('gun in hand')!.children[0],
    p = V(0, 0, 0),
    wide = 50 / Math.tan((26 * Math.PI) / 180)
  // Only the direct child is the rifle. A shotgun also has a moving part named lever.
  const gun = arm.children.find(o => o.name === id)!
  const tick = () => {
    ctx.now += STEP
    player.step(STEP)
    w.step(STEP)
    player.frame(STEP, 1)
    w.frame(STEP, 1)
  }
  const run = (seconds: number, each?: () => void) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      tick()
      each?.()
    }
  }
  /** Where a point of the gun is in the picture, in per cent of its height from the middle. */
  const seen = (name: string) => {
    ctx.scene.updateMatrixWorld(true)
    gun.getObjectByName(name)!.getWorldPosition(p).applyMatrix4(ctx.camera.matrixWorldInverse)
    return new THREE.Vector2(p.x, p.y).multiplyScalar(wide / -p.z)
  }
  /** What one lays on the mark, in the same way: the rear sight, or the bead of a gun that has nothing else. */
  const mark = () => {
    const over = HOLDS[id].over
    if (!over) return seen('sight')
    ctx.scene.updateMatrixWorld(true)
    arm.worldToLocal(gun.getObjectByName('sight')!.getWorldPosition(p)).z = -over.at
    arm.localToWorld(p).applyMatrix4(ctx.camera.matrixWorldInverse)
    return new THREE.Vector2(p.x, p.y).multiplyScalar(wide / -p.z)
  }
  run(2)
  if (height) {
    player.position.y = height
    player.grounded = false
  }
  /** How far the eye is ahead of where it belongs, and above it. */
  const eye = () => ({
    ahead: player.position.z - ctx.camera.position.z,
    above: ctx.camera.position.y - player.position.y - 1.65,
  })
  return { ...s, player, w, run, seen, mark, eye }
}

describe('weight', () => {
  it('kicks the Tallyman on the click, then yields at the shoulder without dragging the shot off its line', async () => {
    const { ctx, player, run, keys } = await stage('sidearm')
    const origin = player.eye(new THREE.Vector3()),
      aimed = player.look(new THREE.Vector3())
    let shots = 0
    ctx.bus.on('weapon:fire', e => {
      shots++
      expect(e.origin.distanceTo(origin)).toBeLessThan(1e-7)
      expect(e.dir.angleTo(aimed)).toBeLessThan(0.002)
    })
    const travel = () => ctx.camera.position.distanceTo(origin)
    keys.tap('fire')
    run(STEP)
    expect(ctx.camera.rotation.x).toBeGreaterThan(0.03)
    expect(ctx.camera.fov).toBeLessThan(ctx.settings.fov - 0.9)
    expect(travel()).toBeLessThan(1e-6)
    run(2 * STEP)
    expect(travel()).toBeGreaterThan(0.016)
    expect(travel()).toBeLessThan(0.018)
    const back = ctx.camera.position.clone().sub(origin)
    expect(back.angleTo(ctx.camera.getWorldDirection(new THREE.Vector3()).negate())).toBeLessThan(1e-6)
    // Hit stop can draw the same simulation instant many times.
    for (let i = 0; i < 4; i++) player.frame(STEP, 1)
    expect(travel()).toBeCloseTo(back.length(), 9)
    run(6 * STEP)
    keys.tap('fire')
    run(2 * STEP)
    expect(shots).toBe(2)
    run(1)
    expect(travel()).toBeLessThan(1e-6)
    expect(ctx.camera.getWorldDirection(new THREE.Vector3()).angleTo(aimed)).toBeLessThan(1e-6)
  })
  it('braces the shoulder behind the sights and respects shake, fewer flashes and restarts', async () => {
    const recoil = async (aim: boolean, shake = 1, fewer = false, upgraded = false) => {
      const { ctx, player, run, keys, w } = await stage('sidearm')
      ctx.settings.shake = shake
      ctx.settings.fewerFlashes = fewer
      if (upgraded) w.overhaul!('sidearm', 1.5)
      if (aim) keys.press('aim')
      run(2)
      keys.tap('fire')
      run(3 * STEP)
      const at = player.eye(new THREE.Vector3()),
        back = ctx.camera.position.distanceTo(at)
      player.reset()
      player.frame(STEP, 1)
      expect(ctx.camera.position.distanceTo(at)).toBeLessThan(1e-6)
      return back
    }
    const hip = await recoil(false)
    expect(await recoil(true)).toBeCloseTo(hip * 0.6, 6)
    expect(await recoil(false, 0.5)).toBeCloseTo(hip / 2, 6)
    expect(await recoil(false, 0)).toBeLessThan(1e-6)
    expect(await recoil(false, 1, true)).toBeLessThan(1e-6)
    expect(await recoil(false, 1, false, true)).toBeGreaterThan(hip)
  })
  it('gathers a sprint within 0.25 s, and stands still again within 0.2 s and half a metre', async () => {
    const { player, keys, run } = await stage()
    let t = 0
    keys.input.move.y = 1
    keys.press('sprint')
    run(0.25, () => {
      t++
      if (t === 4) expect(-player.velocity.z).toBeGreaterThan(2.5)
    })
    const top = -player.velocity.z
    run(0.5)
    expect(top).toBeCloseTo(-player.velocity.z, 5)
    keys.clear()
    const from = player.position.z
    run(0.2)
    expect(player.velocity.length()).toBe(0)
    expect(from - player.position.z).toBeLessThan(0.5)
  })
  it('the head stays behind when a sprint starts and goes on when it stops, less so at a walk, and never turns the aim', async () => {
    const swing = async (sprint: boolean, shake = 1) => {
      const { ctx, player, keys, run, eye } = await stage(),
        look = V(0, 0, 0)
      ctx.settings.shake = shake
      let least = 0,
        most = 0,
        off = 0
      const each = () => {
        const e = eye().ahead
        least = Math.min(least, e)
        most = Math.max(most, e)
        off = Math.max(off, player.look(look).angleTo(V(0, 0, -1)))
      }
      keys.input.move.y = 1
      if (sprint) keys.press('sprint')
      run(0.3, each)
      const start = least
      run(0.7)
      most = 0
      keys.clear()
      run(0.5, each)
      expect(off).toBe(0)
      return { start, stop: most }
    }
    const walk = await swing(false),
      sprint = await swing(true)
    expect(sprint.start).toBeLessThan(-0.015)
    expect(sprint.stop).toBeGreaterThan(0.03)
    expect(sprint.stop).toBeLessThan(0.09)
    expect(walk.stop).toBeLessThan(sprint.stop * 0.6)
    const still = await swing(true, 0)
    expect(Math.abs(still.start)).toBeLessThan(1e-9)
    expect(still.stop).toBeLessThan(1e-9)
  })
  it('a landing goes through the eye and the gun, the harder the further it was, and is over soon', async () => {
    const land = async (height: number, shake = 1) => {
      const { ctx, keys, run, eye, seen } = await stage('carbine', height),
        rest = (await stage()).seen('muzzle').y
      ctx.settings.shake = shake
      let landed = false,
        low = 0,
        gun = 0,
        high = 0
      ctx.bus.on('player:land', () => {
        landed = true
      })
      if (!height) keys.tap('jump')
      while (!landed) {
        run(STEP)
        high = Math.max(high, seen('muzzle').y - rest)
      }
      run(0.4, () => {
        low = Math.min(low, eye().above)
        gun = Math.min(gun, seen('muzzle').y - rest)
      })
      expect(Math.abs(eye().above)).toBeLessThan(0.006)
      return { low: -low * 1000, gun: -gun, high }
    }
    const jump = await land(0),
      two = await land(2),
      four = await land(4)
    expect(jump.low).toBeGreaterThan(35)
    expect(jump.low).toBeLessThan(60)
    expect(two.low).toBeGreaterThan(jump.low * 1.6)
    expect(four.low).toBeGreaterThan(two.low * 1.4)
    expect(four.low).toBeLessThan(170)
    // It floats up in the fall and is driven down by the floor.
    expect(jump.high).toBeGreaterThan(2)
    expect(jump.gun).toBeGreaterThan(4)
    expect(two.gun).toBeGreaterThan(jump.gun * 1.3)
    expect(four.gun).toBeGreaterThan(two.gun * 1.3)
    expect((await land(2, 0)).low).toBeLessThan(1e-6)
  })
  it('the eye is lowest when a foot lands, at a walk and at a sprint', async () => {
    for (const sprint of [false, true]) {
      const { ctx, keys, run, eye } = await stage(),
        at: number[] = [],
        all: number[] = []
      let step = false
      keys.input.move.y = 1
      if (sprint) keys.press('sprint')
      run(1)
      ctx.bus.on('player:step', () => {
        step = true
      })
      run(1.5, () => {
        all.push(eye().above)
        if (step) at.push(eye().above)
        step = false
      })
      const low = Math.min(...all),
        high = Math.max(...all)
      expect(high - low).toBeGreaterThan(0.008)
      expect(high - low).toBeLessThan(0.03)
      expect(at.length).toBeGreaterThan(6)
      for (const y of at) expect((y - low) / (high - low), sprint ? 'sprint' : 'walk').toBeLessThan(0.6) // a step of the clock is a tenth of a step of the foot
      expect(at.reduce((a, b) => a + b) / at.length - low).toBeLessThan((high - low) * 0.35)
    }
  })
  it('the gun trails a quick turn at the hip, swings past and is still again in a third of a second', async () => {
    const { keys, run, seen } = await stage(),
      rest = seen('muzzle').x
    let past = 0
    for (let i = 0; i < 9; i++) {
      keys.look.yaw = Math.PI / 18
      run(STEP)
    }
    expect(seen('muzzle').x - rest).toBeGreaterThan(6)
    run(0.34, () => {
      past = Math.min(past, seen('muzzle').x - rest)
    })
    expect(past).toBeLessThan(-0.4)
    expect(Math.abs(seen('muzzle').x - rest)).toBeLessThan(0.3)
  })
  it('the sights are in the middle before the time of the table is over and do not leave it, standing, walking, turning or out of a sprint', async () => {
    for (const id in GUNS) {
      const calm = await stage(id)
      calm.keys.press('aim')
      calm.run(1.5)
      const rest = calm.seen('muzzle').clone()
      for (const how of ['stand', 'walk', 'turn', 'sprint']) {
        const { keys, run, seen, mark } = await stage(id)
        if (how === 'walk' || how === 'sprint') keys.input.move.y = 1
        if (how === 'sprint') keys.press('sprint')
        run(0.8)
        let worst = 0,
          n = 0
        keys.press('aim')
        run(Math.ceil((GUNS[id].feel.aim + (how === 'sprint' ? GUNS[id].feel.wake : 0)) / STEP) * STEP) // out of a sprint they begin a little later
        run(1.2, () => {
          if (how === 'turn') keys.look.yaw = 0.02 * Math.cos(n++ / 8)
          worst = Math.max(worst, mark().length(), seen('muzzle').sub(rest).length())
        })
        expect(worst, `${id}, ${how}`).toBeLessThan(0.3)
      }
    }
  }, 20000)
})
