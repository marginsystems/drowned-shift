import type * as THREE from 'three'
import { Kit, lathe, pipe, type Put, type V3 } from '../build.ts'
import { LINK, link } from '../doors/link.ts'
import { DRIVE, GATE } from '../machine.ts'
import type { Look } from '../materials.ts'
import type { SolidName } from '../solids.ts'
import { across, box, BRAKE, drive, LIMIT, rod, type Instead, type Parts } from './parts.ts'
import { hangSlats } from './slat.ts'
import { cog, HUB, piece } from './wheels.ts'

const { bar: BAR, drum: DRUM, guide: GUIDE, chain: CHAIN, teeth: TEETH } = GATE

const DOOR = (105 / 180) * Math.PI

export const RINGS = { many: 8, step: LINK.step }

export interface Works {
  drum: THREE.Object3D
  big: THREE.Object3D
  small: THREE.Object3D
  brakeDrum: THREE.Object3D
  fan: THREE.Object3D
  arms: THREE.Object3D[]
  core: V3
  armature: THREE.Object3D
  lever: THREE.Object3D
  pulls: V3
  bridge: THREE.Object3D
  bar: THREE.Object3D
  slats: THREE.Object3D[]
  links: THREE.Object3D[][]
  handAt: V3
  hand: THREE.Object3D[]
  lit: ((c: THREE.Color) => void)[]
}

function barrel(look: Look, parts: Parts): Kit {
  const kit = parts.put(new Kit(), 'drum', [0, 0, 0], (k, at) => {
    rod('steel', DRUM.r, DRUM.half * 2)(k, at)
    rod('bright', 0.02, CHAIN.x * 2 + 0.05)(k, at)
  })

  for (const s of [-1, 1])
    for (let i = 0; i < HUB.parts; i++) {
      const a = (i / HUB.parts) * 2 * Math.PI,
        at: V3 = [s * HUB.x, 0, 0]
      kit.add('paint', piece(HUB.rim, HUB.r, HUB.thick, a, a + (2 * Math.PI) / HUB.parts, look.fine ? 4 : 2), {
        at,
        color: i % 2 ? 0x23211c : 0xc98a12,
        rust: 0.12,
      })
      if (i % 2)
        kit.box('steel', 0.006, HUB.rim - DRUM.r + 0.004, 0.022, {
          at: [at[0], ((HUB.rim + DRUM.r) / 2) * Math.cos(a), ((HUB.rim + DRUM.r) / 2) * Math.sin(a)],
          rot: [a, 0, 0],
          shade: 0.8,
        })
    }
  return kit
}

function bottomBar(k: Kit): void {
  k.box('steel', BAR.w, BAR.h - BAR.seal, 0.022, { at: [0, (BAR.h + BAR.seal) / 2, 0] }).box(
    'rubber',
    BAR.w - 0.08,
    BAR.seal,
    0.03,
    { at: [0, BAR.seal / 2, 0], color: 0x141617, rough: 0.6 },
  )
  for (const s of [-1, 1])
    k.add(
      'steel',
      pipe(
        [
          [s * 0.5 - 0.07, 0.06, 0.012],
          [s * 0.5 - 0.06, 0.065, 0.06],
          [s * 0.5 + 0.06, 0.065, 0.06],
          [s * 0.5 + 0.07, 0.06, 0.012],
        ],
        0.008,
        6,
      ),
      {},
    ).rod('steel', 0.006, 0.06, { at: [s * 1.395, 0.05, 0.03], rot: [Math.PI / 2, 0, 0] })
}

function chainLinks(look: Look, parts: Parts): THREE.Object3D[][] {
  const plates = (k: Kit, x: number, thick: number) => {
    for (const s of [-1, 1]) k.box('steel', thick, 0.0155, CHAIN.pitch + 0.013, { at: [s * x, 0, 0], bevel: 0.0015 })
  }
  const inner = parts.put(new Kit(), 'link-inner', [0, 0, 0], k => {
      plates(k, 0.0065, 0.0018)
      for (const s of [-1, 1])
        k.rod('bright', CHAIN.roller, 0.011, { at: [0, 0, (s * CHAIN.pitch) / 2], rot: across, seg: 8 })
    }),
    outer = parts.put(new Kit(), 'link-outer', [0, 0, 0], k => {
      plates(k, 0.009, 0.0018)
      for (const s of [-1, 1]) k.rod('steel', 0.0028, 0.022, { at: [0, 0, (s * CHAIN.pitch) / 2], rot: across, seg: 6 })
    })
  return [inner, outer].map(k => k.meshes(look, 'gate-link', CHAIN.links / 2))
}

function handChain(look: Look): THREE.Object3D[] {
  const ring = link(),
    bit = new Kit()
  for (let i = 0; i < RINGS.many; i++)
    bit.add('steel', ring, { at: [0, -(i + 0.5) * RINGS.step, 0], rot: [0, i % 2 ? Math.PI / 2 : 0, 0] })
  return bit.meshes(look, 'gate-hand-chain', 16)
}

function signals(look: Look, parts: Parts): THREE.Object3D[] {
  return (
    [
      [0xff2a14, 'left'],
      [0x35ff7a, 'right'],
    ] as const
  ).map(([color, side], i) => {
    const at = parts.inBox(`box-lamp-${side}`, [i * 0.05 - 0.06, 0.12, 0.137]),
      m = new Kit()
        .add(
          'glow',
          lathe(
            [
              [0.011, -0.002],
              [0.011, 0.004],
              [0.007, 0.009],
              [0, 0.011],
            ],
            10,
          ),
          { rot: [Math.PI / 2, 0, 0], color, shade: 0.8 },
        )
        .mesh(look, `gate-lamp-${side}`)
    m.position.set(at[0], at[1], at[2])
    if (parts.real) m.rotation.y = DOOR
    return m
  })
}

export function createWorks(look: Look, parts: Parts, group: THREE.Group): Works {
  const add = (o: THREE.Object3D, at: V3) => {
    o.position.set(...at)
    group.add(o)
    return o
  }
  const turning = (name: SolidName, at: V3, instead: Instead, o: Put = {}) =>
    add(parts.put(new Kit(), name, [0, 0, 0], instead, o).mesh(look, `gate-${name}`), at)
  const sprocket = (name: 'sprocket-big' | 'sprocket-small', teeth: number, at: V3) =>
    add(new Kit().add('steel', parts.one(name) ?? cog(teeth, 0.011)).mesh(look, `gate-${name}`), at)

  const drum = add(barrel(look, parts).mesh(look, 'gate-drum'), [0, DRUM.y, DRUM.z]),
    big = sprocket('sprocket-big', TEETH.big, [CHAIN.x, DRUM.y, DRUM.z]),
    small = sprocket('sprocket-small', TEETH.small, drive(CHAIN.x)),
    brakeDrum = turning('brake-drum', drive(BRAKE.x), (k, at) => {
      rod('bright', 0.06, 0.045)(k, at)
      rod('steel', 0.018, 0.13)(k, at)
    }),
    fan = turning('fan', parts.at('fan', drive(2.28)), rod('plain', 0.07, 0.01, [0, 0, 0], { color: 0x202524 })),
    arms = [1, -1].map(s =>
      turning(
        'brake-arm',
        [BRAKE.x, DRIVE.y - BRAKE.down, DRIVE.z + s * BRAKE.wide],
        box('paint', 0.03, 0.2, 0.014, [0, 0.1, s * 0.02], { color: 0x7d2b1c }),
        s < 0 ? { scale: [1, 1, -1] } : {},
      ),
    ),
    core = parts.at('brake-core', [BRAKE.x, DRIVE.y + 0.13, DRIVE.z]),
    armature = turning('brake-core', core, box('steel', 0.03, 0.03, 0.03)),
    lever = turning(
      'limit-lever',
      [LIMIT.x, LIMIT.y, LIMIT.z],
      box('bright', LIMIT.arm, 0.01, 0.005, [-LIMIT.arm / 2, 0, 0]),
    ),
    pulls = parts.inBox('contactor', [0, 0, 0.01]),
    bridge = turning('contactor-bridge', pulls, () => {}),
    handAt = parts.at('hand-wheel', [-1.72, DRUM.y, DRUM.z])
  turning('hand-wheel', handAt, rod('steel', 0.075, 0.02))
  const bar = turning('bar', [0, 0, GUIDE.z], bottomBar)
  bar.name = 'shutter-bar'
  const slats = hangSlats(look, group),
    links = chainLinks(look, parts)
  for (const m of links.flat()) add(m, [CHAIN.x, 0, 0])
  const hand = handChain(look)
  for (const m of hand) group.add(m)
  const lamps = signals(look, parts)
  for (const m of lamps) group.add(m)
  return {
    drum,
    big,
    small,
    brakeDrum,
    fan,
    arms,
    core,
    armature,
    lever,
    pulls,
    bridge,
    bar,
    slats,
    links,
    handAt,
    hand,
    lit: lamps.map(m => look.dimmer(m)),
  }
}
