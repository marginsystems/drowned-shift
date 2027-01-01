// The air of the harpoon gun: a blast on the frame of the shot, and a streak from the muzzle to the spear and no further.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createBreath } from '../../src/weapons/breath.ts'
import { createFlight } from '../../src/weapons/flight.ts'
import { createShot } from '../../src/weapons/shot.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { STEP } from '../../src/contract.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  eye = V(0, 1.6, 0),
  off = V(0.12, -0.12, -0.8),
  speed = V(0, 0, -62)
const STREAK = 34
const hall = (wall: number) =>
  createStage([box(-20, -1, -40, 20, 0, 20), box(-20, 0, wall - 0.2, 20, 4, wall, 'metal')], [], V(0, 0, 0), 1e6).ctx
/** Every corner that can be seen: its place and how thick the mist is there. */
function seen(mesh: THREE.Mesh, what: 'streak' | 'blast') {
  const p = mesh.geometry.attributes.position,
    c = mesh.geometry.attributes.color,
    list: { at: THREE.Vector3; alpha: number }[] = []
  for (let i = what === 'streak' ? 0 : STREAK; i < (what === 'streak' ? STREAK : p.count); i++)
    list.push({ at: V(p.getX(i), p.getY(i), p.getZ(i)), alpha: c.getW(i) })
  return list
}
const size = (list: { at: THREE.Vector3 }[]) =>
  new THREE.Box3()
    .setFromPoints(list.map(o => o.at))
    .getSize(V(0, 0, 0))
    .length()

describe('the air of the harpoon gun', () => {
  it('stands at the muzzle on the frame of the shot, and nothing is left half a second later', () => {
    const b = createBreath()
    b.frame(0, eye, 0, false)
    expect(size(seen(b.mesh, 'blast'))).toBe(0)
    b.fire(1, eye, speed, off, 5, 0)
    b.frame(1, eye, 0, false)
    const blast = seen(b.mesh, 'blast'),
      muzzle = eye.clone().add(off)
    expect(size(blast)).toBeGreaterThan(0.2)
    expect(Math.min(...blast.map(o => o.alpha))).toBeGreaterThan(0.3)
    for (const o of blast) expect(o.at.distanceTo(muzzle)).toBeLessThan(0.4)
    b.frame(1.5, eye, 0.1, true)
    expect(size(seen(b.mesh, 'blast')) + size(seen(b.mesh, 'streak'))).toBe(0)
  })
  it('leaves as two jets when aimed, longer than they are high, and the target between them stays clear', () => {
    const b = createBreath(),
      low = V(0, -0.05, -0.8)
    b.fire(0, eye, speed, low, 5, 1)
    let before = 0
    for (const t of [0, 0.03, 0.1, 0.2]) {
      b.frame(t, eye, t, false)
      const blast = seen(b.mesh, 'blast'),
        jets = [0, 1].map(k => blast.slice(k * 4, k * 4 + 4))
      for (const c of jets) {
        expect(Math.abs(c[0].at.x + c[2].at.x) / 2, `${t}`).toBeGreaterThan(0.025)
        expect(new Set(c.map(o => Math.sign(o.at.x))).size).toBe(1)
        expect(c[0].at.distanceTo(c[1].at), `${t}`).toBeGreaterThan(c[0].at.distanceTo(c[2].at) * 1.2)
      }
      expect(Math.sign(jets[0][0].at.x)).toBe(-Math.sign(jets[1][0].at.x))
      const far = Math.max(...jets.flat().map(o => Math.abs(o.at.x)))
      expect(far).toBeGreaterThan(before)
      before = far
    }
  })
  it('shows its front to the eye wherever it is shot, because the back is not drawn', () => {
    const b = createBreath(),
      index = b.mesh.geometry.index!,
      place = b.mesh.geometry.attributes.position,
      corner = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)],
      face = new THREE.Triangle(),
      n = V(0, 0, 0)
    expect((b.mesh.material as THREE.Material).side).toBe(THREE.FrontSide)
    for (const aimed of [0, 1])
      for (let yaw = 0; yaw < 6; yaw += 0.7)
        for (const pitch of [-1.2, 0, 0.9]) {
          const turn = new THREE.Euler(pitch, yaw, 0, 'YXZ'),
            away = speed.clone().applyEuler(turn),
            muzzle = (aimed ? V(0, -0.05, -0.8) : off.clone()).applyEuler(turn)
          b.fire(0, eye, away, muzzle, 5, aimed)
          for (const t of [0.017, 0.1]) {
            b.frame(t, eye, t, false)
            let faces = 0
            for (let i = 0; i < index.count; i += 3) {
              corner.forEach((c, k) => c.fromBufferAttribute(place, index.getX(i + k)))
              face.set(corner[0], corner[1], corner[2])
              if (face.getArea() < 1e-7) continue
              // The streak is seen from one side of its line. Aimed, the eye sits all but on that line, and the gun hides it.
              if (aimed && index.getX(i) < STREAK) continue
              faces++
              expect(
                face.getNormal(n).dot(corner[0].clone().sub(eye)),
                `aimed ${aimed} yaw ${yaw} pitch ${pitch} at ${t}, face ${i / 3}`,
              ).toBeLessThan(0)
            }
            expect(faces).toBeGreaterThanOrEqual(6)
          }
        }
  })
  it('has no edge and no hole in its pictures', () => {
    const image = (createBreath().mesh.material as THREE.MeshStandardMaterial).map!.image as {
        data: Uint8Array
        width: number
        height: number
      },
      side = image.height,
      a = (k: number, x: number, y: number) => image.data[(y * image.width + k * side + x) * 4 + 3]
    expect(image.width).toBe(side * 3)
    for (const k of [0, 2])
      for (let i = 0; i < side; i++)
        for (const [x, y] of [
          [i, 0],
          [i, side - 1],
          [0, i],
          [side - 1, i],
        ])
          expect(a(k, x, y), `picture ${k} at ${x}, ${y}`).toBeLessThan(26)
    let least = 255,
      most = 0
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++)
        if (Math.hypot(x - side / 2, y - side / 2) < side * 0.15) {
          least = Math.min(least, a(0, x, y))
          most = Math.max(most, a(0, x, y))
        }
    expect(most).toBeGreaterThan(120)
    expect(least).toBeGreaterThan(most * 0.25)
  })
  for (const fps of [25, 60, 144])
    it(`leads from the muzzle to the spear and never through the wall it sticks in, at ${fps} frames a second`, () => {
      const ctx = hall(-9),
        flight = createFlight(ctx, createShot(ctx), {
          harpoon: () => new THREE.Group(),
          flare: () => new THREE.Group(),
        })
      const mesh = flight.root.getObjectByName('breath') as THREE.Mesh,
        place = mesh.geometry.attributes.position.array
      ctx.camera.position.copy(eye)
      flight.launch(GUNS.harpoon, eye.clone(), V(0, 0, -1), 0, eye.clone().add(off))
      const spear = flight.root.children[flight.root.children.length - 1]
      let late = 0,
        drawn = 0,
        first = -1,
        stuck = 0
      for (let frame = 0; frame < fps * 0.7; frame++) {
        late += 1 / fps
        while (late >= STEP) {
          late -= STEP
          ctx.now += STEP
          flight.step(STEP)
        }
        flight.frame(ctx.now + late, late / STEP)
        const streak = seen(mesh, 'streak'),
          long = size(streak)
        for (const o of streak) expect(o.at.z).toBeGreaterThan(-9.01)
        if (long < 0.05) continue
        drawn++
        if (first < 0) first = frame
        expect(streak[0].at.distanceTo(eye.clone().add(off))).toBeLessThan(0.06)
        expect(streak[STREAK - 1].at.distanceTo(spear.position)).toBeLessThan(0.45)
        if (flight.rounds[0].live === 'stuck') stuck++
      }
      expect(first).toBeLessThanOrEqual(Math.ceil(fps / 60))
      expect(drawn).toBeGreaterThan(fps * 0.3)
      expect(stuck).toBeGreaterThan(fps * 0.2)
      expect(size(seen(mesh, 'streak'))).toBe(0)
      expect(mesh.geometry.attributes.position.array).toBe(place)
    })
  it('the flare has none, and what is left of a spear goes when the flare takes its place', () => {
    // Nothing in the way: after four seconds the spear is given up, while the mist behind it still hangs.
    const ctx = hall(-1000),
      flight = createFlight(ctx, createShot(ctx), { harpoon: () => new THREE.Group(), flare: () => new THREE.Group() }),
      mesh = flight.root.getObjectByName('breath') as THREE.Mesh
    const left = () => size(seen(mesh, 'streak')) + size(seen(mesh, 'blast')),
      tick = () => {
        ctx.now += STEP
        flight.step(STEP)
        flight.frame(ctx.now, 1)
      }
    flight.launch(GUNS.harpoon, eye.clone(), V(0, 0, -1), 0, eye.clone().add(off))
    for (let i = 0; i < 300 && flight.rounds[0].live !== 'no'; i++) tick()
    expect(flight.rounds[0].live).toBe('no')
    expect(left()).toBeGreaterThan(1)
    flight.launch(GUNS.flare, eye.clone(), V(0, 0, -1), 0, eye.clone().add(off))
    expect(flight.rounds).toHaveLength(1)
    for (let i = 0; i < 6; i++) {
      tick()
      expect(left()).toBe(0)
    }
  })
})
