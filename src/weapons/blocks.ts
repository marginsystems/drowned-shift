// Stand-ins made of simple solids. A modelled gun in public/weapons/ has the same named parts and takes the place of its stand-in.
// The gun looks along -z, y is up, the origin is where the web of the right hand meets the grip.
import * as THREE from 'three'
import { TWIN } from './gullscare.ts'
import type { WeaponId } from '../contract.ts'

const M = {
  steel: new THREE.MeshStandardMaterial({ color: 0x454b4e, metalness: 0.85, roughness: 0.42 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24282a, metalness: 0.7, roughness: 0.5 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x4a2c1b, metalness: 0, roughness: 0.55 }),
  brass: new THREE.MeshStandardMaterial({ color: 0x9a7434, metalness: 0.9, roughness: 0.35 }),
  red: new THREE.MeshStandardMaterial({ color: 0x7e1f18, metalness: 0.1, roughness: 0.5 }),
  green: new THREE.MeshStandardMaterial({ color: 0x39453a, metalness: 0.3, roughness: 0.6 }),
  glove: new THREE.MeshStandardMaterial({ color: 0x8a5a2c, metalness: 0, roughness: 0.5 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x3a4431, metalness: 0, roughness: 0.8 }),
}
type Paint = keyof typeof M
type Piece = THREE.Object3D

const box = (m: Paint, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Piece => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M[m])
  o.position.set(x, y, z)
  o.rotation.set(rx, ry, rz)
  return o
}
/** A tube along z from `back` to `front`. */
const tube = (m: Paint, r: number, back: number, front: number, y = 0, x = 0, sides = 16, r2 = r): Piece => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, Math.abs(back - front), sides), M[m])
  o.rotation.x = Math.PI / 2
  o.position.set(x, y, (back + front) / 2)
  return o
}
const part = (name: string, x: number, y: number, z: number, ...pieces: Piece[]) => {
  const g = new THREE.Group()
  g.name = name
  g.position.set(x, y, z)
  if (pieces.length) g.add(...pieces)
  return g
}
const grip = (m: Paint = 'wood') => box(m, 0.03, 0.1, 0.044, 0, -0.052, 0.014, 0.26)
const guard = () => [
  box('steel', 0.01, 0.004, 0.05, 0, -0.038, -0.045),
  box('steel', 0.01, 0.03, 0.004, 0, -0.024, -0.069),
  box('dark', 0.006, 0.022, 0.005, 0, -0.018, -0.04, -0.2),
]
/** The hand on the grip, with its sleeve. */
const right = () =>
  part(
    'right',
    0,
    0,
    0,
    box('glove', 0.046, 0.075, 0.05, 0.004, -0.052, 0.036, 0.26),
    box('glove', 0.052, 0.017, 0.062, 0, -0.03, -0.002, 0.12),
    box('glove', 0.052, 0.017, 0.058, 0, -0.05, 0.003, 0.12),
    box('glove', 0.05, 0.017, 0.052, 0, -0.069, 0.008, 0.12),
    box('glove', 0.018, 0.018, 0.05, -0.022, -0.008, 0.012, 0.1, -0.1),
    box('cloth', 0.078, 0.078, 0.24, 0.03, -0.12, 0.17, -0.42, 0.18),
  )
/** The hand under the barrel, palm up. Its place is the middle of the palm. */
const left = (x: number, y: number, z: number, wide = 0.05) =>
  part(
    'left',
    x,
    y,
    z,
    box('glove', wide, 0.022, 0.085, 0, -0.012, 0),
    box('glove', 0.018, 0.04, 0.08, wide / 2 + 0.004, 0.008, 0.002),
    box('glove', 0.02, 0.036, 0.03, -wide / 2 - 0.004, 0.008, 0.02),
    box('cloth', 0.08, 0.08, 0.26, -0.035, -0.07, 0.15, -0.42, -0.32),
  )
/** The left hand with a round between the fingers. Its place is the round's. */
const pinch = (x: number, y: number, z: number) =>
  part(
    'pinch',
    x,
    y,
    z,
    box('glove', 0.055, 0.018, 0.05, -0.02, -0.02, 0.012),
    box('glove', 0.05, 0.018, 0.02, -0.02, 0.018, 0.006),
    box('cloth', 0.08, 0.08, 0.26, -0.13, -0.12, 0.2, -0.42, -0.6),
  )
const mark = (name: string, x: number, y: number, z: number) => part(name, x, y, z)

const BUILD: Record<string, () => Piece[]> = {
  cleaver: () => [
    part(
      'body',
      0,
      0,
      0,
      box('wood', 0.026, 0.03, 0.105, 0, 0, 0.004),
      box('steel', 0.003, 0.102, 0.186, 0, -0.049, -0.141),
    ),
    mark('sight', 0, 0.03, 0),
    mark('muzzle', 0, -0.05, -0.234),
    mark('eject', 0, -0.1, -0.16),
  ],
  machete: () => [
    part(
      'body',
      0,
      0,
      0,
      box('wood', 0.022, 0.032, 0.15, 0, 0, 0.01),
      box('steel', 0.003, 0.05, 0.5, 0, -0.006, -0.32),
    ),
    mark('sight', 0, 0.03, 0),
    mark('muzzle', 0, 0, -0.57),
    mark('eject', 0, -0.03, -0.38),
  ],
  saw: () => [
    part(
      'body',
      0,
      0,
      0,
      box('dark', 0.026, 0.026, 0.12, 0, 0, -0.01),
      box('dark', 0.026, 0.07, 0.02, 0, -0.04, 0.05),
      box('red', 0.1, 0.12, 0.24, 0, -0.02, -0.2),
      box('steel', 0.004, 0.06, 0.44, 0.012, -0.018, -0.5),
      tube('dark', 0.01, -0.195, -0.215, 0.1),
    ),
    part('lever', 0, -0.012, -0.043, box('dark', 0.006, 0.018, 0.01)),
    mark('sight', 0, 0.12, -0.1),
    mark('muzzle', 0.012, -0.018, -0.726),
    mark('eject', -0.056, 0.035, -0.328),
  ],
  sidearm: () => [
    box('steel', 0.026, 0.024, 0.165, 0, 0.004, -0.055),
    grip(),
    ...guard(),
    part(
      'bolt',
      0,
      0.031,
      -0.055,
      box('steel', 0.026, 0.028, 0.185),
      tube('dark', 0.0065, -0.08, -0.108),
      box('brass', 0.004, 0.009, 0.007, 0, 0.018, -0.085),
      box('dark', 0.0055, 0.008, 0.007, -0.0065, 0.018, 0.085),
      box('dark', 0.0055, 0.008, 0.007, 0.0065, 0.018, 0.085),
    ),
    part(
      'mag',
      0,
      -0.055,
      0.014,
      box('dark', 0.019, 0.1, 0.032, 0, 0, 0, 0.26),
      box('brass', 0.026, 0.008, 0.046, 0, -0.052, 0.014, 0.26),
    ),
    right(),
    left(-0.018, -0.075, 0.012, 0.03),
    mark('sight', 0, 0.0525, 0.03),
    mark('muzzle', 0, 0.031, -0.168),
    mark('eject', 0.014, 0.04, -0.03),
  ],
  pump: () => {
    const { half, axis, breech, muzzleZ, hinge, lever } = TWIN
    const section = new THREE.Shape(),
      bore = new THREE.Path()
    section.absarc(0, 0, 0.01265, 0, 2 * Math.PI, false)
    bore.absarc(0, 0, 0.0103, 0, 2 * Math.PI, true)
    section.holes.push(bore)
    const steel = new THREE.ExtrudeGeometry(section, { depth: breech - muzzleZ, bevelEnabled: false })
    const barrel = (x: number) => {
      const m = new THREE.Mesh(steel, M.steel)
      m.position.set(x, axis, muzzleZ - hinge[2])
      return m
    }
    return [
      part(
        'body',
        0,
        0,
        0,
        box('steel', 0.051, 0.053, -breech, 0, 0.017, breech / 2),
        box('dark', 0.038, 0.018, 0.086, 0, -0.002, -0.17),
        box('wood', 0.034, 0.05, 0.1, 0, -0.012, 0.05, 0.35),
        box('wood', 0.034, 0.09, 0.2, 0, -0.045, 0.18, 0.12),
        ...guard(),
      ),
      part(
        'pump',
        ...hinge,
        barrel(-half),
        barrel(half),
        box('dark', 0.009, 0.01, 0.516, 0, 0.043, -0.184),
        box('wood', 0.042, 0.035, 0.18, 0, -0.002, -0.17),
        box('brass', 0.004, 0.006, 0.004, 0, 0.051, -0.436),
      ),
      part('lever', ...lever, box('dark', 0.014, 0.007, 0.053, 0, 0.003, 0.021)),
      pinch(-0.03, -0.12, -0.08),
      part('shell', -0.03, -0.12, -0.08, tube('red', 0.0095, 0.02, -0.035), tube('brass', 0.0102, 0.0367, 0.02)),
      right(),
      left(0, -0.022, -0.375),
      mark('sight', 0, 0.054, -0.16),
      mark('muzzle', 0, axis, muzzleZ),
      mark('eject', 0, axis, breech),
    ]
  },
  carbine: () => [
    box('steel', 0.032, 0.046, 0.21, 0, 0.018, -0.09),
    box('wood', 0.036, 0.036, 0.3, 0, -0.002, -0.3),
    box('wood', 0.034, 0.05, 0.1, 0, -0.012, 0.05, 0.35),
    box('wood', 0.034, 0.09, 0.2, 0, -0.04, 0.18, 0.1),
    ...guard(),
    tube('steel', 0.0085, -0.19, -0.6, 0.026),
    box('steel', 0.004, 0.022, 0.006, 0, 0.045, -0.585),
    box('dark', 0.022, 0.014, 0.008, 0, 0.0475, -0.02),
    box('dark', 0.004, 0.012, 0.008, -0.009, 0.059, -0.02),
    box('dark', 0.004, 0.012, 0.008, 0.009, 0.059, -0.02),
    part(
      'bolt',
      0.02,
      0.03,
      -0.07,
      tube('steel', 0.004, 0.004, -0.004, 0, 0.008),
      box('steel', 0.026, 0.008, 0.008, 0.01),
    ),
    part('mag', 0, -0.05, -0.115, box('dark', 0.024, 0.1, 0.044, 0, 0, 0, -0.1)),
    right(),
    left(0, -0.03, -0.33),
    mark('sight', 0, 0.057, -0.02),
    mark('muzzle', 0, 0.026, -0.62),
    mark('eject', 0.018, 0.034, -0.08),
  ],
  smg: () => [
    tube('steel', 0.021, 0.07, -0.2, 0.022),
    tube('dark', 0.017, -0.2, -0.36, 0.022, 0, 10),
    tube('steel', 0.0075, -0.36, -0.385, 0.022),
    box('dark', 0.026, 0.03, 0.12, 0, -0.008, -0.05),
    grip('dark'),
    ...guard(),
    tube('steel', 0.004, 0.07, 0.27, 0.03, -0.014),
    tube('steel', 0.004, 0.07, 0.27, 0.03, 0.014),
    box('steel', 0.036, 0.1, 0.006, 0, -0.012, 0.27),
    box('dark', 0.004, 0.02, 0.006, 0, 0.05, -0.345),
    box('dark', 0.022, 0.016, 0.007, 0, 0.049, 0.02),
    box('dark', 0.004, 0.008, 0.007, -0.009, 0.059, 0.02),
    box('dark', 0.004, 0.008, 0.007, 0.009, 0.059, 0.02),
    part('bolt', 0.02, 0.03, -0.08, box('steel', 0.022, 0.009, 0.012, 0.008)),
    box('steel', 0.03, 0.03, 0.046, 0, -0.012, -0.135),
    part('mag', 0, -0.1, -0.135, box('dark', 0.022, 0.15, 0.034, 0, 0, 0, 0.06)),
    right(),
    left(0, -0.004, -0.27),
    mark('sight', 0, 0.0595, 0.02),
    mark('muzzle', 0, 0.022, -0.395),
    mark('eject', 0.022, 0.034, -0.1),
  ],
  lever: () => [
    box('steel', 0.03, 0.064, 0.17, 0, 0.01, -0.08),
    box('wood', 0.032, 0.05, 0.12, 0, -0.014, 0.05, 0.38),
    box('wood', 0.032, 0.088, 0.2, 0, -0.05, 0.19, 0.14),
    box('wood', 0.036, 0.04, 0.24, 0, 0.004, -0.285),
    tube('steel', 0.0115, -0.16, -0.74, 0.03, 0, 8),
    tube('dark', 0.009, -0.16, -0.68, 0.006),
    box('brass', 0.034, 0.046, 0.012, 0, 0.018, -0.41),
    box('brass', 0.004, 0.022, 0.006, 0, 0.0525, -0.72),
    box('dark', 0.018, 0.018, 0.006, 0, 0.049, -0.17),
    box('dark', 0.006, 0.008, 0.006, -0.006, 0.0615, -0.17),
    box('dark', 0.006, 0.008, 0.006, 0.006, 0.0615, -0.17),
    part('hammer', 0, 0.026, 0.004, box('steel', 0.008, 0.02, 0.009, 0, 0.007, 0.004, 0.5)),
    part('bolt', 0, 0.0365, -0.09, tube('steel', 0.0084, 0.057, -0.058)),
    part(
      'lever',
      0,
      -0.022,
      -0.075,
      box('steel', 0.009, 0.005, 0.15, 0, -0.03, 0.09, 0.22),
      box('steel', 0.009, 0.03, 0.005, 0, -0.012, 0.012),
      box('steel', 0.009, 0.04, 0.005, 0, -0.032, 0.165, -0.2),
    ),
    pinch(-0.03, -0.12, -0.06),
    part('shell', -0.03, -0.12, -0.06, tube('brass', 0.006, 0.02, -0.03), tube('dark', 0.0055, -0.03, -0.044)),
    right(),
    left(0, -0.02, -0.3),
    mark('sight', 0, 0.0635, -0.17),
    mark('muzzle', 0, 0.03, -0.755),
    mark('eject', 0.005, 0.05, -0.07),
  ],
  lmg: () => [
    box('green', 0.05, 0.075, 0.27, 0, 0.012, -0.1),
    grip('wood'),
    ...guard(),
    box('wood', 0.04, 0.1, 0.17, 0, -0.022, 0.13),
    tube('dark', 0.024, -0.235, -0.52, 0.02, 0, 12),
    tube('steel', 0.011, -0.52, -0.66, 0.02),
    tube('dark', 0.018, -0.66, -0.71, 0.02, 0, 12, 0.014),
    tube('dark', 0.006, -0.3, -0.6, -0.02, 0.018),
    tube('dark', 0.006, -0.3, -0.6, -0.02, -0.018),
    box('steel', 0.004, 0.034, 0.007, 0, 0.06, -0.5),
    box('dark', 0.03, 0.01, 0.01, 0, 0.0585, 0.02),
    box('dark', 0.004, 0.016, 0.01, -0.012, 0.071, 0.02),
    box('dark', 0.004, 0.016, 0.01, 0.012, 0.071, 0.02),
    part('cover', 0, 0.05, -0.02, box('green', 0.052, 0.012, 0.18, 0, 0.003, -0.09)),
    part('bolt', 0.03, 0.03, -0.08, box('steel', 0.03, 0.01, 0.014, 0.01)),
    part(
      'mag',
      -0.05,
      -0.045,
      -0.12,
      box('green', 0.08, 0.095, 0.13),
      ...[0, 1, 2, 3, 4].map(i => tube('brass', 0.0055, 0.03, -0.028, 0.056 + i * 0.008, 0.002 + i * 0.012, 8)),
    ),
    right(),
    left(0, -0.035, -0.335, 0.06),
    mark('sight', 0, 0.0765, 0.02),
    mark('muzzle', 0, 0.02, -0.72),
    mark('eject', 0.028, 0.02, -0.1),
  ],
  harpoon: () => [
    tube('green', 0.022, 0.05, -0.36, 0.028),
    tube('brass', 0.025, -0.34, -0.365, 0.028),
    tube('red', 0.026, 0.06, -0.14, -0.03, 0.0, 16),
    box('steel', 0.02, 0.05, 0.03, 0, 0, -0.1),
    grip(),
    ...guard(),
    box('wood', 0.034, 0.08, 0.17, 0, -0.02, 0.14),
    box('dark', 0.004, 0.028, 0.006, 0, 0.062, -0.34),
    box('dark', 0.02, 0.012, 0.007, 0, 0.056, 0),
    box('dark', 0.004, 0.01, 0.007, -0.008, 0.066, 0),
    box('dark', 0.004, 0.01, 0.007, 0.008, 0.066, 0),
    box('wood', 0.044, 0.03, 0.12, 0, -0.008, -0.24),
    part(
      'round',
      0,
      0.028,
      -0.36,
      tube('steel', 0.006, 0.1, -0.3),
      tube('steel', 0.013, -0.3, -0.36, 0, 0, 4, 0.0015),
      box('steel', 0.05, 0.004, 0.02, 0, 0, -0.26),
    ),
    part('bolt', 0.028, 0.03, -0.02, box('steel', 0.026, 0.012, 0.012, 0.008)),
    right(),
    left(0, -0.03, -0.245),
    mark('sight', 0, 0.0695, 0),
    mark('muzzle', 0, 0.028, -0.38),
  ],
  flare: () => [
    box('red', 0.03, 0.045, 0.09, 0, 0.012, -0.02),
    grip(),
    ...guard(),
    part('hammer', 0, 0.036, 0.026, box('steel', 0.008, 0.022, 0.01, 0, 0.006, 0.002, 0.5)),
    part(
      'barrel',
      0,
      -0.002,
      -0.066,
      tube('red', 0.0215, 0.002, -0.15, 0.03),
      tube('dark', 0.0235, -0.13, -0.152, 0.03),
      box('dark', 0.004, 0.008, 0.006, 0, 0.056, -0.14),
      box('dark', 0.012, 0.006, 0.01, 0, 0.0545, -0.008),
      part('shell', 0, 0.03, 0.002, tube('brass', 0.0175, 0.004, -0.05), tube('red', 0.0168, -0.05, -0.07)),
    ),
    right(),
    left(-0.018, -0.075, 0.012, 0.03),
    mark('sight', 0, 0.0595, -0.07),
    mark('muzzle', 0, 0.028, -0.225),
  ],
}

export function blocks(id: WeaponId): THREE.Group {
  const g = new THREE.Group()
  g.name = id
  g.add(...(BUILD[id] ?? BUILD.sidearm)())
  return g
}
export const knife = (bare = false) => {
  const g = new THREE.Group(),
    body = new THREE.Group()
  g.name = 'knife'
  body.name = 'body'
  g.add(body)
  body.add(box('steel', 0.0022, 0.022, 0.13, 0, 0, -0.1), box('wood', 0.018, 0.026, 0.1, 0, -0.002, 0.015))
  if (!bare)
    g.add(box('glove', 0.045, 0.05, 0.075, 0, -0.004, 0.02), box('cloth', 0.078, 0.078, 0.28, 0.01, -0.02, 0.2))
  return g
}
export const bolt = () => {
  const g = new THREE.Group(),
    turned = new THREE.Group()
  turned.rotation.y = Math.PI
  turned.add(
    tube('steel', 0.007, 0.38, -0.02),
    tube('steel', 0.013, -0.02, -0.07, 0, 0, 4, 0.0015),
    box('steel', 0.05, 0.004, 0.02, 0, 0, 0.03),
  )
  g.add(turned)
  return g
}
export const star = () => {
  const g = new THREE.Group()
  g.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.1, 0.7) }),
    ),
  )
  return g
}
