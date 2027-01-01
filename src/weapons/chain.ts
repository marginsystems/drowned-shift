// The chain of the saw: one tie and one tooth from the file, 120 times round the bar. When it runs, the eye sees no links any more but a grey band, so a
// band comes up with the speed and the links stay below it.
import * as THREE from 'three'
import { SAW } from './blades.ts'

const { x: BX, y: BY, from: SPROCKET, to: NOSE, ride: RIDE, links: LINKS } = SAW.chain
const FLAT = SPROCKET - NOSE,
  AROUND = Math.PI * RIDE
/** All the way round, and from one link to the next, in metres. */
export const LONG = 2 * FLAT + 2 * AROUND,
  PITCH = LONG / LINKS

/** The place on the round, s metres from above the wheel that drives it: z and y, and how far a link there has turned over. */
export function round(s: number, out: { z: number; y: number; turn: number }) {
  s = ((s % LONG) + LONG) % LONG
  if (s < FLAT) {
    out.z = SPROCKET - s
    out.y = BY + RIDE
    out.turn = 0
    return out
  }
  s -= FLAT
  if (s < AROUND) {
    const t = s / RIDE
    out.z = NOSE - RIDE * Math.sin(t)
    out.y = BY + RIDE * Math.cos(t)
    out.turn = t
    return out
  }
  s -= AROUND
  if (s < FLAT) {
    out.z = NOSE + s
    out.y = BY - RIDE
    out.turn = Math.PI
    return out
  }
  const t = (s - FLAT) / RIDE
  out.z = SPROCKET + RIDE * Math.sin(t)
  out.y = BY - RIDE * Math.cos(t)
  out.turn = Math.PI + t
  return out
}

/** A strip that lies over the teeth, open where the case hides it. */
function strip(): THREE.BufferGeometry {
  const at: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    p = { z: 0, y: 0, turn: 0 },
    STEPS = 96
  // Across: the left cheek of the chain, its top, and the right cheek.
  const cut: [x: number, h: number, nx: number, ny: number][] = [
    [-0.0036, -0.0024, -1, 0],
    [-0.0036, 0.0055, -1, 0],
    [-0.0032, 0.0074, 0, 1],
    [0.0032, 0.0074, 0, 1],
    [0.0036, 0.0055, 1, 0],
    [0.0036, -0.0024, 1, 0],
  ]
  for (let i = 0; i <= STEPS; i++) {
    round(-0.02 + ((2 * FLAT + AROUND + 0.04) * i) / STEPS, p)
    const s = Math.sin(p.turn),
      c = Math.cos(p.turn)
    for (const [x, h, nx, ny] of cut) {
      at.push(BX + x, p.y + h * c, p.z - h * s)
      nor.push(nx, ny * c, -ny * s)
      uv.push(i * 1.7, h * 60)
    }
    if (i < STEPS)
      for (let k = 0; k < cut.length - 1; k++) {
        const a = i * cut.length + k,
          b = a + cut.length
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

export interface Chain {
  /** Metres further along. fast: 0..1, how much of a band it is by now. */
  run(by: number, fast: number): void
}
/** Takes the still chain out of the model and puts one in that runs. Null for the stand-in, which has none. */
export function createChain(root: THREE.Object3D): Chain | null {
  const still = root.getObjectByName('chain'),
    tie = root.getObjectByName('tie') as THREE.Mesh | undefined,
    cut = root.getObjectByName('cut') as THREE.Mesh | undefined
  tie?.removeFromParent()
  cut?.removeFromParent()
  if (!still || !tie?.isMesh || !cut?.isMesh) return null
  const parent = still.parent!
  still.removeFromParent()
  // Every third one cuts, to one side and to the other by turns.
  const teeth = LINKS / 3,
    make = (from: THREE.Mesh, n: number, name: string) => {
      const m = new THREE.InstancedMesh(from.geometry, from.material, n)
      m.name = name
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.frustumCulled = false
      parent.add(m)
      return m
    }
  const plain = make(tie, LINKS - teeth, 'chain'),
    left = make(cut, teeth / 2, 'teeth'),
    other = cut.geometry.clone()
  // A mirror image: x the other way, and the triangles with it.
  for (const name of ['position', 'normal']) {
    const from = cut.geometry.getAttribute(name)
    if (!from) continue
    const a = new Float32Array(from.count * 3)
    for (let i = 0; i < from.count; i++) {
      a[i * 3] = -from.getX(i)
      a[i * 3 + 1] = from.getY(i)
      a[i * 3 + 2] = from.getZ(i)
    }
    other.setAttribute(name, new THREE.BufferAttribute(a, 3))
  }
  const turned = Array.from(cut.geometry.index!.array)
  for (let i = 0; i < turned.length; i += 3) {
    const k = turned[i + 1]!
    turned[i + 1] = turned[i + 2]!
    turned[i + 2] = k
  }
  other.setIndex(turned)
  const right = make(cut, teeth / 2, 'teeth 2')
  right.geometry = other
  const grey = new THREE.MeshStandardMaterial({
    color: 0x2b2a28,
    metalness: 0.7,
    roughness: 0.46,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  grey.name = 'running chain'
  const band = new THREE.Mesh(strip(), grey)
  band.name = 'band'
  band.frustumCulled = false
  band.visible = false
  parent.add(band)
  const p = { z: 0, y: 0, turn: 0 },
    base = plain.position.clone()
  base.copy(still.position)
  for (const m of [plain, left, right, band]) m.position.copy(base)
  let far = 0
  function put(m: THREE.InstancedMesh, n: number, s: number) {
    round(s, p)
    const e = m.instanceMatrix.array,
      o = n * 16,
      c = Math.cos(-p.turn),
      k = Math.sin(-p.turn)
    e[o] = 1
    e[o + 1] = e[o + 2] = e[o + 3] = e[o + 4] = 0
    e[o + 5] = c
    e[o + 6] = k
    e[o + 7] = e[o + 8] = 0
    e[o + 9] = -k
    e[o + 10] = c
    e[o + 11] = 0
    e[o + 12] = BX
    e[o + 13] = p.y
    e[o + 14] = p.z
    e[o + 15] = 1
  }
  const me: Chain = {
    run(by, fast) {
      far = (far + by) % LONG
      for (let i = 0, a = 0, b = 0, c = 0; i < LINKS; i++) {
        const s = i * PITCH + far
        if (i % 3) put(plain, a++, s)
        else if (i % 6) put(right, c++, s)
        else put(left, b++, s)
      }
      plain.instanceMatrix.needsUpdate = left.instanceMatrix.needsUpdate = right.instanceMatrix.needsUpdate = true
      band.visible = fast > 0.02
      const m = band.material as THREE.MeshStandardMaterial
      m.opacity = 0.78 * fast
    },
  }
  me.run(0, 0)
  return me
}
