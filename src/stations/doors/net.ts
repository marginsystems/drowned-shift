import * as THREE from 'three'
import { jitter, Kit, lathe, noise } from '../build.ts'
import type { Look } from '../materials.ts'
import { HOLE, netting, TWINE } from '../twine.ts'
import { DOORS, type Leaf, type Size } from './travel.ts'

const NX = 18,
  NY = 16,
  FLOATS = 7,
  FOOT = 0.05

const headOf = (h: number): number => h + 0.24

function posts(look: Look, { w, h }: Size, zc: number): THREE.Object3D {
  const frame = new Kit()
  for (const s of [-1, 1]) {
    frame
      .box('steel', 0.1, h + 0.42, 0.1, { at: [s * (w / 2 + 0.07), h / 2 + 0.21, zc], color: 0xffffff, bevel: 0.008 })
      .box('steel', 0.2, 0.012, 0.2, { at: [s * (w / 2 + 0.07), 0.006, zc] })
    for (const x of [-0.07, 0.07]) frame.bolt(s * (w / 2 + 0.07) + x, 0.012, zc + 0.07, 0.012, { rot: [0, 0, 0] })
  }
  frame.rod('steel', 0.035, w + 0.3, { at: [0, h + 0.3, zc], rot: [0, 0, Math.PI / 2] })
  return frame.mesh(look, 'net-frame')
}

function winchDrum(w: number): Kit {
  const drum = new Kit()
  drum.rod('steel', 0.075, w * 0.5, { rot: [0, 0, Math.PI / 2] })
  for (const s of [-1, 1])
    drum.rod('steel', 0.13, 0.012, { at: [s * w * 0.25, 0, 0], rot: [0, 0, Math.PI / 2], seg: 20 })
  for (let i = 0; i < 9; i++)
    drum.add(
      'steel',
      lathe(
        [
          [0.078, -0.014],
          [0.094, 0],
          [0.078, 0.014],
        ],
        14,
      ),
      { at: [(i / 8 - 0.5) * w * 0.44, 0, 0], rot: [0, 0, Math.PI / 2], color: 0x8a7a55 },
    )
  return drum
}

const crank = (): Kit =>
  new Kit()
    .rod('steel', 0.16, 0.03, { rot: [0, 0, Math.PI / 2], seg: 24, shade: 0.8 })
    .box('steel', 0.016, 0.34, 0.035, { at: [0.03, 0.12, 0] })
    .rod('wood', 0.018, 0.13, { at: [0.1, 0.27, 0], rot: [0, 0, Math.PI / 2], seg: 8 })

interface Cloth {
  mesh: THREE.Mesh
  corner: Float32Array
  drape(t: number, high: number, sway: number): void
}

function createCloth(look: Look, { w, h }: Size): Cloth {
  const netted = new THREE.MeshStandardMaterial({
    ...netting(look.fine ? 512 : 256),
    alphaTest: HOLE,
    side: THREE.DoubleSide,
    roughness: 0.92,
  })
  netted.name = 'stations:net'
  const g = new THREE.PlaneGeometry(w, h + 0.1, NX, NY),
    uv = g.getAttribute('uv') as THREE.BufferAttribute,
    at = g.getAttribute('position') as THREE.BufferAttribute,
    a = at.array as Float32Array,
    top = headOf(h),
    full = top - FOOT
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / TWINE.piece, (uv.getY(i) * h) / TWINE.piece)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), h)
  const cloth = new THREE.Mesh(g, netted)
  cloth.castShadow = cloth.receiveShadow = true
  return {
    mesh: cloth,
    corner: a,
    drape(t, high, sway) {
      const slack = 1 - high / full
      for (let y = 0; y <= NY; y++)
        for (let x = 0; x <= NX; x++) {
          const i = (y * (NX + 1) + x) * 3,
            u = x / NX,
            down = y / NY,
            X = (u - 0.5) * w

          const fold =
            Math.sin(down * 34 + u * 3) * 0.13 * slack * Math.sin(down * Math.PI) +
            Math.sin(u * Math.PI) * Math.sin(down * Math.PI) * (0.05 + 0.1 * slack)
          a[i] = X * (1 - 0.03 * Math.sin(down * Math.PI))
          a[i + 1] = top - high * down - Math.sin(u * Math.PI * 3) * 0.012
          a[i + 2] = fold + Math.sin(t * 1.1 + u * 5 + down * 2) * 0.006 + sway * down
        }
      at.needsUpdate = true
    },
  }
}

function footRope(w: number): Kit {
  const bar = new Kit()
  bar.rod('steel', 0.03, w - 0.02, { rot: [0, 0, Math.PI / 2] })
  for (let i = 0; i < 6; i++)
    bar.add(
      'steel',
      lathe(
        [
          [0, -0.05],
          [0.05, -0.04],
          [0.055, 0.04],
          [0, 0.05],
        ],
        10,
      ),
      { at: [(i / 5 - 0.5) * (w - 0.3), 0, 0], rot: [0, 0, Math.PI / 2], color: 0x5d6468 },
    )
  return bar
}

interface Floats {
  mesh: THREE.InstancedMesh
  ride(corner: Float32Array, zc: number): void
}

function createFloats(look: Look): Floats {
  const cork = new Kit()
  cork.add(
    'wood',
    lathe(
      [
        [0, -0.055],
        [0.03, -0.045],
        [0.046, 0],
        [0.03, 0.045],
        [0, 0.055],
      ],
      10,
    ),
    { rot: [0, 0, 1.3] },
  )
  const corks = new THREE.InstancedMesh(cork.geometry(), look.own('corks'), FLOATS),
    m = new THREE.Matrix4()
  corks.castShadow = true
  corks.frustumCulled = false
  for (let i = 0; i < FLOATS; i++) corks.setColorAt(i, new THREE.Color([0xd2602a, 0xd8b04a, 0xb9b2a0][i % 3]))
  return {
    mesh: corks,
    ride(corner, zc) {
      for (let i = 0; i < FLOATS; i++) {
        const c =
          ((3 + Math.floor(noise(i * 3) * (NY - 4))) * (NX + 1) + 2 + Math.floor(((i + noise(i)) / 7) * (NX - 3))) * 3
        m.makeRotationZ(jitter(i))
        m.setPosition(corner[c], corner[c + 1], corner[c + 2] + zc + 0.02)
        corks.setMatrixAt(i, m)
      }
      corks.instanceMatrix.needsUpdate = true
    },
  }
}

function wires(look: Look, w: number): THREE.Object3D {
  const wire = new Kit()
  for (const s of [-1, 1]) wire.rod('steel', 0.006, 1, { at: [s * w * 0.3, -0.5, 0], seg: 5, shade: 0.6 })
  return wire.mesh(look, 'net-wire')
}

const swing = (k: number, t: number): number =>
  k > 0.9 && t > DOORS.net ? 0.07 * Math.sin((t - DOORS.net) * 6) * Math.exp((DOORS.net - t) * 1.2) : 0

export function createNet(look: Look, root: THREE.Group, size: Size, z: number): Leaf {
  const { w, h } = size,
    zc = z + 0.1
  root.add(posts(look, size, zc))
  const roll = winchDrum(w).mesh(look, 'net-drum'),
    wheel = crank().mesh(look, 'net-crank')
  roll.position.set(0, h + 0.3, zc)
  wheel.position.set(w / 2 + 0.2, h - 0.75 > 1.4 ? 1.35 : h * 0.55, zc)
  root.add(roll, wheel)
  const cloth = createCloth(look, size)
  cloth.mesh.position.z = zc
  root.add(cloth.mesh)
  const group = footRope(w).mesh(look, 'net-bar')
  group.position.z = zc
  root.add(group)
  const floats = createFloats(look)
  root.add(floats.mesh)
  const lines = wires(look, w)
  lines.position.set(0, headOf(h), zc + 0.03)
  root.add(lines)
  let shown = NaN
  return {
    kind: 'net',
    group,
    set(k, t) {
      const foot = FOOT + k * (h - 0.02),
        high = headOf(h) - foot,
        sway = swing(k, t)
      cloth.drape(t, high, sway)
      if ((k !== 0 && k !== 1) || k !== shown) cloth.mesh.geometry.computeVertexNormals()
      shown = k
      floats.ride(cloth.corner, zc)
      group.position.set(0, foot, zc + sway)
      lines.scale.y = Math.max(0.05, high)
      roll.rotation.x = wheel.rotation.x = k * 24
    },
  }
}
