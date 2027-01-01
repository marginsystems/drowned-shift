import type * as THREE from 'three'
import { Kit, mix, pipe, type Put, type V3 } from '../build.ts'
import { GATE } from '../machine.ts'
import type { Look } from '../materials.ts'
import { across, BOX, box, BRAKE, DARK, drive, LIMIT, rod, type Parts } from './parts.ts'

const { drum: DRUM, guide: GUIDE, chain: CHAIN } = GATE

const SIDE = 1.55

export function createFrame(look: Look, parts: Parts): THREE.Object3D {
  const frame = new Kit()
  for (const s of [-1, 1]) {
    const flip: Put = s < 0 ? { scale: [-1, 1, 1] } : {}
    parts.put(
      frame,
      'guide',
      [(s * GATE.opening.w) / 2, 0, 0],
      (k, at) => {
        const x = at[0] + s * GUIDE.deep,
          h = GUIDE.y
        k.box('steel', 0.006, h, GUIDE.gap + 0.012, { at: [x, h / 2, GUIDE.z] })
        for (const e of [-1, 1])
          k.box('steel', GUIDE.deep, h, 0.005, {
            at: [x - (s * GUIDE.deep) / 2, h / 2, GUIDE.z + e * (GUIDE.gap / 2 + 0.003)],
          })
        k.box('steel', 0.07, h, 0.006, { at: [x + s * 0.035, h / 2, 0.049] })
        for (let y = 0.2; y < h; y += 0.5) k.bolt(x + s * 0.045, y, 0.052)
      },
      flip,
    )
    parts.put(
      frame,
      'cheek',
      [s * SIDE, DRUM.y, DRUM.z],
      (k, at) => {
        k.box('steel', 0.01, 0.3, DRUM.z + 0.07, { at: [at[0], at[1], (DRUM.z + 0.07) / 2] })
        k.rod('paint', 0.05, 0.03, { at: [at[0] + s * 0.02, at[1], at[2]], rot: across, seg: 20, color: DARK })
      },
      flip,
    )
  }
  parts.put(frame, 'gearbox', drive(CHAIN.x), (k, at) => {
    rod('paint', 0.085, 0.15, [0.12, 0, 0], { color: DARK })(k, at)
    rod('bright', 0.014, 0.06)(k, at)
  })
  parts.put(frame, 'motor', drive(2), (k, at) => {
    rod('paint', 0.088, 0.3, [0.15, 0, 0], { color: DARK })(k, at)
    box('paint', 0.1, 0.06, 0.05, [0.13, 0.02, 0.1], { color: DARK })(k, at)
  })
  parts.put(frame, 'brake-coil', drive(BRAKE.x), box('paint', 0.05, 0.05, 0.07, [0, 0.16, 0], { color: DARK }))
  parts.put(frame, 'bracket', drive(BRAKE.x), (k, at) => {
    box('steel', 0.62, 0.012, 0.36, [0.02, -0.11, 0.18 - at[2]], { color: 0x8a4a34 })(k, at)
    for (const x of [-0.2, 0.24]) box('steel', 0.012, 0.2, 0.3, [x, -0.21, 0.15 - at[2]], { color: 0x8a4a34 })(k, at)
  })
  parts.put(
    frame,
    'limit-body',
    [LIMIT.x, LIMIT.y, LIMIT.z],
    box('paint', 0.045, 0.09, 0.035, [0.01, 0.02, -0.01], { color: 0x56605c }),
  )
  parts.put(
    frame,
    'box',
    [BOX.x, BOX.y, 0],
    box('paint', 0.26, 0.38, 0.13, [0, 0, 0.065], { color: 0x5c6a62, rust: 0.12 }),
  )
  parts.put(frame, 'contactor', parts.inBox('contactor', [0, 0, 0.01]), () => {})
  parts.put(
    frame,
    'hand-box',
    parts.at('hand-box', [-1.66, DRUM.y, DRUM.z]),
    box('paint', 0.06, 0.12, 0.1, [0, 0, 0], { color: DARK }),
  )

  const top = parts.inBox('box-cable-top', [-0.05, 0.19, 0.05]),
    ends: [V3, V3, number][] = [
      [parts.at('motor-cable', [2.13, 2.42, 0.375]), [0, -1, 0], 0.0075],
      [parts.at('coil-cable', [1.93, 2.62, 0.3]), [0, 0, 1], 0.005],
      [parts.at('limit-cable', [1.45, 2.5, 0.13]), [0, -1, 0], 0.005],
    ],
    up = 2.12
  frame.add(
    'steel',
    pipe([top, [top[0], top[1] + 0.1, top[2]], [top[0], top[1] + 0.22, 0.026], [top[0], up, 0.026]], 0.0125, 8, 16),
    { shade: 0.8 },
  )
  for (const y of [1.95, 2.08]) frame.box('steel', 0.05, 0.016, 0.03, { at: [top[0], y, 0.024] })
  for (const [i, [[x, y, z], [, dy, dz], r]] of ends.entries())
    frame.add(
      'rubber',
      pipe(
        [
          [top[0] + (i - 1) * 0.006, up - 0.01, 0.026],
          [top[0] + (i - 1) * 0.02, up + 0.08, 0.04],
          [mix(top[0], x, 0.55), mix(up + 0.08, y, 0.35) - 0.07, mix(0.05, z, 0.6)],
          [x, y + dy * 0.05, z + dz * 0.05],
          [x, y, z],
        ],
        r,
        7,
        26,
      ),
      { color: 0x141617, rough: 0.3 },
    )
  return frame.mesh(look, 'gate-frame')
}
