import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { createStations } from '../../src/stations/index.ts'
import { SIGN, WALL } from '../../src/stations/wall.ts'
import { createFake } from './fake.ts'

const fake = createFake(),
  stations = createStations(fake.ctx),
  { scene, camera, world, weapons } = fake.ctx,
  box = new THREE.Box3(),
  v = new THREE.Vector3()
const run = (s: number) => fake.run(stations, s),
  spotOf = (id: WeaponId) => world.wallWeapons.find(w => w.weapon === id)!
const root = (id: WeaponId) => scene.getObjectByName(`wall:${spotOf(id).id}`)!,
  leaf = (id: WeaponId) => scene.getObjectByName(`tag:${spotOf(id).id}`)!
const gun = (id: WeaponId) => {
  let hung: THREE.Object3D | null = null
  root(id).traverse(o => {
    if (o.name === 'hung') hung = o
  })
  return hung! as THREE.Object3D
}
const ALL: WeaponId[] = ['pump', 'smg', 'lever'],
  SETTLED = SIGN.wait + SIGN.fall * 1.45 + 0.1
/** Every board shows what rules sells at it: the gun and its price, or an empty place and what rounds cost. */
function agree(at: string) {
  for (const id of ALL) {
    const own = weapons.has(id)
    expect(gun(id).visible, `${at}: the ${id} hangs there`).toBe(!own)
    expect(leaf(id).rotation.x, `${at}: the tag of the ${id}`).toBeCloseTo(own ? Math.PI : 0, 5)
    if (!own) {
      expect(gun(id).position.y, at).toBeCloseTo(WALL.y + WALL.gun)
      expect(gun(id).position.x, at).toBeCloseTo(0)
    }
  }
}
/** The player at the board of a gun, looking at it. */
function stand(id: WeaponId, far = 1.3, side = 0) {
  const p = spotOf(id).position
  fake.ctx.player.position.set(p.x + side, 0, p.z - far)
  camera.position.set(p.x + side, 1.65, p.z - far)
  camera.lookAt(p.x, 1.4, p.z)
  camera.updateMatrixWorld()
}

beforeEach(() => {
  fake.clear()
  stations.reset()
  stand('smg')
})

describe('a tool board', () => {
  it('has the gun and its price until somebody signs it out, then the outline and what rounds cost', () => {
    run(0.1)
    agree('at first')
    fake.sign('smg')
    run(SETTLED)
    agree('with the smg')
    fake.sign('pump')
    run(SETTLED)
    agree('with two of them')
    // It takes the place of the smg, or of the pump.
    fake.sign('lever')
    run(SETTLED)
    agree('after the third')
    expect(ALL.filter(id => weapons.has(id)).length).toBeLessThan(3)
  })
  it('agrees with what the player carries after any order of guns, wherever they come from, and after a new run in the middle of it', () => {
    let seed = 7
    const dice = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
    for (let i = 0; i < 60; i++) {
      const id = ALL[Math.floor(dice() * 3)]
      stand(id)
      if (dice() < 0.15) {
        fake.clear()
        stations.reset()
        stand(id)
        run(STEP)
        agree(`new run ${i}`)
      } else if (!weapons.has(id)) {
        if (dice() < 0.5) fake.sign(id)
        else fake.give(dice() < 0.3 ? 'lmg' : id)
      }
      run(dice() < 0.5 ? dice() * 0.4 : SETTLED)
      for (const q of ALL) if (!weapons.has(q)) expect(gun(q).visible, `${i}: ${q}`).toBe(true)
      if (dice() < 0.5) {
        run(SETTLED)
        agree(`after ${i}`)
      }
    }
  })
  it('gives the gun to the hands: it leaves the hooks at once, never leaps, and is under the eye when it is gone', () => {
    for (const id of ALL)
      for (const [far, side] of [
        [1.3, 0],
        [0.45, 0.2],
        [1.8, -0.6],
      ]) {
        fake.clear()
        stations.reset()
        stand(id, far, side)
        run(0.1)
        const o = gun(id),
          rest = o.position.clone(),
          was = rest.clone(),
          at = `${id} from ${far} ${side}`
        let last = 0
        fake.sign(id)
        run(STEP * 4)
        expect(o.position.distanceTo(rest), at).toBeGreaterThan(0.004)
        was.copy(o.position)
        for (let t = STEP * 5; t < SIGN.take + 0.1; t += STEP) {
          run(STEP)
          if (!o.visible) break
          last = t
          expect(o.position.distanceTo(was), `${at}, a leap at ${t.toFixed(2)}`).toBeLessThan(0.35)
          was.copy(o.position)
          // Its barrel does not go into the boards it hangs on.
          box.makeEmpty()
          o.updateMatrixWorld(true)
          o.traverse(m => {
            const g = (m as THREE.Mesh).geometry
            if (g)
              for (let i = 0, p = g.getAttribute('position'); i < p.count; i++)
                box.expandByPoint(root(id).worldToLocal(m.localToWorld(v.fromBufferAttribute(p, i))))
          })
          expect(box.min.z, `${at}, into the board at ${t.toFixed(2)}`).toBeGreaterThan(0.045)
        }
        expect(last, at).toBeGreaterThan(SIGN.take - 0.05)
        expect(o.visible, at).toBe(false)
        root(id).localToWorld(v.copy(was))
        expect(v.y, `${at}, not down`).toBeLessThan(camera.position.y - 0.4)
      }
  })
  it('lets its tag fall forward and flat, not through the board, and only once the gun is off', () => {
    fake.sign('pump')
    run(SIGN.wait - 0.03)
    expect(leaf('pump').rotation.x).toBe(0)
    let was = 0,
      over = 0
    for (let t = 0; t < SETTLED; t += STEP) {
      run(STEP)
      const x = leaf('pump').rotation.x
      expect(x).toBeLessThanOrEqual(Math.PI + 1e-6)
      expect(Math.abs(x - was)).toBeLessThan(0.45)
      if (x < was - 1e-6) over++
      was = x
    }
    // It comes back a little when it strikes.
    expect(over).toBeGreaterThan(0)
    expect(was).toBeCloseTo(Math.PI, 5)
  })
  it('does not leap when a gun is lost and signed out again while its tag is still on the way', () => {
    for (const wait of [0.05, 0.12, 0.2]) {
      fake.sign('pump')
      run(SETTLED)
      weapons.slots.fill(null)
      run(wait)
      let was = leaf('pump').rotation.x
      expect(was).toBeGreaterThan(0.01)
      fake.sign('pump')
      for (let t = 0; t < SETTLED; t += STEP) {
        run(STEP)
        const x = leaf('pump').rotation.x
        expect(Math.abs(x - was), `lost for ${wait}, at ${t.toFixed(2)}`).toBeLessThan(0.45)
        was = x
      }
      agree(`lost for ${wait}`)
      weapons.slots.fill(null)
      run(SETTLED)
    }
  })
  it('stays as it is for rounds and for an overhaul', () => {
    fake.sign('smg')
    run(SETTLED)
    const { position: at } = spotOf('smg')
    fake.ctx.bus.emit('buy', { kind: 'ammo', id: 'smg', cost: 500, at })
    fake.ctx.bus.emit('buy', { kind: 'weapon', id: 'smg', cost: 3000, at, level: 1 })
    for (let t = 0; t < 0.6; t += STEP) {
      run(STEP)
      agree(`at ${t.toFixed(2)}`)
    }
  })
})
