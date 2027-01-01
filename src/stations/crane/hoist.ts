import type * as THREE from 'three'
import { box, Kit, lathe, pipe, plate, type V3 } from '../build.ts'
import type { Look } from '../materials.ts'
import { CRANE } from './way.ts'

export const JACK = { x: 0.4, long: 0.62, top: CRANE.cradle.y + CRANE.crate.h - 0.002, down: 0.3 }

export function hoist(look: Look): THREE.Object3D {
  const k = new Kit(),
    red = 0x9c3423

  for (const x of [-0.17, 0.17])
    for (const z of [-1, 1]) {
      k.add(
        'steel',
        lathe(
          [
            [0, -0.014],
            [0.05, -0.014],
            [0.05, -0.014],
            [0.042, 0.012],
            [0, 0.012],
          ],
          14,
        ),
        { at: [x, 0.058, z * 0.04], rot: [(z * Math.PI) / 2, 0, 0] },
      )
      k.box('steel', 0.03, 0.22, 0.012, { at: [x, -0.04, z * 0.075] })
    }
  for (const z of [-1, 1]) k.box('steel', 0.46, 0.09, 0.012, { at: [0, 0.03, z * 0.078], shade: 0.8 })
  k.box('steel', 0.46, 0.03, 0.17, { at: [0, -0.14, 0] })
  k.add(
    'paint',
    lathe(
      [
        [0, -0.2],
        [0.1, -0.2],
        [0.115, -0.18],
        [0.115, 0.14],
        [0.1, 0.17],
        [0, 0.17],
      ],
      24,
    ),
    { at: [-0.2, -0.29, 0], rot: [0, 0, Math.PI / 2], color: red, rust: 0.25 },
  )
  for (let i = 0; i < 9; i++)
    k.box('paint', 0.26, 0.012, 0.012, {
      at: [-0.2, -0.29 + Math.cos((i / 9) * 6.283) * 0.119, Math.sin((i / 9) * 6.283) * 0.119],
      rot: [(-i / 9) * 6.283, 0, 0],
      color: red,
      shade: 0.8,
    })
  k.box('paint', 0.22, 0.27, 0.24, { at: [0.1, -0.3, 0], color: red, bevel: 0.016, rust: 0.25 }).add(
    'steel',
    lathe(
      [
        [0, 0],
        [0.09, 0],
        [0.09, 0.04],
        [0.06, 0.06],
        [0, 0.06],
      ],
      18,
    ),
    { at: [0.21, -0.3, 0], rot: [0, 0, -Math.PI / 2] },
  )
  k.box('steel', 0.16, 0.2, 0.16, { at: [0.12, -0.51, 0.07], color: 0x3c3a35, bevel: 0.02 })
  for (const x of [-0.02, 0.2]) k.bolt(x, -0.2, 0.121).bolt(x, -0.4, 0.121)

  k.box('steel', 0.03, 0.14, 0.03, { at: [-0.44, -0.33, 0] })
    .box('steel', 0.1, 0.02, 0.03, { at: [-0.4, -0.27, 0] })
    .add(
      'steel',
      lathe(
        [
          [0.03, 0.03],
          [0.055, 0.02],
          [0.055, 0],
          [0.03, 0],
        ],
        16,
      ),
      { at: [-0.44, -0.41, 0] },
    )
  const cable: V3[] = [
    [0.02, -0.4, 0.12],
    [0.03, -0.7, 0.24],
    [0.05, -1.1, 0.27],
    [0.05, -1.42, 0.27],
  ]
  k.add('plain', pipe(cable, 0.007, 6), { color: 0x15150f, rough: 0.6 }).box('paint', 0.06, 0.19, 0.05, {
    at: [0.05, -1.5, 0.27],
    color: 0xc7982b,
    bevel: 0.01,
  })
  for (const [y, c] of [
    [0.04, 0x2c6b3a],
    [-0.03, 0x8f2f1f],
  ] as const)
    k.rod('paint', 0.014, 0.014, { at: [0.05, -1.5 + y, 0.3], rot: [Math.PI / 2, 0, 0], color: c })
  return k.mesh(look, 'hoist')
}

export function hook(look: Look): THREE.Object3D {
  const H = CRANE.hook
  return new Kit()
    .add(
      'steel',
      lathe(
        [
          [0, 0.02],
          [0.05, 0.02],
          [0.062, 0],
          [0.062, -0.07],
          [0.03, -0.1],
          [0, -0.1],
        ],
        16,
      ),
      { at: [0, H, 0], color: 0xc7982b },
    )
    .add(
      'steel',
      pipe(
        [
          [0, H - 0.09, 0],
          [0, H - 0.13, 0],
          [0.036, H - 0.17, 0],
          [0.03, H - 0.22, 0],
          [-0.012, H - 0.235, 0],
          [-0.042, H - 0.2, 0],
          [-0.04, H - 0.175, 0],
        ],
        0.012,
        8,
      ),
    )
    .mesh(look, 'hook')
}

export function spreader(look: Look): THREE.Object3D {
  const { w } = CRANE.crate,
    k = new Kit()
  k.box('steel', w + 0.1, 0.05, 0.05, { at: [0, 0, 0] }).add(
    'steel',
    pipe(
      [
        [0, 0, 0.034],
        [0, 0.034, 0],
        [0, 0, -0.034],
        [0, -0.034, 0],
      ],
      0.009,
      6,
      16,
      true,
    ),
    { at: [0, 0.04, 0], rot: [0, Math.PI / 2, 0] },
  )
  for (const s of [-1, 1])
    for (let i = 0; i < 17; i++)
      k.add('steel', box(i % 2 ? 0.008 : 0.024, 0.05, i % 2 ? 0.024 : 0.008, 0), {
        at: [s * (w / 2 + 0.03), -0.03 - i * 0.0455, 0],
      })
  return k.mesh(look, 'spreader')
}

export const flaps = (look: Look): THREE.Object3D[] =>
  [-1, 1].map(s => {
    const k = new Kit(),
      { hatch } = CRANE
    k.box('steel', hatch.w / 2 - 0.004, 0.012, hatch.d, { at: [(-s * hatch.w) / 4, 0, 0] }).box(
      'steel',
      0.03,
      0.03,
      hatch.d - 0.1,
      { at: [-s * (hatch.w / 2 - 0.1), -0.02, 0], shade: 0.6 },
    )
    for (const z of [-0.3, 0.3]) k.rod('steel', 0.014, 0.12, { at: [0, 0.004, z], rot: [Math.PI / 2, 0, 0] })
    const g = k.mesh(look, 'flap')
    g.position.set(hatch.x + (s * hatch.w) / 2, 0.03, 0)
    return g
  })

export function jacks(look: Look): THREE.Object3D {
  const k = new Kit(),
    z = CRANE.crate.d / 2 + 0.062
  for (const s of [-1, 1]) {
    const x = s * JACK.x
    k.box('steel', 0.03, JACK.long, 0.022, { at: [x, JACK.top - JACK.long / 2, z] }).box('paint', 0.062, 0.05, 0.034, {
      at: [x, JACK.top - 0.07, z],
      color: 0xc7982b,
    })

    for (let i = 0; i < 20; i++)
      k.box('steel', 0.024, 0.01, 0.008, { at: [x, JACK.top - 0.13 - i * 0.022, z + 0.014], shade: 0.8, bevel: 0.002 })
    k.add(
      'steel',
      plate(
        [
          [-0.012, -0.05],
          [0.012, -0.05],
          [0.012, -0.006],
          [-0.03, 0],
          [-0.034, -0.006],
          [-0.012, -0.018],
        ],
        0.05,
        0.001,
      ),
      { at: [x, JACK.top, z], rot: [0, -Math.PI / 2, 0] },
    )
  }
  return k.mesh(look, 'jacks')
}
