import * as THREE from 'three'
import { expect, it } from 'vitest'
import type { Hit } from '../../src/contract.ts'
import { plainRig } from '../../src/zombies/fallback.ts'
import { Wounds } from '../../src/zombies/wounds.ts'
import { BONES, readRig } from '../../src/zombies/motion.ts'
import { SEEN, type Shown, View } from '../../src/zombies/view.ts'
import { makeLevel } from './level.ts'

type Mesh = THREE.Mesh<THREE.InstancedBufferGeometry>
const SLOTS = 8,
  NEAR = 9,
  rig = readRig(plainRig)
/** A body of three versions, each a point: what counts here is who is in which list. */
function bodies() {
  const material = new THREE.MeshStandardMaterial()
  return [
    [0, 1, 2].map(() => {
      const g = new THREE.BufferGeometry()
      for (const [name, n] of [
        ['position', 3],
        ['normal', 3],
        ['uv', 2],
        ['skinIndex', 4],
        ['skinWeight', 4],
      ] as const)
        g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(n * 3), n))
      g.setIndex([0, 1, 2])
      return { geometry: g, material }
    }),
  ]
}
/** One who stands with his feet at x, y, z. */
function one(x: number, y: number, z: number, seed = Math.abs(x * 0.137 + z * 0.0713) % 1): Shown {
  const wp = Float32Array.from(rig.bodies[0].rest),
    wq = new Float32Array(BONES * 4)
  for (let i = 0; i < BONES; i++) {
    wq[i * 4 + 3] = 1
    wp[i * 3] += x
    wp[i * 3 + 1] += y
    wp[i * 3 + 2] += z
  }
  return {
    body: 0,
    wp,
    wq,
    pp: wp.slice(),
    pq: wq.slice(),
    size: 1,
    gone: new Float32Array(BONES),
    wounds: new Wounds(),
    fade: 0,
    seed,
    wet: 0,
    moon: 0,
    outfit: 0,
  }
}
const eyeAt = (x: number, y: number, z: number, yaw = 0, pitch = 0, fov = SEEN.wide) => {
  const c = new THREE.PerspectiveCamera(fov, 1.6, 0.03, 200)
  c.position.set(x, y, z)
  c.rotation.set(pitch, yaw, 0, 'YXZ')
  c.updateMatrixWorld()
  return c
}
/** A view whose first pictures, with every mesh in them, are over. */
function ready(ray: View['ray'] = null) {
  const v = new View(rig, bodies(), SLOTS)
  v.ray = ray
  for (const m of v.group.children)
    for (let i = 0; i < 40; i++) {
      ;(m.onAfterShadow as () => void)()
      ;(m.onAfterRender as () => void)()
    }
  return v
}
const list = (m: Mesh, n: number) => Array.from({ length: n }, (_, i) => m.geometry.getAttribute('one').getX(i))
/** Who is drawn by this camera, as slot:version. */
function drawn(v: View, camera: THREE.Camera) {
  const out: string[] = []
  for (const m of v.group.children as Mesh[])
    if (m.visible) {
      ;(m.onBeforeRender as unknown as (r: null, s: null, c: THREE.Camera) => void)(null, null, camera)
      for (const s of list(m, m.geometry.instanceCount)) out.push(`${s}:${m.name.split('-')[2]}`)
    }
  return out.sort()
}
/** Whose shadow this light draws. */
function thrown(v: View, light: THREE.Camera) {
  const out: string[] = []
  for (const m of v.group.children as Mesh[])
    if (m.visible && m.castShadow) {
      ;(m.onBeforeShadow as unknown as (r: null, o: null, c: null, l: THREE.Camera) => void)(null, null, null, light)
      for (const s of list(m, m.geometry.instanceCount)) out.push(`${s}:${m.name.split('-')[2]}`)
    }
  return out.sort()
}
const moon = (x = 0, z = 0) => {
    const c = new THREE.OrthographicCamera(-11, 11, 11, -11, 0.5, 60)
    c.position.set(x, 20, z)
    c.lookAt(x, 0, z - 0.01)
    c.updateMatrixWorld()
    return c
  },
  below = eyeAt(0, -1.6, 0)

it('one behind your back is in no picture, but still throws a shadow', () => {
  const v = ready(),
    eye = eyeAt(0, 1.6, 0)
  v.frame([one(0, 0, -4), one(0, 0, 3)], 1, eye, NEAR, 0)
  expect(drawn(v, eye)).toEqual(['0:0'])
  expect(drawn(v, below)).toEqual(['0:1'])
  expect(thrown(v, moon())).toEqual(['0:1', '1:1'])
})

it('a light draws nobody whom it does not shine on, and nobody whose shadow falls far outside the picture', () => {
  const v = ready(),
    eye = eyeAt(0, 1.6, 0)
  v.frame([one(0, 0, -5), one(0, 0, 40, 0.4)], 1, eye, NEAR, 0)
  expect(thrown(v, moon(0, -5))).toEqual(['0:1'])
  expect(thrown(v, moon(0, 40))).toEqual([])
  expect(thrown(v, moon(60, 60))).toEqual([])
})

it('the mirror and the shadows take a coarser body than the picture', () => {
  const v = ready(),
    eye = eyeAt(0, 1.6, 0)
  v.frame([one(0, 0, -4), one(1, 0, -14), one(-2, 0, -30)], 1, eye, NEAR, 0)
  expect(drawn(v, eye)).toEqual(['0:0', '1:1', '2:2'])
  expect(drawn(v, below)).toEqual(['0:1', '1:1', '2:2'])
})

it('the version goes by the size on the screen, so that aiming brings the good one', () => {
  const v = ready(),
    far = one(0, 0, -20),
    eye = eyeAt(0, 1.6, 0),
    aims = eyeAt(0, 1.6, 0, 0, 0, 30)
  v.frame([far], 1, eye, NEAR, 0)
  expect(drawn(v, eye)).toEqual(['0:1'])
  v.frame([far], 1, aims, NEAR, 0)
  expect(drawn(v, aims)).toEqual(['0:0'])
})

it('nobody flickers between two versions at the distance where they change', () => {
  const v = ready(),
    eye = eyeAt(0, 1.6, 0),
    seen = new Set<string>()
  for (let i = 0; i < 40; i++) {
    v.frame([one(0, 0, -9 - (i % 2 ? 0.1 : -0.1), 0.5)], 1, eye, NEAR, 0)
    if (i) seen.add(drawn(v, eye)[0])
  }
  expect(seen.size).toBe(1)
})

const level = makeLevel(),
  CALM = -1.2,
  inside = (x: number, z: number) => x > -7 && x < 13 && z > -5 && z < 5
/** The rooms of the test level in brick, with the sea round them, as World.ray promises it: the first thing met, water too. */
const ray = (sea: Hit['surface']) => (from: THREE.Vector3, dir: THREE.Vector3, max: number) => {
  let best: { distance: number; surface: string } | null = null
  for (const b of level.boxes) {
    if (b.kind === 'floor') continue
    const at = new THREE.Ray(from, dir)
      .intersectBox(
        new THREE.Box3(
          new THREE.Vector3(b.x0, b.kind === 'sill' || b.kind === 'wall' ? -4 : b.y0, b.z0),
          new THREE.Vector3(b.x1, b.y1, b.z1),
        ),
        new THREE.Vector3(),
      )
      ?.distanceTo(from)
    if (at !== undefined && at < (best?.distance ?? max))
      best = { distance: at, surface: b.kind === 'table' ? 'wood' : 'brick' }
  }
  const at = (CALM - from.y) / dir.y
  if (at > 0 && at < (best?.distance ?? max) && !inside(from.x + dir.x * at, from.z + dir.z * at))
    best = { distance: at, surface: sea }
  return best
}
const wait = (v: View, all: Shown[], eye: THREE.PerspectiveCamera, n = 20) => {
  for (let i = 0; i < n; i++) v.frame(all, 1, eye, NEAR, 0)
}

it('one behind a wall is left out of the picture and the mirror and keeps his shadow; a table hides nobody', () => {
  const v = ready(ray('water')),
    eye = eyeAt(0, 1.6, 3.5, 0),
    all = [one(0, 0, -2.5), one(-0.6, 0, -8.5)] // the second is outside, behind the wall between two windows
  v.frame(all, 1, eye, NEAR, 0)
  expect(drawn(v, eye).length).toBe(2) // nobody is hidden before all rays have been asked
  wait(v, all, eye)
  expect(drawn(v, eye)).toEqual(['0:0'])
  expect(drawn(v, below)).toEqual(['0:1'])
  expect(thrown(v, moon())).toEqual(['0:1', '1:1'])
})

it('one who comes out from behind a wall, or whom you walk round to, is there at once', () => {
  const v = ready(ray('water')),
    eye = eyeAt(0, 1.6, 3.5),
    hid = one(-0.6, 0, -8.5, 0.3)
  wait(v, [hid], eye)
  expect(drawn(v, eye)).toEqual([])
  v.frame([one(0.4, 0, -8.5, 0.3)], 1, eye, NEAR, 0)
  expect(drawn(v, eye).length).toBe(1)
  wait(v, [hid], eye)
  expect(drawn(v, eye)).toEqual([])
  const moved = eyeAt(0.6, 1.6, 3.5)
  v.frame([hid], 1, moved, NEAR, 0)
  expect(drawn(v, moved).length).toBe(1)
})

it('water hides nobody: one below the calm sea outside a window is still drawn', () => {
  // From the sill of the second window, down to one whose head is under the water.
  const eye = eyeAt(2, 1.9, -4.2, 0, -0.6),
    sunk = one(2, -3.4, -9),
    from = eye.position,
    to = new THREE.Vector3(2, -3.4 + 1.6, -9),
    l = from.distanceTo(to)
  expect(ray('water')(from, to.sub(from).normalize(), l)?.surface).toBe('water') // the first thing that the ray meets is the sea
  const v = ready(ray('water'))
  wait(v, [sunk], eye, 40)
  expect(drawn(v, eye).length).toBe(1)
  const w = ready(ray('brick'))
  wait(w, [sunk], eye, 40)
  expect(drawn(w, eye)).toEqual([]) // and only the kind of thing it is keeps him in the picture
})

it('asks no more than a few rays a picture', () => {
  let asked = 0
  const v = ready((...a) => {
      asked++
      return ray('water')(...a)
    }),
    eye = eyeAt(0, 1.6, 3.5),
    all = Array.from({ length: SLOTS }, (_, i) => one(-0.9 + i * 0.1, 0, -8 - i * 0.2, i / 10))
  for (let i = 0; i < 30; i++) {
    asked = 0
    v.frame(all, 1, eye, NEAR, 0)
    expect(asked).toBeLessThanOrEqual(6)
  }
  expect(asked).toBe(0) // all is known, and nobody has moved
})
