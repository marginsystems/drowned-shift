import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { BOARDS, type Boards } from '../../src/stations/boards.ts'
import { createHands, HAMMER, swing } from '../../src/stations/hands.ts'
import { createLook } from '../../src/stations/materials.ts'
import { readShapes } from '../../src/stations/sculpt.ts'
import { createFake } from './fake.ts'
import { hall } from './hall.ts'

describe('the hands', () => {
  const file = readFileSync('public/stations/sculpt.bin'),
    bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  it('are read from the file whole', () => {
    const shapes = readShapes(bytes)
    expect([...shapes.keys()]).toEqual([
      'grip',
      'palm',
      'hold',
      'hug',
      'pinch',
      'claw',
      'reach',
      'forearm',
      'drowned',
      'glove-left',
      'glove-right',
      'boot',
    ])
    for (const [name, s] of shapes) {
      const points = s.p.length / 3
      expect(s.c!.length / 4, name).toBe(points)
      expect(s.k.length, name).toBe(points)
      expect(Math.max(...s.i), name).toBe(points - 1)
      for (let i = 0; i < s.n.length; i += 3) expect(Math.hypot(s.n[i], s.n[i + 1], s.n[i + 2]), name).toBeCloseTo(1, 1)
    }
  })
  it('hit the nail with each blow, and are there only while a plank is nailed', async () => {
    const { fake, stations } = hall({ binary: () => Promise.resolve(bytes) })
    await stations.init()
    const root = fake.ctx.scene.getObjectByName('stations:hands')!,
      hammer = root.getObjectByName('hammer')!,
      face = new THREE.Vector3(),
      eye = new THREE.Vector3(-6.4, 1.6, -5.6),
      way = new THREE.Vector3()
    fake.ctx.camera.position.copy(eye)
    fake.ctx.camera.rotation.set(-0.1, 0, 0)
    fake.ctx.camera.updateMatrixWorld()
    fake.ctx.player.position.set(eye.x, 0, eye.z)
    fake.tear('w2')
    fake.run(stations, 2)
    expect(root.visible).toBe(false)
    let hits = 0
    for (let p = 0.01, was = 0; p < 1; was = p, p += 0.01) {
      fake.rules.prompt = { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold: 1 }
      fake.rules.progress = p
      fake.run(stations, STEP)
      if (!BOARDS.blows.some(b => was < b && p >= b - 1e-9)) continue
      hits++
      const work = stations.boards.work!
      hammer.localToWorld(face.set(...HAMMER.face)).sub(eye)
      way.copy(work.point).sub(eye)
      expect(face.angleTo(way), `blow at ${p}`).toBeLessThan(0.09)
      expect(face.length()).toBeLessThan(way.length() + 0.02)
    }
    expect(hits).toBe(3)
    fake.rules.prompt = null
    fake.rules.progress = 0
    fake.run(stations, 1)
    expect(root.visible).toBe(false)
  })
  it('swing back between the blows', () => {
    for (const b of BOARDS.blows) expect(swing(b)).toBeCloseTo(0)
    expect(swing(0.65)).toBeGreaterThan(0.6)
  })
  it('hold a tin only for as long as it takes, and never when the player is down', () => {
    const { fake, stations, run } = hall(),
      hand = fake.ctx.scene.getObjectByName('stations:eat')!
    fake.perk('sealegs')
    run(1)
    expect(hand.visible).toBe(true)
    run(2)
    expect(hand.visible).toBe(false)
    fake.perk('ironbelly')
    run(1)
    fake.ctx.player.alive = false
    run(0.1)
    expect(hand.visible).toBe(false)
    expect(stations.lockers.eating).toBe(false)
  })
})

it('hands the same hammer to a late arm rig and hides the fallback on that frame', () => {
  const { ctx } = createFake(),
    look = createLook(ctx)
  const work = {
    p: 0.42,
    point: new THREE.Vector3(0.3, 0, -1),
    hold: new THREE.Vector3(-0.2, 0, -1),
    normal: new THREE.Vector3(0, 0, 1),
  }
  let ready = false,
    weight = 0,
    frames = 0
  const boards: Boards = {
    work,
    grips: [],
    press(w) {
      weight = w
    },
    nailed: () => 0,
    gripOf: () => null,
    reset() {},
    step() {},
    frame() {},
  }
  const tools: THREE.Mesh[] = [],
    faces: THREE.Vector3[] = []
  ctx.weapons.boarding = (hammer, face) => {
    tools.push(hammer)
    faces.push(face)
    if (!ready) return null
    return (target, back) => {
      frames++
      expect(target).toBe(boards.work)
      expect(back).toBe(target ? swing(work.p) : 0)
      return target ? 0.9 : 0
    }
  }
  const hands = createHands(ctx, look, boards),
    fallback = look.root.getObjectByName('stations:hands')!
  hands.frame(STEP, STEP)
  expect(fallback.visible).toBe(true)
  ready = true
  hands.frame(2 * STEP, STEP)
  expect(fallback.visible).toBe(false)
  expect(weight).toBe(0.9)
  expect(hands.up).toBe(weight)
  const attempts = tools.length
  hands.reset()
  hands.frame(3 * STEP, STEP)
  expect(fallback.visible).toBe(false)
  boards.work = null
  hands.frame(4 * STEP, STEP)
  expect(weight).toBe(0)
  expect(frames).toBe(3)
  expect(tools).toHaveLength(attempts)
  expect(new Set(tools).size).toBe(1)
  expect(new Set(faces).size).toBe(1)
})
