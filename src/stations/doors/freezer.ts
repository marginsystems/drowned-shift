import type * as THREE from 'three'
import { Kit, lathe, noise, picture, pipe, smooth, type Geo } from '../build.ts'
import type { Look } from '../materials.ts'
import { crust, hoar } from '../rime.ts'
import { LAP, PAST, travel, type Leaf, type Size } from './travel.ts'

interface Slab {
  W: number
  H: number
  run: number
  high: number
  side: number
}

const D = 0.13,
  WHITE = 0xc3dcf2,
  ICE = 0xd9ecf2

const slabOf = ({ w, h }: Size, side: number): Slab => ({
  W: w + LAP * 2,
  H: h + 0.12,
  run: w + LAP + PAST,
  high: h + 0.12 + 0.16,
  side,
})

function railAndSeal(look: Look, { w, h }: Size, { W, H, run, high: ry, side }: Slab, z: number): THREE.Object3D {
  const rail = new Kit()
  rail
    .box('steel', W + run + 0.1, 0.1, 0.02, { at: [(side * run) / 2, ry, z + 0.06] })
    .box('steel', W + run + 0.1, 0.016, 0.05, { at: [(side * run) / 2, ry + 0.05, z + 0.08] })
  for (let i = 0; i < 5; i++) {
    const x = (side * run) / 2 + (i / 4 - 0.5) * (W + run - 0.2)
    rail
      .box('steel', 0.07, 0.16, 0.05, { at: [x, ry, z + 0.025], shade: 0.7 })
      .bolt(x, ry + 0.045, z + 0.072)
      .bolt(x, ry - 0.045, z + 0.072)
  }
  for (const s of [-1, 1])
    rail.box('steel', 0.03, 0.14, 0.12, {
      at: [(side * run) / 2 + (s * (W + run + 0.08)) / 2, ry, z + 0.09],
      color: 0x9b7a2c,
    })
  rail.box('steel', 0.06, 0.09, 0.1, { at: [side * (W / 2 + 0.02), 0.045, z + 0.09], shade: 0.7 })

  for (const s of [-1, 1])
    rail.box('plain', 0.05, H, 0.045, { at: [s * (w / 2 + 0.045), H / 2, z + 0.022], color: 0x101213, rough: 0.7 })
  rail.box('plain', w + 0.14, 0.05, 0.045, { at: [0, h + 0.045, z + 0.022], color: 0x101213, rough: 0.7 })
  return rail.mesh(look, 'freezer-rail')
}

function front(leaf: Kit, { W, H, high: ry, side }: Slab): void {
  leaf.box('paint', W, H, D, { at: [0, H / 2 + 0.02, 0], color: WHITE, bevel: 0.028, rust: 0.025 })
  for (const s of [-1, 1])
    leaf.box('steel', 0.09, H - 0.02, 0.006, { at: [s * (W / 2 - 0.05), H / 2 + 0.02, D / 2 + 0.002] })
  for (const y of [0.07, H * 0.5, H - 0.03]) leaf.box('steel', W - 0.04, 0.09, 0.006, { at: [0, y, D / 2 + 0.004] })
  for (const s of [-1, 1]) for (let y = 0.12; y < H; y += 0.21) leaf.bolt(s * (W / 2 - 0.05), y, D / 2 + 0.006, 0.008)
  leaf.box('steel', W - 0.1, 0.42, 0.004, { at: [0, 0.33, D / 2 + 0.004], shade: 0.75 })
  for (const s of [-1, 1]) {
    leaf.box('steel', 0.08, 0.36, 0.012, { at: [s * W * 0.33, H + 0.06, D / 2 + 0.008] })
    leaf
      .add(
        'steel',
        lathe(
          [
            [0, -0.012],
            [0.055, -0.012],
            [0.055, -0.012],
            [0.047, 0],
            [0.055, 0.012],
            [0.055, 0.012],
            [0, 0.012],
          ],
          18,
        ),
        { at: [s * W * 0.33, ry + 0.112, 0.03], rot: [Math.PI / 2, 0, 0] },
      )
      .bolt(s * W * 0.33, ry + 0.112, D / 2 + 0.014, 0.018)
  }
  leaf.box('steel', 0.14, 0.2, 0.012, { at: [-side * (W / 2 - 0.2), 1.05, D / 2 + 0.008] })
}

function lever(): Kit {
  return new Kit()
    .rod('steel', 0.035, 0.05, { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.02] })
    .add(
      'steel',
      pipe(
        [
          [0, 0, 0.045],
          [0, 0.1, 0.06],
          [0, 0.3, 0.085],
          [0, 0.46, 0.085],
        ],
        0.014,
        8,
      ),
      {},
    )
    .add(
      'steel',
      lathe(
        [
          [0, 0],
          [0.02, 0.01],
          [0.024, 0.05],
          [0.02, 0.12],
          [0, 0.13],
        ],
        10,
      ),
      { at: [0, 0.42, 0.085], color: 0x7c2418 },
    )
}

function coldSide(leaf: Kit, { w, h }: Size, { W, H }: Slab, lead: 1 | -1, thin: Geo): void {
  const back = -D / 2 - 0.002,
    turned = [0, Math.PI, 0] as const,
    out = lead * (W / 2 - 0.34)
  for (const y of [0.32, H * 0.55, H - 0.42]) leaf.box('steel', W - 0.06, 0.08, 0.006, { at: [0, y, back - 0.002] })
  leaf.box('steel', 0.16, 0.22, 0.008, { at: [out, 1.05, back - 0.004] }).add(
    'steel',
    lathe(
      [
        [0.012, 0],
        [0.012, 0.03],
        [0.045, 0.034],
        [0.05, 0.04],
        [0.045, 0.048],
        [0, 0.052],
      ],
      18,
    ),
    { at: [out, 1.05, back - 0.004], rot: [-Math.PI / 2, 0, 0], color: 0x7c2418 },
  )
  leaf.add('decal', thin, { at: [0, H / 2 + 0.02, back - 0.007], rot: turned })
  for (const p of crust(
    w + 0.03,
    h + 0.02,
    lead > 0 ? -1 : 1,
    (x, y) => Math.abs(x + out) < 0.16 && Math.abs(y - 1.05) < 0.2,
  ))
    leaf.add('frost', p.geo, { at: [-p.at[0], p.at[1] + 0.02, back - 0.006], rot: turned })
}

function icicles({ W, H }: Slab): Kit {
  const ice = new Kit()
  for (let i = 0; i < 17; i++) {
    const l = 0.05 + noise(i * 11) * 0.17
    ice.add(
      'plain',
      lathe(
        [
          [0, -l],
          [0.012, 0],
          [0.004, 0.01],
        ],
        5,
      ),
      { at: [(noise(i * 2.3) - 0.5) * W, H + 0.02, D / 2 + 0.01], color: ICE, rough: 0.18 },
    )
  }
  for (let i = 0; i < 22; i++) {
    const r = 0.012 + noise(i * 7) * 0.022
    ice.add(
      'plain',
      lathe(
        [
          [r, 0],
          [r * 0.7, r * 0.38],
          [0, r * 0.55],
        ],
        7,
      ),
      {
        at: [(i % 2 ? 1 : -1) * (W / 2 - 0.01 - noise(i) * 0.05), noise(i * 3) * H, D / 2 + 0.004],
        rot: [Math.PI / 2, 0, i],
        scale: [1, 1, 1.7],
        color: ICE,
        rough: 0.18,
      },
    )
  }
  return ice
}

export function createFreezer(look: Look, root: THREE.Group, size: Size, z: number, side: number): Leaf {
  const slab = slabOf(size, side),
    { W, H, run } = slab
  root.add(railAndSeal(look, size, slab, z))
  const leaf = new Kit()
  front(leaf, slab)

  const lead = side > 0 ? -1 : 1,
    rime = look.sheet.picture(`rime:${lead}`, 300, 420, (g, a, b) => {
      if (lead > 0) {
        g.translate(a, 0)
        g.scale(-1, 1)
      }
      hoar(g, a, b, W, H)
    })

  const thin = {
    ...picture(W - 0.01, H - 0.01, rime),
    k: Array(4).fill((W - 0.01) / (rime.u1 - rime.u0) / 10) as number[],
  }
  leaf.add('decal', thin, { at: [0, H / 2 + 0.02, D / 2 + 0.0085] })
  const face = D / 2 + 0.009,
    plates = crust(W, H, lead, (x, y) => Math.abs(x - lead * (W / 2 - 0.2)) < 0.13 && y > 0.9 && y < 1.72)

  coldSide(leaf, size, slab, lead, thin)
  const group = leaf.mesh(look, 'freezer'),
    handle = lever().mesh(look, 'freezer-lever'),
    cold = icicles(slab).mesh(look, 'freezer-ice')
  handle.position.set(-side * (W / 2 - 0.2), 1.05, D / 2 + 0.012)
  const crusts = plates.map(p => {
    const o = new Kit().add('frost', p.geo).mesh(look, 'freezer-rime')
    group.add(o)
    return o
  })
  group.add(handle, cold)
  root.add(group)
  return {
    kind: 'freezer',
    group,
    side,
    lands: plates
      .filter(p => p.lands < Infinity)
      .map(p => ({
        t: p.lands,
        x: p.at[0] + side * travel.freezer(p.loose) * run,
        z: z + 0.08 + D / 2 + face + (p.lands - p.loose) * 0.5,
      })),
    set(k, t) {
      const pull = smooth(t, 0, 0.3),
        free = smooth(t, 0.3, 0.5)
      handle.rotation.z = side * pull * 1.15
      cold.visible = t < 0.42
      group.position.set(
        side * k * run,
        free * 0.014,
        z + 0.05 + D / 2 + free * 0.03 + (t > 0.3 && t < 0.55 ? Math.sin(t * 80) * 0.0015 : 0),
      )

      for (let i = 0; i < plates.length; i++) {
        const p = plates[i],
          o = crusts[i],
          f = Math.max(0, t - p.loose)
        o.visible = t < p.lands
        o.position.set(
          p.at[0] - (f ? side * (k - travel.freezer(p.loose)) * run : 0),
          p.at[1] + 0.02 - 4.9 * f * f,
          face + f * 0.5,
        )
        o.rotation.set(p.spin[0] * f, p.spin[1] * f, p.spin[2] * f)
      }
    },
  }
}
