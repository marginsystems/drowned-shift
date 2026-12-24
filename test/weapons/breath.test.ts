// The air of the harpoon gun: a blast on the frame of the shot, and a streak from the muzzle to the spear and no further.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createBreath } from '../../src/weapons/breath.ts'
import { createFlight } from '../../src/weapons/flight.ts'
import { createShot } from '../../src/weapons/shot.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { STEP } from '../../src/contract.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), eye = V(0, 1.6, 0), off = V(0.12, -0.12, -0.8), speed = V(0, 0, -62)
const STREAK = 34
const hall = (wall: number) => createStage([box(-20, -1, -40, 20, 0, 20), box(-20, 0, wall - 0.2, 20, 4, wall, 'metal')], [], V(0, 0, 0), 1e6).ctx
/** Every corner that can be seen: its place and how thick the mist is there. */
function seen(mesh: THREE.Mesh, what: 'streak' | 'blast') {
  const p = mesh.geometry.attributes.position, c = mesh.geometry.attributes.color, list: { at: THREE.Vector3; alpha: number }[] = []
  for (let i = what === 'streak' ? 0 : STREAK; i < (what === 'streak' ? STREAK : p.count); i++) list.push({ at: V(p.getX(i), p.getY(i), p.getZ(i)), alpha: c.getW(i) })
  return list
}
const size = (list: { at: THREE.Vector3 }[]) => new THREE.Box3().setFromPoints(list.map(o => o.at)).getSize(V(0, 0, 0)).length()

describe('the air of the harpoon gun', () => {
  it('stands at the muzzle on the frame of the shot, and nothing is left half a second later', () => {
    const b = createBreath(); b.frame(0, eye, 0, false); expect(size(seen(b.mesh, 'blast'))).toBe(0)
    b.fire(1, eye, speed, off, 5, 0); b.frame(1, eye, 0, false)
    const blast = seen(b.mesh, 'blast'), muzzle = eye.clone().add(off)
    expect(size(blast)).toBeGreaterThan(0.2); expect(Math.min(...blast.map(o => o.alpha))).toBeGreaterThan(0.3); for (const o of blast) expect(o.at.distanceTo(muzzle)).toBeLessThan(0.4)
    b.frame(1.5, eye, 0.1, true); expect(size(seen(b.mesh, 'blast')) + size(seen(b.mesh, 'streak'))).toBe(0)
  })
  it('goes left and right of the target when aimed', () => {
    const b = createBreath(), low = V(0, -0.05, -0.8); b.fire(0, eye, speed, low, 5, 1)
    for (const t of [0, 0.03, 0.1, 0.2]) {
      b.frame(t, eye, t, false); const blast = seen(b.mesh, 'blast'), middle = (k: number) => blast.slice(k * 4, k * 4 + 4).reduce((sum, o) => sum + o.at.x / 4, 0), half = (k: number) => blast[k * 4].at.distanceTo(blast[k * 4 + 3].at) / 2 / Math.SQRT2
      expect(Math.abs(middle(0)) - half(0), `${t}`).toBeGreaterThan(0.04); expect(Math.abs(middle(1)) - half(1), `${t}`).toBeGreaterThan(0.04); expect(middle(0) * middle(1)).toBeLessThan(0)
    }
  })
  for (const fps of [25, 60, 144]) it(`leads from the muzzle to the spear and never through the wall it sticks in, at ${fps} frames a second`, () => {
    const ctx = hall(-9), flight = createFlight(ctx, createShot(ctx), { harpoon: () => new THREE.Group(), flare: () => new THREE.Group() })
    const mesh = flight.root.getObjectByName('breath') as THREE.Mesh, place = mesh.geometry.attributes.position.array
    ctx.camera.position.copy(eye); flight.launch(GUNS.harpoon, eye.clone(), V(0, 0, -1), 0, eye.clone().add(off)); const spear = flight.root.children[flight.root.children.length - 1]
    let late = 0, drawn = 0, first = -1, stuck = 0
    for (let frame = 0; frame < fps * 0.7; frame++) {
      late += 1 / fps; while (late >= STEP) { late -= STEP; ctx.now += STEP; flight.step(STEP) }
      flight.frame(ctx.now + late, late / STEP); const streak = seen(mesh, 'streak'), long = size(streak)
      for (const o of streak) expect(o.at.z).toBeGreaterThan(-9.01)
      if (long < 0.05) continue
      drawn++; if (first < 0) first = frame
      expect(streak[0].at.distanceTo(eye.clone().add(off))).toBeLessThan(0.06); expect(streak[STREAK - 1].at.distanceTo(spear.position)).toBeLessThan(0.45)
      if (flight.rounds[0].live === 'stuck') stuck++
    }
    expect(first).toBeLessThanOrEqual(Math.ceil(fps / 60)); expect(drawn).toBeGreaterThan(fps * 0.3); expect(stuck).toBeGreaterThan(fps * 0.2); expect(size(seen(mesh, 'streak'))).toBe(0)
    expect(mesh.geometry.attributes.position.array).toBe(place)
  })
  it('the flare has none, and what is left of a spear goes when the flare takes its place', () => {
    // Nothing in the way: after four seconds the spear is given up, while the mist behind it still hangs.
    const ctx = hall(-1000), flight = createFlight(ctx, createShot(ctx), { harpoon: () => new THREE.Group(), flare: () => new THREE.Group() }), mesh = flight.root.getObjectByName('breath') as THREE.Mesh
    const left = () => size(seen(mesh, 'streak')) + size(seen(mesh, 'blast')), tick = () => { ctx.now += STEP; flight.step(STEP); flight.frame(ctx.now, 1) }
    flight.launch(GUNS.harpoon, eye.clone(), V(0, 0, -1), 0, eye.clone().add(off)); for (let i = 0; i < 300 && flight.rounds[0].live !== 'no'; i++) tick()
    expect(flight.rounds[0].live).toBe('no'); expect(left()).toBeGreaterThan(1)
    flight.launch(GUNS.flare, eye.clone(), V(0, 0, -1), 0, eye.clone().add(off)); expect(flight.rounds).toHaveLength(1); for (let i = 0; i < 6; i++) { tick(); expect(left()).toBe(0) }
  })
})
