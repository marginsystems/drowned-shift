// Pictures of every station in the real map: the whole game, its own light and its own rules. Uses the dev server.
//   node tools/stations/real.ts <folder> [name…]
// QUALITY=low for the other quality, high is what it takes else. Left to itself the game takes low where there is no graphics card. SCRIP=100 or SCRIP=9000 for what the player has: the lamps go by it. LEAVES=off leaves out the doors that the map draws, so that only those of stations are seen. PAGES=1 when the machine is busy: three are open at once else.
// BUILT=dist takes the pictures from the game that `npm run build` has put there instead. SIZE=768x480 for a small window, UI=on for the picture with what the interface draws over it.
import { mkdirSync } from 'node:fs'
import type { Vector3 } from 'three'
import { createServer, preview, type ViteDevServer } from 'vite'
import type {
  Ctx,
  DoorId,
  Events,
  Gait,
  PerkId,
  PickupId,
  Rules,
  Spot,
  WeaponId,
  WindowId,
  WindowSpot,
  Zombies,
} from '../../src/contract.ts'
import type { CoreInput } from '../../src/core/input.ts'
import type { AllStations } from '../../src/stations/index.ts'
import { launch, watch } from '../browser.ts'

/** The game as these pictures use it: what rules only shows to others is changed here. */
type Inside = Ctx & {
  input: CoreInput
  stations: AllStations
  rules: Rules & { boards: Map<WindowId, number>; openDoors: Set<DoorId>; perks: Set<PerkId> }
}
/** What can be done before a picture, see `const s` below. */
interface Stage {
  scrip(n: number): void
  spot(id: string): Spot | undefined
  price(p: PerkId, n: number): void
  run(seconds: number): void
  boards(id: WindowId, n: number): void
  tear(id: WindowId): void
  open(id: DoorId): void
  crate(stage: Events['crate']['stage'], o: { weapon?: WeaponId | undefined; seconds?: number; at?: Vector3 }): void
  paid(cost: number): void
  refuse(t: number): void
  nail(id: WindowId, to: number): void
  half(id: string): void
  buy(id: PerkId): void
  sign(id: WeaponId, far?: boolean): void
  perk(id: PerkId): void
  pull(id: WindowId, seconds: number, gait?: Gait): void
  gone(id: WindowId): void
  drop(n: number, pickup: PickupId, x: number, z?: number, seconds?: number): void
  take(n: number, pickup: PickupId): void
}
/** It runs in the page, so it goes there as text. code() is for one with a number or a name in it. */
type Act = string | ((s: Stage) => void)
interface Shot {
  id: string
  cam: readonly number[]
  act: Act
}
declare const window: Window & typeof globalThis & { __spawn?: Zombies['spawn'] }
const code = (body: string): Act => `s => { ${body} }`

const [folder = 'shots/real', ...only] = process.argv.slice(2)
mkdirSync(folder, { recursive: true })
// Where the eye stands: the thing it looks at, metres in front of it, metres to its side, height of the eye, height it looks at.
// Then what happens before the picture: s has run(seconds) and what rules would do, see `const s` below. The ids are those of src/world/layout.ts.
const shots: Record<string, Shot> = {}
const spots = {
  'window-packing-2': 'window',
  'window-cold-1': 'window',
  'window-boiler-1': 'window',
  'freezer-door': 'door',
  'dock-shutter': 'door',
  'boiler-shutter': 'door',
  'net-gate': 'door',
  'wall-lever': 'wall',
  'wall-pump': 'wall',
  'wall-smg': 'wall',
  'wall-carbine': 'wall',
  'wall-lmg': 'wall',
  'tin-secondwind': 'tin',
  'tin-quickhands': 'tin',
  'tin-ironbelly': 'tin',
  'tin-sealegs': 'tin',
  'crane-dock': 'crane',
  'crane-cold': 'crane',
  'crane-boiler': 'crane',
}
const cams: Record<string, number[]> = {
  window: [2.6, 0.9, 1.6, 1.55],
  door: [3.4, 1.2, 1.6, 1.4],
  wall: [1.7, 0.4, 1.6, 1.5],
  tin: [2, 0.6, 1.6, 1.05],
  crane: [4.2, 1.4, 1.65, 1.5],
}
for (const [id, kind] of Object.entries(spots)) shots[id] = { id, cam: cams[kind], act: () => {} }
// A pipe stands on the usual side.
shots['boiler-shutter'].cam = [3.2, -0.8, 1.6, 1.4]
const more = (name: string, id: string, cam: readonly number[], act: Act) => {
  shots[name] = { id, cam, act }
}
more('window-half', 'window-packing-2', [2.2, 0.7, 1.6, 1.5], s => {
  s.boards('window-packing-2', 3)
  s.run(2)
})
more('window-tear', 'window-packing-2', [2.2, 0.7, 1.6, 1.5], s => {
  s.tear('window-packing-2')
  s.run(0.35)
})
// A real one comes out of the sea and pulls: at the first plank, while it goes, and through the gap that is left.
for (const [i, t] of [0.6, 1.2, 1.8].entries())
  more(`window-pull-${i + 1}`, 'window-packing-2', [2.6, -0.5, 1.6, 1.7], code(`s.pull('window-packing-2', ${t})`))
for (const [i, t] of [0.06, 0.2, 0.7].entries())
  more(
    `window-break-${i + 1}`,
    'window-packing-2',
    [2.6, -0.5, 1.6, 1.7],
    code(`s.pull('window-packing-2', 0.5); s.gone('window-packing-2'); s.run(${t})`),
  )
for (const n of [4, 3, 2, 1])
  more(
    `window-gap-${n}`,
    'window-packing-2',
    [2.4, -0.5, 1.6, 1.7],
    code(`s.boards('window-packing-2', ${n}); s.pull('window-packing-2', 1.2)`),
  )
// Whose hands hold it: one that stands, one that crawls, and what is left of either after the last plank.
for (const gait of ['walk', 'crawl']) {
  for (const n of [6, 4, 3, 1])
    more(
      `hold-${gait}-${n}`,
      'window-packing-2',
      [1.7, -0.45, 1.6, 1.5],
      code(`s.boards('window-packing-2', ${n}); s.pull('window-packing-2', 1.2, '${gait}')`),
    )
  for (const [i, t] of [0.05, 0.12, 0.3].entries())
    more(
      `hold-${gait}-gone-${i + 1}`,
      'window-packing-2',
      [1.7, -0.45, 1.6, 1.4],
      code(
        `s.boards('window-packing-2', 1); s.pull('window-packing-2', 0.5, '${gait}'); s.gone('window-packing-2'); s.run(${t})`,
      ),
    )
}
// A lamp comes on the moment one can pay, and goes down when one cannot any more.
for (const [n, from, to] of [
  ['on', 0, 9000],
  ['off', 9000, 0],
])
  for (const t of [0.1, 0.25, 0.5])
    more(
      `lamp-${n}-${t}`,
      'wall-lever',
      [1.3, 0.3, 1.6, 1.75],
      code(`s.scrip(${from}); s.run(1.5); s.scrip(${to}); s.run(${t})`),
    )
// What one sees out of the corner of the eye: a full window, half a one and one that is about to fall, along the wall from both sides.
for (const [n, k] of [
  ['full', 6],
  ['half', 3],
  ['falling', 2],
  ['last', 1],
])
  for (const [way, side] of [
    ['a', 3.4],
    ['b', -3.4],
  ] as const)
    more(
      `window-along-${n}-${way}`,
      'window-packing-2',
      [0.75, side, 1.6, 1.5],
      code(`s.boards('window-packing-2', ${k}); s.run(7)`),
    )
for (const [id, cam] of [
  ['dock-shutter', [2.1, 0.3, 1.65, 1]],
  ['freezer-door', [1.9, 0.2, 1.65, 1.1]],
  ['net-gate', [2, 0.3, 1.65, 1]],
  ['wall-lever', [1.25, 0.1, 1.65, 1.35]],
  ['tin-sealegs', [1.2, 0.1, 1.65, 1.35]],
  ['crane-dock', [2.3, 0.4, 1.65, 1.6]],
] as const) {
  // How it is at rest, for comparison, and then so many seconds after the key.
  more(`refused-${id}-rest`, id, cam, s => {
    s.scrip(0)
    s.run(1.5)
  })
  for (const t of [0.05, 0.25, 0.4]) more(`refused-${id}-${t}`, id, cam, code(`s.refuse(${t})`))
}
more('freezer-moving', 'freezer-door', [4.2, 1.2, 1.6, 1.3], s => {
  s.open('freezer-door')
  s.run(1.1)
})
more('freezer-open', 'freezer-door', [4.2, 1.2, 1.6, 1.3], s => {
  s.open('freezer-door')
  s.run(4)
})
for (const [i, t] of [0.2, 0.6, 0.9, 1.3].entries())
  more(`frost-${i + 1}`, 'freezer-door', [2.7, 0.4, 1.6, 1.2], code(`s.open('freezer-door'); s.run(${t})`))
for (const id of ['wall-lever', 'wall-pump', 'wall-smg', 'wall-carbine', 'wall-lmg'])
  more(`near-${id}`, id, [1.15, 0.1, 1.55, 1.36], () => {})
// Signed out, moment by moment: the gun comes off, the tag falls open, and what one sees while one carries it.
for (const [id, w] of [
  ['wall-lever', 'lever'],
  ['wall-pump', 'pump'],
  ['wall-smg', 'smg'],
  ['wall-carbine', 'carbine'],
  ['wall-lmg', 'lmg'],
])
  for (const [i, t] of [0.05, 0.12, 0.2, 0.28, 0.36, 0.42, 0.5, 1.5].entries())
    more(`signed-${id}-${i + 1}`, id, [1.35, 0.1, 1.65, 1.36], code(`s.sign('${w}'); s.run(${t})`))
for (const [id, w] of [
  ['wall-lever', 'lever'],
  ['wall-lmg', 'lmg'],
])
  more(`far-out-${id}`, id, [10, 0, 1.65, 1.4], code(`s.sign('${w}', true); s.run(1.5)`))
for (const id of ['freezer-door', 'dock-shutter', 'boiler-shutter', 'net-gate'])
  for (const [n, t] of [
    ['hangs', 0],
    ['falls', 0.4],
    ['tips', 0.85],
    ['lies', 1.6],
  ])
    more(`plate-${id}-${n}`, id, [2, 0.5, 1.6, 1.1], code(t ? `s.open('${id}'); s.run(${t})` : ''))
for (const id of ['freezer-door', 'dock-shutter', 'boiler-shutter', 'net-gate']) {
  more(`back-${id}`, id, [-3.2, 0.8, 1.6, 1.3], () => {})
  more(`back-open-${id}`, id, [-3.2, 0.8, 1.6, 1.3], code(`s.open('${id}'); s.run(3.5)`))
}
// A door opens: five moments from the front, one from behind.
// As near as the camera comes: 1 m.
for (const [id, at] of [
  ['freezer-door', [1.0, 0.75, 1.6, 1.3]],
  ['dock-shutter', [1.0, 0.75, 1.6, 1.3]],
  ['boiler-shutter', [1.0, 0.75, 1.6, 1.3]],
  ['net-gate', [1.0, -0.4, 1.6, 1.4]],
] as const)
  more(`close-${id}`, id, at, () => {})
for (const [name, at] of [
  ['quickhands', [0.8, -0.5, 1.6, 1.65]],
  ['ironbelly', [1.0, -0.5, 1.6, 1.2]],
  ['sealegs', [1.1, -0.4, 1.7, 2.1]],
] as const)
  more(`close-${name}`, `tin-${name}`, at, () => {})
for (const id of ['freezer-door', 'dock-shutter', 'boiler-shutter', 'net-gate']) {
  for (const t of [0.35, 0.8, 1.2, 1.7, 2.4])
    more(`opens-${id}-${t}`, id, [id === 'net-gate' ? 2.4 : 3.2, 0.6, 1.6, 1.3], code(`s.open('${id}'); s.run(${t})`))
  more(`opens-${id}-behind`, id, [-3.2, 0.8, 1.6, 1.3], code(`s.open('${id}'); s.run(1.3)`))
}
// The roller gate, from the eye of whoever paid and close to its drum. The hundreds are the hundredth part of a second.
for (const t of [0, 0.2, 0.32, 0.42, 0.52, 0.6, 0.7, 0.8, 1, 1.2, 1.5, 1.9, 2.05, 2.2, 2.6, 3.1, 3.4, 3.6, 4.3, 4.8]) {
  const run = code(t ? `s.open('dock-shutter'); s.run(${t})` : ''),
    n = String(Math.round(t * 100)).padStart(3, '0')
  more(`gate-eye-${n}`, 'dock-shutter', [3.3, 0.5, 1.65, 1.55], run)
  more(`gate-back-${n}`, 'dock-shutter', [-3.4, 0.8, 1.65, 1.4], run)
  more(`gate-far-${n}`, 'dock-shutter', [6.5, -1.5, 1.65, 1.7], run)
  more(`gate-foot-${n}`, 'dock-shutter', [2.6, 1.1, 1.65, 0.6], run)
  // How far to the side it looks, and how far the eye is lifted off the floor: close to the drum, to the chain, and along the roll.
  // From where Stations.machine tells a camera to stand.
  more(`gate-view-${n}`, 'dock-shutter', [2.7, 1.25, 1.65, 1.5, -0.3, -1.03], run)
  more(`gate-drum-${n}`, 'dock-shutter', [1.45, -0.75, 1.65, 2.76, -1.5, 1], run)
  more(`gate-chain-${n}`, 'dock-shutter', [0.95, -1.45, 1.65, 2.7, -1.78, 1], run)
  more(`gate-roll-${n}`, 'dock-shutter', [0.75, 1.0, 1.65, 2.9, 0.2, 0.95], run)
  more(`gate-box-${n}`, 'dock-shutter', [1, -1.7, 1.65, 1.5, -1.86], run)
}
more('dock-moving', 'dock-shutter', [4.2, 1.2, 1.6, 1.4], s => {
  s.open('dock-shutter')
  s.run(1.2)
})
more('dock-open', 'dock-shutter', [4.2, 1.2, 1.6, 1.4], s => {
  s.open('dock-shutter')
  s.run(4)
})
more('net-moving', 'net-gate', [2.6, 0.6, 1.6, 1.3], s => {
  s.open('net-gate')
  s.run(1.1)
})
more('net-open', 'net-gate', [2.6, 0.6, 1.6, 1.3], s => {
  s.open('net-gate')
  s.run(4)
})
for (const id of ['crane-dock', 'crane-cold', 'crane-boiler']) {
  const go = (s: Stage) => {
    if (id !== 'crane-dock') {
      s.crate('move', { seconds: 5, at: s.spot(id)!.position })
      s.run(8)
    }
  }
  more(
    `${id}-lift`,
    id,
    [4.2, 1.4, 1.65, 1.7],
    code(`(${go.toString().replaceAll('id', `'${id}'`)})(s); s.crate('lift', { seconds: 3 }); s.run(1.5)`),
  )
  more(
    `${id}-offer`,
    id,
    [2.6, 0.7, 1.65, 1.1],
    code(
      `(${go.toString().replaceAll('id', `'${id}'`)})(s); s.crate('lift', { seconds: 3 }); s.run(3); s.crate('roll', { weapon: 'pump', seconds: 3.5 }); s.run(3.5); s.crate('offer', { weapon: 'pump', seconds: 8 }); s.run(1.2)`,
    ),
  )
}
more('crane-drowned', 'crane-dock', [2.6, 0.7, 1.65, 1.1], s => {
  s.crate('lift', { seconds: 3 })
  s.run(3)
  s.crate('roll', { seconds: 3.5 })
  s.run(3)
})
// The whole show from where the player stands: up, over, down, open, the weapons turning over, the one that stays, and down again.
// rules says 'taken' when the player takes the weapon, in the middle of the offer: here after two of its ten seconds.
for (const [i, [stage, t]] of [
  ['lift', 0.15],
  ['lift', 0.35],
  ['lift', 0.7],
  ['lift', 1.1],
  ['lift', 1.7],
  ['lift', 2.35],
  ['roll', 0.4],
  ['roll', 1.4],
  ['roll', 2.6],
  ['offer', 3],
  ['taken', 1.2],
  ['taken', 2.2],
  ['taken', 2.6],
].entries())
  more(
    `show-${String(i + 1).padStart(2, '0')}-${stage}`,
    'crane-dock',
    [2.3, 0.35, 1.65, 1.15],
    code(
      `const o = { lift: 2.4, roll: 3.2, offer: 10 }; for (const k of ['lift', 'roll', 'offer', 'taken']) { s.crate(k, { weapon: 'lever', seconds: o[k] }); if (k === '${stage}') { s.run(${t}); break } s.run(k === 'offer' ? 2 : o[k]) }`,
    ),
  )
more('crane-far', 'crane-dock', [11, -6, 1.65, 2.6], () => {})
// The four ways a pull can end, moment by moment: what no wall sells, what a wall sells for more than the pull, for less, and somebody drowned.
const LONG = { lift: 2.4, roll: 3.2, offer: 10, sunk: 1.6, move: 4 },
  near = [2.45, -0.65, 1.65, 1.35],
  hall = [6.2, 1.2, 1.65, 1.9]
for (const [end, weapon, times] of [
  [
    'great',
    'harpoon',
    [
      ['lift', 0.5],
      ['lift', 0.95],
      ['lift', 1.5],
      ['roll', 0.5],
      ['roll', 0.95],
      ['roll', 1.25],
      ['roll', 1.65],
      ['roll', 2.4],
      ['offer', 0.2],
      ['offer', 1.4],
      ['offer', 9],
    ],
  ],
  ['good', 'lmg', [['offer', 1.4]]],
  ['poor', 'pump', [['offer', 1.4]]],
  [
    'none',
    undefined,
    [
      ['roll', 0.95],
      ['roll', 1.5],
      ['roll', 2],
      ['roll', 2.5],
      ['roll', 3.1],
      ['sunk', 0.2],
      ['move', 0.7],
      ['move', 1.3],
      ['move', 2],
      ['move', 2.7],
      ['move', 3.2],
    ],
  ],
] as const)
  for (const [i, [stage, t]] of times.entries())
    more(
      `pull-${end}-${String(i + 1).padStart(2, '0')}-${stage}`,
      'crane-dock',
      stage === 'move' ? hall : near,
      code(
        `const o = ${JSON.stringify(LONG)}; s.paid(900); for (const k of ${JSON.stringify(weapon ? ['lift', 'roll', 'offer'] : ['lift', 'roll', 'sunk', 'move'])}) { s.crate(k, { weapon: ${weapon ? `'${weapon}'` : 'undefined'}, seconds: o[k], ...(k === 'move' ? { at: s.spot('crane-boiler').position } : {}) }); if (k === '${stage}') { s.run(${t}); break } s.run(o[k]) }`,
      ),
    )
for (const [n, k, t] of [
  ['lift', 'lift', 0.95],
  ['great', 'offer', 1.4],
])
  more(
    `pull-far-${n}`,
    'crane-dock',
    [10, -3.4, 1.65, 1.9],
    code(
      `const o = ${JSON.stringify(LONG)}; s.paid(900); for (const k of ['lift', 'roll', 'offer']) { s.crate(k, { weapon: 'harpoon', seconds: o[k] }); if (k === '${k}') { s.run(${t}); break } s.run(o[k]) }`,
    ),
  )
more('tin-price', 'tin-secondwind', [0.8, 0.1, 1.35, 1.1], s => {
  s.price('secondwind', 10500)
  s.run(0.2)
})
more('tin-open', 'tin-secondwind', [2, 0.6, 1.6, 1.05], s => {
  s.perk('secondwind')
  s.run(4)
})
// Held askew, after the first blow, after the second, and home.
for (const [i, t] of [0.4, 0.52, 0.8, 1].entries())
  more(
    `nail-${i + 1}`,
    'window-packing-2',
    [1.15, 0.1, 1.6, 1.4],
    code(`s.boards('window-packing-2', 3); s.run(1.5); s.nail('window-packing-2', ${t})`),
  )
// The four lockers from 10 m and from 2 m, their tins in the hand, a whole meal, and what is left of it on the floor.
for (const [name, far] of Object.entries({
  ironbelly: [9.9, 0.8],
  quickhands: [8.9, -4],
  sealegs: [9.9, -0.2],
  secondwind: [9.9, 0],
})) {
  const buy = (t: number) => code(`s.buy('${name}'); s.run(${t})`)
  more(`ten-${name}`, `tin-${name}`, [...far, 1.65, 1.5], () => {})
  more(`two-${name}`, `tin-${name}`, [2.15, 0.25, 1.65, 1.5], () => {})
  more(`side-${name}`, `tin-${name}`, [1.5, name === 'sealegs' ? -1.5 : 1.7, 1.65, 1.6], () => {})
  // What it costs, from as far away as one can use it, from where one stops and to one side.
  for (const [n, out, side] of [
    ['far', 1.9, 0.1],
    ['stop', 1.5, 0.1],
    ['side', 1.4, 1.1],
  ] as const)
    more(`price-${name}-${n}`, `tin-${name}`, [out, side, 1.65, 1.4], () => {})
  // Use is held: the key goes round.
  more(`key-${name}`, `tin-${name}`, [0.95, 0.15, 1.65, 1.1], code(`s.half('tin-${name}')`))
  more(`hand-${name}`, `tin-${name}`, [1.35, 0.1, 1.65, 1.4], buy(0.28))
  for (const [i, t] of [0.08, 0.22, 0.72, 1.24, 1.6, 1.95, 2.08, 2.18].entries())
    more(`meal-${name}-${i + 1}`, `tin-${name}`, [1.35, 0.1, 1.65, 1.4], buy(t))
  more(`empty-${name}`, `tin-${name}`, [1.35, 0.1, 1.65, 0.1], buy(3.5))
}
// From 10 m, or from as far as the room lets anybody stand. The gun is away, and a rail or a crate in the way is stepped around.
for (const id of Object.keys(spots)) more(`far-${id}`, id, [10, 0, 1.65, 1.4], () => {})
more('pickups', 'start', [-2, 0, 1.65, 0.6], s => {
  ;(['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const).forEach((p, i) => s.drop(900 + i, p, i * 0.8 - 1.2))
  s.run(1)
})
more('pickups-near', 'start', [-1.1, 0, 1.65, 1.0], s => {
  ;(['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const).forEach((p, i) =>
    s.drop(900 + i, p, i * 0.45 - 0.68, -0.2),
  )
  s.run(1)
})
// The end of one, from seven seconds before it, and the gesture of taking it, moment by moment.
for (const [i, t] of [0.5, 3.5, 5.2, 6.6].entries())
  more(
    `pickup-end-${i + 1}`,
    'start',
    [-1.1, 0, 1.65, 0.8],
    code(
      `['fullcrate', 'deadcalm', 'doublescrip', 'boards'].forEach((p, i) => s.drop(900 + i, p, i * 0.45 - 0.68, -0.2, 7)); s.run(${t})`,
    ),
  )
for (const kind of ['fullcrate', 'deadcalm', 'doublescrip', 'boards'])
  for (const [i, t] of [0.01, 0.07, 0.14, 0.21, 0.28, 0.4].entries())
    more(
      `take-${kind}-${i + 1}`,
      'start',
      [-1.1, 0, 1.65, 1.1],
      code(`s.drop(900, '${kind}', 0, 0.2); s.run(1); s.take(900, '${kind}'); s.run(${t})`),
    )
// One of each, the way they are found.
for (const kind of ['fullcrate', 'deadcalm', 'doublescrip', 'boards'])
  for (const [name, at] of [
    ['near', [-0.9, 0, 1.65, 0.75]],
    ['far', [2.6, 10, 1.65, 1.0]],
  ] as const)
    more(`find-${kind}-${name}`, 'start', at, code(`s.drop(900, '${kind}', 0, ${name === 'far' ? -3.8 : 0}); s.run(2)`))
more('pickups-far', 'start', [2.6, 10, 1.65, 1.0], s => {
  ;(['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const).forEach((p, i) => s.drop(900 + i, p, 0, i * 0.8 - 3.8))
  s.run(1)
})

const { BUILT, SIZE = '1440x900', UI, QUALITY = 'high' } = process.env,
  [width, height] = SIZE.split('x').map(Number)
if (!/^[1-9]\d*x[1-9]\d*$/.test(SIZE)) {
  console.error(`SIZE is a width and a height, like 768x480, and not ${SIZE}`)
  process.exit(1)
}
const server = BUILT
  ? await preview({ build: { outDir: BUILT }, preview: { port: 5232 }, logLevel: 'error' })
  : await createServer({ server: { port: 5232, hmr: false }, logLevel: 'warn' })
if (!BUILT) await (server as ViteDevServer).listen()
const home = server.resolvedUrls!.local[0],
  browser = await launch(),
  bad: string[] = [],
  todo = Object.entries(shots).filter(([n]) => !only.length || only.some(o => n.startsWith(o)))
// Stands before everything that has a price and compares what is on it with what rules asks.
async function prices() {
  const page = await browser.newPage({ viewport: { width: 320, height: 200 } })
  watch(page, bad)
  await page.goto(home + '?check&seed=7')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 120000, polling: 50 })
  const list = await page.evaluate(() => {
    const g = window.__shift,
      c = g.ctx as Inside,
      w = c.world,
      out: [id: string, sign: string | number, kind: string | undefined, ask: number | undefined][] = []
    g.hold()
    g.start(7)
    c.zombies.spawn = () => null
    c.zombies.killAll?.('pickup')
    const see = (p: Spot, high: number, far: number) => {
      const f = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) },
        q = c.player.position
      for (let i = 0; i < 6; i++) {
        q.set(p.position.x + f.x * far, p.position.y, p.position.z + f.z * far)
        c.player.yaw = Math.atan2(f.x, f.z)
        c.player.pitch = Math.atan2(high - 1.65, far)
        c.player.velocity?.set(0, 0, 0)
        g.run(1 / 30, 30)
      }
      return c.rules.prompt
    }
    for (const p of w.perks) {
      const ask = see(p, 1.2, 1.3),
        root = c.scene.getObjectByName(`tin:${p.id}`),
        n: (string | number)[] = []
      for (const k of c.stations.look.solid.placed)
        if (k.o.name === 'locker-card' && k.o.parent!.parent === root) n.push(k.form > 9 ? '' : k.form)
      out.push([p.id, n.join(''), ask?.kind, ask?.cost])
    }
    for (const p of w.doors) {
      const ask = see(p, 1.2, 1.4)
      out.push([p.id, p.cost, ask?.kind, ask?.cost])
    }
    for (const p of w.wallWeapons) {
      const ask = see(p, 1.5, 1.2)
      out.push([p.id, c.weapons.stats[p.weapon].cost, ask?.kind, ask?.cost])
    }
    for (const p of w.crates) {
      const ask = see(p, 1.2, 1.3)
      if (ask?.kind !== 'crate') continue
      const n = c.stations.look.solid.placed
        .filter(k => k.o.name === 'crane-digit' && k.o.visible)
        .sort((a, b) => a.o.position.x - b.o.position.x)
        .map(k => k.form)
      out.push([p.id, n.join(''), ask.kind, ask.cost])
    }
    // The same boards once the gun is signed out: the tag has fallen open, and the plate behind it says what rounds cost, as long as there is room for some.
    for (const p of w.wallWeapons) {
      c.weapons.give(p.weapon)
      c.weapons.slots.find(s => s?.id === p.weapon)!.reserve = 0
      g.run(1, 30)
      const ask = see(p, 1.5, 1.2),
        leaf = c.scene.getObjectByName(`tag:${p.id}`),
        root = c.scene.getObjectByName(`wall:${p.id}`)
      let gone = false as boolean
      root!.traverse(o => {
        if (o.name === 'hung') gone = !o.visible
      })
      out.push([
        `${p.id} out`,
        gone && leaf!.rotation.x > 3.1 ? c.weapons.stats[p.weapon].ammoCost : 'not open',
        ask?.kind,
        ask?.cost,
      ])
    }
    return out
  })
  for (const [id, sign, kind, ask] of list) {
    const ok = +sign === ask
    if (!ok) bad.push(`${id} says ${sign}, rules asks ${ask} (${kind})`)
    console.log(id.padEnd(16), String(sign).padEnd(6), ok ? 'as rules asks' : `BUT RULES ASKS ${ask}`)
  }
  await page.close()
}
async function work() {
  if (!todo.length) return
  const page = await browser.newPage({ viewport: { width, height } })
  watch(page, bad)
  await page.addInitScript(q => {
    try {
      localStorage.setItem('drowned-shift', JSON.stringify({ quality: q }))
    } catch {
      /* then it is checked below what the game chose */
    }
  }, QUALITY)
  await page.goto(`${home}?check&seed=7`)
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 240000, polling: 50 })
  const got = await page.evaluate(() => __shift.ctx.quality)
  if (got !== QUALITY) throw new Error(`the game runs on ${got}, not on ${QUALITY}`)
  for (let next: [string, Shot] | undefined; (next = todo.shift());) {
    const [name, { id, cam, act }] = next
    const pose = (id: string, cam: readonly number[], act: (s: Stage) => void, leaves: boolean, scrip: string) => {
      const g = window.__shift,
        c = g.ctx as Inside,
        w = c.world,
        r = c.rules
      g.hold()
      c.input.bot = null
      g.start(7)
      if (scrip) r.scrip = +scrip
      if (!leaves)
        for (const o of c.scene.getObjectByName('cannery')!.children)
          if (o.name.startsWith('door:')) o.traverse(m => m.layers.disableAll())
      // Nobody comes: the pictures are about the stations.
      const spawn = (window.__spawn ??= c.zombies.spawn.bind(c.zombies))
      c.zombies.spawn = () => null
      c.zombies.killAll?.('pickup')
      const all = [...w.windows, ...w.doors, ...w.wallWeapons, ...w.perks, ...w.crates, w.start],
        spot = (i: string) => all.find(x => x.id === i)
      const p = spot(id)
      if (!p) throw new Error(`the map has no spot ${id}`)
      const f = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) },
        at = p.position,
        V = at.constructor as typeof Vector3,
        [, , eye, look, aside = 0, up = 0] = cam
      let [out, side] = cam
      if (out === 10) {
        const from = new V(at.x, at.y + 1.5, at.z).addScaledVector(new V(f.x, 0, f.z), 0.3)
        let best = 0
        for (let a = -0.9; a <= 0.91; a += 0.1) {
          const d = new V(f.x * Math.cos(a) - f.z * Math.sin(a), 0, f.z * Math.cos(a) + f.x * Math.sin(a)),
            h = Math.min(10, (w.ray(from, d, 11)?.distance ?? 11) - 0.4)
          const eyes = from.clone().addScaledVector(d, h),
            floor = w.ray(eyes, new V(0, -1, 0), 4)?.distance ?? 9
          if (h > best + 0.3 && w.zoneAt(eyes) && Math.abs(floor - 1.5) < 0.1) {
            best = h
            out = h * Math.cos(a) + 0.3
            side = h * Math.sin(a)
          }
        }
        if (!best) throw new Error(`nowhere to stand in front of ${id}`)
      }
      const s: Stage = {
        scrip: n => {
          r.scrip = n
        },
        spot,
        price: (p, n) => {
          const ask = r.priceOf!
          r.priceOf = q => (q === p ? n : ask(q))
        },
        run: t => {
          for (let left = t; left > 1e-6; left -= 0.1) {
            put()
            g.run(Math.min(left, 0.1), 30)
          }
          put()
        },
        boards: (i, n) => r.boards.set(i, n),
        tear: i => {
          r.boards.set(i, r.boards.get(i)! - 1)
        },
        open: i => {
          r.openDoors.add(i)
          c.bus.emit('door:open', { door: i, at: spot(i)!.position })
        },
        crate: (stage, o) => c.bus.emit('crate', { stage, at: o.at ?? c.stations.crateAt.position, ...o }),
        paid: cost => c.bus.emit('buy', { kind: 'crate', id: 'crane-dock', cost, at: at.clone() }),
        // Somebody without a coin pressed use there, t seconds ago, from 1.3 m. The real rules refuse.
        refuse: t => {
          r.scrip = 0
          s.run(1.2)
          let no = 0
          const off = c.bus.on('buy:refused', () => {
            no++
          })
          c.input.active = true
          for (let n = 0; n < 90 && !no; n++) {
            c.player.position.set(at.x + f.x * 1.3, at.y, at.z + f.z * 1.3)
            c.player.velocity?.set(0, 0, 0)
            c.player.yaw = Math.atan2(f.x, f.z)
            c.player.pitch = Math.atan2(-0.45, 1.3)
            c.input.bot = {
              move: { x: 0, y: 0 },
              held: new Set(n % 2 ? ['use'] : []),
              tap: new Set(n % 2 ? ['use'] : []),
              yaw: 0,
              pitch: 0,
            }
            g.run(1 / 60, 60)
          }
          off?.()
          c.input.bot = null
          if (!no) throw new Error(`nobody is refused at ${id}`)
          for (let left = t; left > 1e-6; left -= 1 / 60) {
            put()
            g.run(1 / 60, 60)
          }
        },
        // Use is held as a player holds it, and still is in the picture. The real rules count.
        nail: (i, to) => {
          c.input.active = true
          c.input.bot = { move: { x: 0, y: 0 }, held: new Set(['use']), tap: new Set(['use']), yaw: 0, pitch: 0 }
          const was = r.boards.get(i)!,
            home = () => r.boards.get(i)! > was
          for (let n = 0; n < 400 && r.progress < to && !home(); n++) {
            put()
            g.run(1 / 60, 60)
          }
          if (home()) s.run(0.05)
          else if (r.progress < to) throw new Error(`nobody nails at ${i}`)
        },
        // Use is held for half of the time that it takes.
        half: i => {
          r.scrip = 20000
          c.input.active = true
          c.input.bot = { move: { x: 0, y: 0 }, held: new Set(['use']), tap: new Set(['use']), yaw: 0, pitch: 0 }
          for (let n = 0; n < 240 && r.progress < 0.55; n++) {
            put()
            g.run(1 / 60, 60)
          }
          if (r.progress < 0.55) throw new Error(`nothing to hold use for at ${i}`)
        },
        // Bought as a player buys it, so that everything rules does in that step happens too. Then use is let go.
        buy: i => {
          r.scrip = 20000
          c.input.active = true
          c.input.bot = { move: { x: 0, y: 0 }, held: new Set(['use']), tap: new Set(['use']), yaw: 0, pitch: 0 }
          for (let n = 0; n < 240 && !r.perks.has(i); n++) {
            put()
            g.run(1 / 60, 60)
          }
          if (!r.perks.has(i)) throw new Error(`nobody buys ${i}`)
          c.input.bot = null
        },
        // Signed out as a player does it. From too far away for that it is only given.
        sign: (i, far) => {
          r.scrip = 20000
          if (far) {
            c.weapons.give(i)
            return
          }
          c.input.active = true
          c.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(['use']), yaw: 0, pitch: 0 }
          for (let n = 0; n < 120 && !c.weapons.has(i); n++) {
            c.input.bot.tap.add('use')
            put()
            g.run(1 / 60, 60)
          }
          if (!c.weapons.has(i)) throw new Error(`nobody signs out ${i}`)
          c.input.bot = null
        },
        perk: i => {
          r.perks.add(i)
          c.bus.emit('perk', { perk: i, owned: true })
        },
        // A real one comes to the window, and has pulled at the plank for so long. The others are kept away.
        pull: (id, seconds, gait = 'walk') => {
          const full = r.boards.get(id)!
          spawn(spot(id) as WindowSpot, { health: 1e6, gait, damage: 1 })
          for (let n = 0; n < 300 && !c.zombies.list.some(z => z.state === 'window'); n++) s.run(0.1)
          if (!c.zombies.list.some(z => z.state === 'window')) throw new Error(`nobody comes to ${id}`)
          r.boards.set(id, full)
          s.run(seconds)
          if (!c.stations.boards.grips.find(g => g.id === id)!.on.some(x => x > 0))
            throw new Error(`nobody holds a plank at ${id}`)
        },
        // Until it has that plank off.
        gone: id => {
          const n = r.boards.get(id)
          for (let k = 0; k < 300 && r.boards.get(id) === n; k++) {
            put()
            g.run(1 / 60, 60)
          }
          if (r.boards.get(id) === n) throw new Error(`the plank at ${id} stays`)
        },
        drop: (n, pickup, x, z = -2.6, seconds = 30) => {
          const q = at.clone()
          q.x += x
          q.z += z
          c.bus.emit('pickup:drop', { id: n, pickup, at: q, seconds })
        },
        take: (n, pickup) => c.bus.emit('pickup:take', { id: n, pickup, at: at.clone() }),
      }
      // The player stands where the eye is, so that what follows them is right.
      function put() {
        const q = c.player.position
        q.set(at.x + f.x * out - f.z * side, at.y, at.z + f.z * out + f.x * side)
        const dx = at.x - f.z * aside - q.x,
          dz = at.z + f.x * aside - q.z
        q.y += up
        c.player.yaw = Math.atan2(-dx, -dz)
        if ('pitch' in c.player) c.player.pitch = Math.atan2(look - eye - up, Math.hypot(dx, dz))
        if (c.player.velocity) c.player.velocity.set(0, 0, 0)
      }
      s.run(0.3)
      act(s)
      g.draw()
      // A free camera for the picture itself, without the gun in the hands.
      return {
        yaw: c.player.yaw,
        cam: c.camera.position.toArray().map(x => +x.toFixed(2)),
        calls: c.renderer.info.render.calls,
        tri: c.renderer.info.render.triangles,
      }
    }
    const info = await page.evaluate<ReturnType<typeof pose>>(
      `(${pose.toString()})(${JSON.stringify(id)}, ${JSON.stringify(cam)}, ${act.toString()}, ${process.env.LEAVES !== 'off'}, ${JSON.stringify(process.env.SCRIP ?? '')})`,
    )
    if (UI !== 'on') await page.addStyleTag({ content: '#ui{display:none}' })
    else await page.waitForTimeout(2500) // the menu fades out
    await page.screenshot({ path: `${folder}/${name}.png` })
    console.log(name.padEnd(22), info.calls, 'draws,', info.tri, 'triangles, eye', info.cam.join(' '))
  }
}
try {
  if (!only.length || only.includes('prices')) await prices()
  await Promise.all(Array.from({ length: +(process.env.PAGES ?? 3) }, work))
  console.log([...new Set(bad)].join('\n') || 'no errors')
} finally {
  await browser.close()
  await server.close()
}
process.exit(bad.length ? 1 : 0)
