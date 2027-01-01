import type * as THREE from 'three'
import { jitter, Kit, noise, picture, pipe, ribbon, type V3 } from '../build.ts'
import { letters } from '../letters.ts'
import type { Look } from '../materials.ts'
import { FULL } from '../salvage.ts'
import { CRANE } from './way.ts'

export function crateBody(look: Look): THREE.Object3D {
  const { w, h, d } = CRANE.crate,
    k = new Kit(),
    t = 0.022,
    tone = 0xb9b3a0
  for (let i = 0; i < 4; i++) {
    const y = ((i + 0.5) * h) / 4
    for (const s of [-1, 1]) {
      k.box('wet', w, h / 4 - 0.006, t, {
        at: [0, y, s * (d / 2 - t / 2)],
        plank: i * 2 + s,
        color: tone,
        shade: 0.8 + noise(i + s) * 0.3,
      })
      k.box('wet', t, h / 4 - 0.006, d - t * 2, {
        at: [s * (w / 2 - t / 2), y, 0],
        plank: i + 4,
        color: tone,
        shade: 0.75 + noise(i * s) * 0.3,
      })
    }
    k.box('wet', w - t * 2, t, d / 4 - 0.004, {
      at: [0, t / 2 + 0.02, ((i - 1.5) * d) / 4],
      plank: i + 2,
      color: tone,
      shade: 0.35,
    })
  }
  for (const s of [-1, 1])
    for (const z of [-1, 1]) {
      k.box('wet', 0.09, h, 0.02, {
        at: [s * (w / 2 - 0.05), h / 2, z * (d / 2 + 0.01)],
        plank: 5,
        color: tone,
        shade: 0.9,
      })
      for (const y of [0.05, h / 2, h - 0.05])
        k.bolt(s * (w / 2 - 0.05), y, z * (d / 2 + 0.02), 0.007, { rot: [(z * Math.PI) / 2, 0, 0] })
    }

  for (const s of [-1, 1]) {
    k.box('steel', 0.005, h * 0.8, 0.06, { at: [s * (w / 2 + 0.003), h * 0.55, 0] }).add(
      'steel',
      pipe(
        [
          [0, 0.03, 0],
          [0, 0, 0.03],
          [0, -0.03, 0],
          [0, 0, -0.03],
        ],
        0.006,
        6,
        14,
        true,
      ),
      { at: [s * (w / 2 + 0.03), h - 0.07, 0] },
    )
  }
  k.box('plain', w - t * 2, 0.012, d - t * 2, {
    at: [0, h * FULL - 0.007, 0],
    color: 0x04090a,
    rough: 0.05,
    bevel: 0.001,
  })
  const mark = look.sheet.picture('crate', 512, 160, (g, W, H) => {
    g.strokeStyle = '#241d16'
    letters(g, 'Drowned Shift', W / 2, 78, { size: 50, weight: 0.17, align: 'center', cap: 'butt', fit: W - 30 })
    letters(g, '1961 · lost at sea', W / 2, 132, { size: 29, weight: 0.15, align: 'center', cap: 'butt' })
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 240; i++) {
      g.globalAlpha = noise(i) * 0.8
      g.fillRect(noise(i * 2) * W, noise(i * 3) * H, 3 + noise(i * 5) * 22, 1 + noise(i * 7) * 2)
    }
  })
  k.add('decal', picture(0.74, 0.23, mark), { at: [0, h / 2, d / 2 + 0.002] })

  for (let i = 0; i < 14; i++) {
    const side = i % 3,
      x = side === 2 ? w / 2 + 0.004 : jitter(i * 3.3) * w * 0.45,
      l = 0.16 + noise(i * 5) * 0.36,
      front = side === 1 ? -1 : 1,
      pts: V3[] = []
    for (let j = 0; j < 6; j++) {
      const u = j / 5,
        y = h + 0.004 - u * l
      pts.push(
        side === 2
          ? [x + 0.012, y, jitter(i) * 0.2 + Math.sin(u * 4 + i) * 0.03]
          : [x + Math.sin(u * 4 + i) * 0.035, y, front * (d / 2 + 0.024)],
      )
    }
    k.add('plain', ribbon(pts, 0.024 + noise(i * 9) * 0.022, side === 2 ? [1, 0, 0] : [0, 0, front]), {
      color: [0x24301a, 0x3a3a18, 0x31280f][i % 3],
      rough: 0.2,
    })
  }
  return k.mesh(look, 'crate')
}

export function crateLid(look: Look): THREE.Object3D {
  const { w, d } = CRANE.crate,
    k = new Kit(),
    tone = 0xb9b3a0
  for (let i = 0; i < 4; i++)
    k.box('wet', w + 0.02, 0.022, i === 3 ? d / 4 + 0.056 : d / 4 - 0.004, {
      at: [0, 0.011, ((i + 0.5) * d) / 4 + (i === 3 ? 0.03 : 0)],
      plank: i * 2 + 1,
      color: tone,
      shade: 0.85 + noise(i) * 0.25,
    })
  for (const s of [-1, 1])
    k.box('wet', 0.08, 0.02, d - 0.02, { at: [s * (w / 2 - 0.12), 0.032, d / 2], plank: 6, color: tone })
  return k.mesh(look, 'crate-lid')
}
