// Every sound in the game, in one table: how it is made and how it sits in the mix. `level` is what the ear gets from
// `near` metres away, or closer, in LUFS (loudest 200 ms), so the balance is set here in numbers that can be compared, whatever a recipe does.
import type { Surface } from '../contract.ts'
import type { Dsp, Wave } from './dsp.ts'
import * as blades from './make/blades.ts'
import * as dead from './make/dead.ts'
import * as feats from './make/feats.ts'
import * as gate from './make/gate.ts'
import * as guns from './make/guns.ts'
import * as hits from './make/hits.ts'
import * as music from './make/music.ts'
import * as place from './make/place.ts'
import { answer, gunTail, ROOM_IDS } from './make/rooms.ts'
import * as self from './make/self.ts'
import * as slow from './make/slow.ts'
import * as things from './make/things.ts'

export type BusId = 'gun' | 'mark' | 'dead' | 'world' | 'place' | 'music' | 'self'
export interface Cue {
  make(d: Dsp, i: number): Wave | [Wave, Wave]
  bus: BusId
  level: number
  /** How many different ones are made. */
  n: number
  /** At most this many at once, and at least this many seconds apart. kin: whoever has the same shares that number of voices, else it is its own name. */
  max: number
  gap: number
  kin: string
  /** Drawn again for every play: pitch up or down by this part, level by this many dB. */
  bend: number
  vary: number
  /** Metres at which it is as loud as `level`, and how fast it falls beyond that (1 is open air). */
  near: number
  fall: number
  /** How much of it the room gets. */
  room: number
  rate: number
  loop: boolean
}
const BASE = { n: 1, max: 4, gap: 0, bend: 0.05, vary: 1.2, near: 2, fall: 1, room: 0.35, rate: 48000, loop: false }
const cues: Record<string, Cue> = {}
const cue = (name: string, bus: BusId, level: number, make: Cue['make'], more: Partial<Cue> = {}) => {
  if (cues[name]) throw new Error(`two sounds are called ${name}`)
  cues[name] = { ...BASE, kin: name, make, bus, level, ...more }
}

const SHOT: Record<string, [crack: number, body: number, thump: number]> = {
  sidearm: [-11.5, -8, -13.2],
  pump: [-11, -2, -6.5],
  carbine: [-12.5, -13.5, -14],
  smg: [-17.5, -17, -22],
  lever: [-13, -13, -11.5],
  lmg: [-15, -13, -13],
  harpoon: [-20, -17, -20.5],
  flare: [-22.5, -14.5, -17.5],
}
export const SURFACES: Surface[] = ['concrete', 'metal', 'wood', 'water', 'ice', 'flesh', 'glass', 'brick']
/** A case on each floor. In a fight it is small change, so it stays low; a sheet of metal carries it further. */
const CASE: Record<dead.Floor, number> = { stone: -33, wood: -34, grate: -31, water: -34 }
export const GAITS = ['walk', 'run', 'sprint', 'crawl'] as const
export const STAGES = ['start', 'out', 'in', 'rack', 'done'] as const

// ---- first what a run needs in its first seconds, because sounds are made in this order
for (const id of guns.GUN_IDS) {
  const [c, b, t] = SHOT[id]
  cue(`crack.${id}`, 'gun', c, (d, i) => guns.crack(d, id, i), { n: 4, max: 6, bend: 0.06, vary: 1, room: 0.3 })
  cue(`body.${id}`, 'gun', b, (d, i) => guns.body(d, id, i), { n: 4, max: 5, bend: 0.05, vary: 1, room: 0.3 })
  cue(`thump.${id}`, 'gun', t, (d, i) => guns.thump(d, id, i), { n: 4, max: 4, bend: 0.05, vary: 1.2, room: 0.1 })
  cue(
    `action.${id}`,
    'gun',
    id === 'sidearm' ? -19.5 : id === 'pump' ? -21 : id === 'lever' ? -20 : id === 'smg' ? -23 : -21.5,
    (d, i) => guns.action(d, id, i),
    { n: 4, max: 4, bend: id === 'sidearm' ? 0.018 : 0.06, vary: 1.8, room: 0.2 },
  )
}
for (const id of ['sidearm', 'carbine'])
  cue(`lock.${id}`, 'gun', -20.5, (d, i) => guns.lock(d, id, i), { n: 3, max: 2, bend: 0.04, vary: 1, room: 0.25 })
for (const r of ROOM_IDS)
  cue(`tail.${r}`, 'gun', -21, d => gunTail(d, r), { n: 3, max: 3, bend: 0.06, vary: 0.8, room: 0 })
cue('flesh', 'mark', -19, d => hits.flesh(d), { n: 6, max: 4, gap: 0.012, bend: 0.1, room: 0.12, near: 6 })
cue('head', 'mark', -16, d => hits.head(d), { n: 5, max: 3, gap: 0.012, bend: 0.05, room: 0.15, near: 8 })
cue('sever', 'mark', -17, d => dead.sever(d), { n: 4, max: 2, gap: 0.03, bend: 0.07, room: 0.2, near: 6 })
cue('kill', 'mark', -15, (d, i) => hits.kill(d, i), { n: 4, max: 3, gap: 0.02, bend: 0.06, room: 0.12, near: 9 })
cue('headkill', 'mark', -21, d => hits.headKill(d), { n: 3, max: 2, gap: 0.03, bend: 0.015, room: 0.3, near: 9 })
cue('slam', 'world', -14, d => hits.slam(d), { n: 4, max: 2, gap: 0.05, bend: 0.08, near: 8, room: 0.4 })
for (const s of SURFACES)
  cue(`impact.${s}`, 'world', -18.5, d => hits.impact(d, s), {
    n: 4,
    max: 5,
    gap: 0.008,
    bend: 0.1,
    near: 7,
    room: 0.45,
  })
for (const s of SURFACES)
  cue(`boot.${s}`, 'self', -35, (d, i) => self.boot(d, s, i), { n: 5, max: 3, bend: 0.07, vary: 2, room: 0.25 })

// The dead lead whenever no gun is fired: at 10 m one that mutters is still above the room, and above your own boots.
const VOICE: [string, number, number, number][] = [
  ['idle', -18, 12, 4],
  ['chase', -14, 9, 6],
  ['attack', -13.5, 7, 4],
  ['hurt', -15.5, 7, 4],
  ['run', -12.5, 6, 3],
  ['scream', -10.5, 5, 2],
  ['die', -15, 7, 4],
]
for (const [mood, level, n, max] of VOICE)
  cue(`voice.${mood}`, 'dead', level, (d, i) => dead.growl(d, mood as 'idle', i), {
    n,
    max,
    gap: 0.03,
    bend: 0.06,
    near: 1.6,
    fall: mood === 'scream' ? 0.65 : 0.8,
    room: mood === 'scream' ? 0.7 : 0.3,
  })
// The one that runs: a breath with its feet, so that you know what is coming, and how fast, before it is there.
for (const g of ['run', 'sprint'] as const)
  cue(`pant.${g}`, 'dead', g === 'run' ? -20 : -18.5, (d, i) => dead.pant(d, g === 'sprint', i), {
    n: 8,
    max: 5,
    gap: 0.02,
    bend: 0.06,
    vary: 2,
    near: 1.7,
    fall: 0.9,
    room: 0.3,
  })
cue('breath', 'dead', -22, (d, i) => dead.breath(d, i), {
  n: 6,
  near: 1.3,
  fall: 1.4,
  room: 0.1,
  loop: true,
  rate: 32000,
})
for (const g of GAITS) {
  cue(
    `step.${g}`,
    'dead',
    g === 'walk' ? -26 : g === 'crawl' ? -25 : g === 'run' ? -23 : -21.5,
    (d, i) => dead.step(d, g, false, i),
    { n: 6, max: 6, gap: 0.02, bend: 0.12, vary: 2.5, near: 1.8, fall: 1.1, room: 0.3 },
  )
  cue(`wade.${g}`, 'dead', -23, (d, i) => dead.step(d, g, true, i), {
    n: 4,
    max: 4,
    gap: 0.03,
    bend: 0.12,
    vary: 2.5,
    near: 2,
    fall: 1.2,
    room: 0.3,
  })
}
cue('swing', 'dead', -22, d => dead.swing(d), { n: 5, max: 4, bend: 0.12, near: 1.8, room: 0.15 })
// A dead one goes down in stages, each when it happens: zombie:land. All knees and hands share three voices, and so do the bodies.
for (const f of dead.FLOORS) {
  cue(`knee.${f}`, 'dead', -25, d => dead.knee(d, f), {
    n: 3,
    max: 3,
    kin: 'limb',
    gap: 0.03,
    bend: 0.1,
    vary: 1.5,
    near: 2,
    fall: 1.1,
    room: 0.3,
  })
  cue(`slap.${f}`, 'dead', -26, d => dead.slap(d, f), {
    n: 3,
    max: 3,
    kin: 'limb',
    gap: 0.03,
    bend: 0.1,
    vary: 1.5,
    near: 2,
    fall: 1.1,
    room: 0.3,
  })
  cue(`flop.${f}`, 'dead', -21, d => dead.flop(d, f), {
    n: 3,
    max: 3,
    kin: 'flop',
    gap: 0.04,
    bend: 0.09,
    near: 2.2,
    room: 0.35,
  })
}
cue('rest', 'dead', -29, (d, i) => dead.rest(d, i), {
  n: 5,
  max: 2,
  gap: 0.12,
  bend: 0.08,
  near: 1.8,
  fall: 1.2,
  room: 0.2,
})
cue('burst', 'dead', -14, d => dead.burst(d), { n: 4, max: 3, gap: 0.03, bend: 0.1, near: 3, room: 0.4 })
cue('rise', 'dead', -22, d => dead.rise(d), { n: 4, max: 4, gap: 0.1, bend: 0.12, near: 3, fall: 0.9, room: 0.4 })

cue('hurt', 'self', -13, d => self.hurt(d), { n: 5, max: 2, gap: 0.05, bend: 0.06, near: 3, fall: 0.3, room: 0.1 })
cue('land', 'self', -21, (d, i) => self.land(d, i), { n: 3, max: 2, bend: 0.06 })
cue('heart', 'self', -22, d => self.heart(d), { max: 2, bend: 0.02, vary: 0.5, room: 0 })
cue('down', 'self', -14, d => self.down(d), { room: 0.2 })
cue('gasp', 'self', -17, d => self.gasp(d), { room: 0.2 })
cue('whine', 'self', -27, d => self.whine(d), { max: 1, bend: 0.01, room: 0 })
cue('miss', 'gun', -25, d => hits.melee(d, false), { n: 4, max: 2, bend: 0.1, room: 0.1 })
cue('melee', 'mark', -14, d => hits.melee(d, true), { n: 4, max: 2, bend: 0.07, room: 0.2 })
// The blades, see blades.ts. The four that run on are the engine: what blades.ts makes of its speed and its load goes over these levels.
cue('blade.swing', 'gun', -22, d => blades.swing(d, false), { n: 6, max: 2, bend: 0.08, room: 0.12 })
cue('blade.hard', 'gun', -19, d => blades.swing(d, true), { n: 3, max: 2, bend: 0.05, room: 0.15 })
cue('blade.draw', 'gun', -27, d => blades.draw(d), { n: 2, max: 1, bend: 0.03, room: 0.15 })
cue('blade.cut', 'mark', -14.5, d => blades.slice(d, false), {
  n: 6,
  max: 3,
  gap: 0.015,
  bend: 0.08,
  room: 0.15,
  near: 6,
})
cue('blade.deep', 'mark', -12.5, d => blades.slice(d, true), {
  n: 5,
  max: 3,
  gap: 0.015,
  bend: 0.06,
  room: 0.18,
  near: 8,
})
cue('blade.clang', 'mark', -21, d => blades.clang(d), { n: 3, max: 2, gap: 0.05, bend: 0.04, near: 5, room: 0.4 })
const engine = { max: 1, bend: 0, vary: 0, room: 0.22, rate: blades.ENGINE_RATE }
cue('saw.start', 'gun', -17, d => blades.start(d), engine)
cue('saw.blip', 'gun', -19, (d, i) => blades.blip(d, i), { ...engine, n: 2, bend: 0.04 })
cue('saw.stop', 'gun', -22, d => blades.stop(d), engine)
cue('saw.idle', 'gun', -26, d => blades.idle(d), { ...engine, loop: true })
cue('saw.run', 'gun', -16.5, d => blades.run(d), { ...engine, loop: true })
cue('saw.chew', 'mark', -18, d => blades.chew(d), { ...engine, loop: true })
cue('saw.screech', 'mark', -23, d => blades.screech(d), { ...engine, loop: true })
cue('blast', 'gun', -8, d => guns.blast(d), { n: 2, max: 2, gap: 0.08, bend: 0.08, near: 6, fall: 0.9, room: 0.8 })
for (const id of guns.GUN_IDS)
  cue(`dry.${id}`, 'gun', -23, (d, i) => guns.dry(d, id, i), { n: 2, max: 2, kin: 'dry', gap: 0.08, room: 0.15 })
for (const id of guns.GUN_IDS)
  for (const s of STAGES)
    cue(
      `${s}.${id}`,
      'gun',
      s === 'start' ? -29 : s === 'done' ? -31 : id === 'pump' && s === 'in' ? -20 : -22,
      (d, i) => guns.reload(d, id, s, i),
      { n: s === 'start' || s === 'done' ? 2 : 3, max: 3, bend: 0.03, room: 0.15 },
    )
// What the hands do between two stages: a gun has only what it needs, see hands.ts.
cue('knock.pump', 'gun', -19.5, guns.hinge, { n: 3, max: 2, bend: 0.03, room: 0.15 })
for (const id of ['carbine', 'smg', 'lmg', 'harpoon'])
  cue(`knock.${id}`, 'gun', -22, d => guns.blow(d, id), { n: 3, max: 2, bend: 0.04, room: 0.15 })
for (const id of ['pump', 'lever', 'flare'])
  cue(`throw.${id}`, 'gun', id === 'pump' ? -17 : -21, (d, i) => guns.thrown(d, id, i), {
    n: 3,
    max: 2,
    bend: 0.03,
    room: 0.18,
  })
cue('spin', 'gun', -29, d => guns.spin(d), { n: 3, max: 1, bend: 0.05, room: 0.08 })
cue('spin.pump', 'gun', -27, guns.flick, { n: 3, max: 1, bend: 0.04, room: 0.05 })
for (const f of dead.FLOORS)
  cue(`magazine.${f}`, 'world', -27, d => guns.magazine(d, f), {
    n: 3,
    max: 2,
    kin: 'magazine',
    bend: 0.08,
    vary: 1,
    near: 2,
    room: 0.3,
  })
cue('swap', 'gun', -27, d => guns.swap(d), { n: 4, max: 2, bend: 0.08, room: 0.1 })
for (const f of dead.FLOORS) {
  cue(`case.${f}`, 'world', CASE[f], d => guns.spent(d, f, false), {
    n: f === 'stone' ? 5 : 3,
    max: 4,
    kin: 'case',
    bend: 0.1,
    vary: 1.2,
    near: 1.5,
    room: 0.3,
  })
  cue(`hull.${f}`, 'world', CASE[f] + 1, d => guns.spent(d, f, true), {
    n: 3,
    max: 3,
    kin: 'case',
    bend: 0.08,
    vary: 1,
    near: 1.5,
    room: 0.3,
  })
}
for (const id of guns.JAMS)
  for (const [what, level] of [
    ['stops', -18],
    ['back', -21],
    ['home', -20],
  ] as const)
    cue(`jam.${what}.${id}`, 'gun', level, (d, i) => guns.jam(d, id, what, i), {
      n: 2,
      max: 2,
      bend: 0.03,
      vary: 1,
      room: 0.2,
    })

cue('board.break', 'world', -14.5, d => things.plankTear(d), {
  n: 6,
  max: 4,
  gap: 0.05,
  bend: 0.08,
  near: 3.5,
  fall: 0.85,
  room: 0.5,
})
// The hands at a plank, and what each heave does to it, see planks.ts.
cue('plank.hand', 'world', -26.5, d => things.plankHand(d), {
  n: 6,
  max: 3,
  gap: 0.05,
  bend: 0.08,
  vary: 1.5,
  near: 2.5,
  fall: 0.9,
  room: 0.3,
})
for (const k of [0, 1, 2])
  cue(`plank.creak.${k}`, 'world', -25.5 + 2.5 * k, d => things.plankCreak(d, k), {
    n: 5,
    max: 3,
    kin: 'plank.creak',
    gap: 0.06,
    bend: 0.07,
    vary: 1.2,
    near: 3,
    fall: 0.85,
    room: 0.45,
  })
cue('board.last', 'world', -13, d => things.lastPlank(d), {
  n: 3,
  max: 2,
  bend: 0.04,
  near: 4.5,
  fall: 0.75,
  room: 0.6,
})
cue('board.fix', 'world', -18, (d, i) => things.hammer(d, (i % 6) + 1), {
  n: 6,
  max: 2,
  bend: 0.02,
  vary: 0.6,
  near: 2.5,
  room: 0.5,
})
// The motor and the curtain lie low, because they go on for seconds: what happens to them in between stands over them, and a shot over everything.
for (const [name, level, make, n] of [
  ['contactor', -20, gate.contactor, 2],
  ['chain', -17.5, gate.chain, 2],
  ['free', -17, gate.free, 2],
  ['slat', -15.5, gate.slat, 3],
  ['off', -20, gate.off, 2],
  ['shoes', -18.5, gate.shoes, 2],
  ['rest', -16.5, gate.rest, 2],
  ['motor', -23, gate.motor, 1],
  ['curtain', -20.5, gate.curtain, 1],
] as const)
  cue(`gate.${name}`, 'world', level, d => make(d), {
    n,
    max: 2,
    bend: n > 1 ? 0.03 : 0,
    near: 5,
    fall: 0.8,
    room: 0.6,
  })
cue('door.shutter', 'world', -13.5, d => things.shutter(d), { max: 2, near: 5, fall: 0.8, room: 0.6 })
cue('door.freezer', 'world', -14, d => things.freezer(d), { max: 2, near: 5, fall: 0.8, room: 0.5 })
cue('door.net', 'world', -15, d => things.netGate(d), { max: 2, near: 5, fall: 0.8, room: 0.5 })
cue('token', 'mark', -35, d => things.tokens(d, 1), { n: 5, max: 4, gap: 0.045, bend: 0.05, room: 0.1 })
cue('tokens', 'mark', -28, d => things.tokens(d, 5), { n: 3, max: 2, gap: 0.1, bend: 0.04, room: 0.15 })
cue('pay', 'world', -21, d => things.pay(d), { n: 2, max: 2, room: 0.2 })
cue('refused', 'world', -21, d => things.refused(d), { max: 1, gap: 0.25, bend: 0.03, room: 0.2 })
cue('unhook', 'world', -19, d => things.unhook(d), { max: 2, room: 0.3 })
cue('ammo', 'world', -19, d => things.ammo(d), { max: 2, room: 0.3 })
for (const k of [1, 2, 3])
  cue(`overhaul.${k}`, 'world', -18, d => things.overhaul(d, k), { max: 1, bend: 0.01, room: 0.3 })
cue('ring', 'gun', -33, d => things.ringing(d), { n: 4, max: 2, gap: 0.12, bend: 0.012, room: 0.4 })
cue('tin', 'world', -18, d => things.tin(d), { n: 2, max: 2, room: 0.2 })
cue('tin.lost', 'self', -21, d => things.tinLost(d), { gap: 0.3, max: 1 })
cue('crane.hoist', 'world', -20, d => things.hoist(d), { max: 1, near: 4, fall: 0.8, room: 0.5, loop: true })
cue('crane.lift', 'world', -15, d => things.crateUp(d), { max: 1, near: 5, fall: 0.8, room: 0.5 })
cue('crane.jack', 'world', -22, d => things.crateJack(d), { max: 1, near: 4, room: 0.4, rate: 32000 })
cue('crane.knock', 'world', -16, d => things.crateKnock(d), {
  n: 4,
  max: 3,
  bend: 0.03,
  vary: 0.4,
  near: 5,
  room: 0.55,
  rate: 24000,
})
cue('crane.lid', 'world', -14, d => things.crateLid(d), { max: 1, near: 5, room: 0.5, rate: 32000 })
cue('crane.find', 'world', -21, d => things.crateFind(d), {
  n: 5,
  max: 3,
  bend: 0.01,
  vary: 1,
  near: 4,
  room: 0.4,
  rate: 32000,
})
cue('crane.great', 'world', -10, d => things.crateGreat(d), {
  max: 1,
  bend: 0,
  near: 10,
  fall: 0.6,
  room: 0.7,
  rate: 32000,
})
cue('crane.good', 'world', -15.5, d => things.crateGood(d), { max: 1, bend: 0, near: 5, room: 0.45, rate: 32000 })
cue('crane.poor', 'world', -13, d => things.cratePoor(d), { max: 1, near: 4, room: 0.3, rate: 24000 })
cue('crane.sits', 'world', -13, d => dead.sits(d), { max: 1, bend: 0.02, near: 5, fall: 0.8, room: 0.35, rate: 32000 })
cue('crane.rail', 'world', -17, d => things.rail(d), { max: 1, near: 5, fall: 0.7, room: 0.5, loop: true, rate: 24000 })
cue('crane.sunk', 'world', -14, d => things.crateSunk(d), { max: 1, near: 5, fall: 0.8, room: 0.5 })
cue('glint', 'world', -25, d => things.glint(d), { max: 3, near: 3, room: 0.5 })
cue('lure', 'world', -33, d => things.lure(d), {
  max: 4,
  bend: 0.02,
  near: 1.6,
  fall: 1.3,
  room: 0.4,
  loop: true,
  rate: 16000,
})
for (const p of ['fullcrate', 'deadcalm', 'doublescrip', 'boards'] as const)
  cue(`pickup.${p}`, 'mark', p === 'deadcalm' ? -13 : -17, d => things.pickup(d, p), { max: 1, bend: 0, room: 0.35 })

cue('horn', 'place', -13, d => place.horn(d), {
  max: 1,
  bend: 0,
  vary: 0,
  near: 30,
  fall: 0.5,
  room: 0.22,
  rate: 32000,
})
cue('release', 'place', -21, d => place.release(d), { max: 1, bend: 0, vary: 0, room: 0.1, rate: 32000 })
cue('omen.fog', 'place', -22, d => place.fogComes(d), { max: 1, bend: 0, near: 30, fall: 0.4, room: 0.5, rate: 16000 })
cue('omen.rush', 'place', -19, d => place.rushComes(d), { max: 1, bend: 0, room: 0.2, rate: 32000 })
cue('learned', 'place', -19, d => dead.drawn(d), { max: 1, bend: 0, near: 30, fall: 0.4, room: 0.5, rate: 24000 })
cue('buoy', 'place', -30, d => place.buoy(d), {
  n: 3,
  max: 2,
  bend: 0.01,
  vary: 2,
  near: 30,
  fall: 0.4,
  room: 0.15,
  rate: 32000,
})
cue('drip', 'place', -33, d => place.drip(d), { n: 8, max: 4, bend: 0.15, vary: 3, near: 3, room: 0.8 })
cue('sizzle', 'place', -35, d => place.sizzle(d), { n: 5, max: 2, bend: 0.15, vary: 3, near: 3, room: 0.5 })
cue('groan', 'place', -28, d => place.groan(d), {
  n: 5,
  max: 2,
  bend: 0.1,
  vary: 2,
  near: 8,
  fall: 0.6,
  room: 0.7,
  rate: 24000,
})
cue('thunder', 'place', -24, d => place.thunder(d), {
  n: 2,
  max: 2,
  bend: 0.15,
  vary: 2,
  near: 40,
  fall: 0.4,
  room: 0.1,
  rate: 16000,
})
cue('clap', 'place', -24, d => place.clap(d), {
  n: 2,
  max: 1,
  bend: 0.08,
  vary: 1,
  near: 40,
  fall: 0.4,
  room: 0.1,
  rate: 24000,
})
cue('swash', 'place', -27, d => place.swash(d), { n: 3, max: 2, bend: 0.1, vary: 2, near: 6, fall: 0.7, room: 0.3 })
// What a room does by itself, and no other (see HOME in air.ts).
const home = { max: 1, bend: 0.08, vary: 2, near: 5, fall: 0.7, room: 0.5 }
cue('hooks', 'place', -32, d => place.hooks(d), { ...home, n: 3 })
cue('flap', 'place', -29, d => place.flap(d), { ...home, n: 3, rate: 24000 })
cue('ice', 'place', -31, d => place.ice(d), { ...home, n: 4 })
cue('sway', 'place', -31, d => place.sway(d), { ...home, n: 4, rate: 24000 })
cue('valve', 'place', -31, d => place.valve(d), { ...home, n: 3, rate: 32000 })
cue('pipe', 'place', -30, d => place.pipe(d), { ...home, n: 4, rate: 24000 })
cue('rope', 'place', -31, d => place.rope(d), { ...home, n: 4, rate: 24000 })
cue('halyard', 'place', -33, d => place.halyard(d), { ...home, n: 3, rate: 24000 })
cue('lap', 'place', -30, d => place.lap(d), { ...home, n: 4, rate: 24000 })
const loop = { loop: true, room: 0, bend: 0, vary: 0 }
cue('sea', 'place', -34, d => place.sea(d), { ...loop, rate: 24000 })
cue('wind', 'place', -36, d => place.wind(d), { ...loop, rate: 24000 })
cue('rain', 'place', -39, d => place.rain(d), loop)
cue('roof', 'place', -38, d => place.roof(d), { ...loop, rate: 24000 })
cue('lamps', 'place', -45, d => place.lamps(d), { ...loop, rate: 16000 })
cue('boiler', 'place', -34, d => place.boiler(d), { ...loop, rate: 32000 })
cue('frost', 'place', -40, d => place.frost(d), { ...loop, rate: 32000 })

cue('music.under', 'music', -36, d => music.under(d), { ...loop, rate: 8000 })
cue('music.near', 'music', -33, d => music.near(d), { ...loop, rate: 12000 })
cue('music.tread', 'music', -29, d => music.tread(d), { ...loop, rate: 8000 })
cue('music.thin', 'music', -38, d => music.thin(d), { ...loop, rate: 16000 })
cue('music.climb', 'music', -34.5, d => music.climb(d, 1.35), { ...loop, rate: 8000 })
cue('music.quick', 'music', -33, d => music.climb(d, 0.72), { ...loop, rate: 8000 })
cue('music.strain', 'music', -37, d => music.strain(d), { ...loop, rate: 8000 })
cue('motif.rising', 'music', -20, d => music.rising(d), { max: 1, bend: 0, vary: 0, room: 0.25, rate: 16000 })
cue('motif.over', 'music', -18, d => music.over(d), { max: 1, bend: 0, vary: 0, room: 0.25, rate: 16000 })
// ---- what the player has earned. Each step a little softer than the one below it: high notes carry further.
feats.RUNGS.forEach((_, k) =>
  cue(`combo.${k}`, 'self', -21 - 0.21 * k, (d, i) => feats.rung(d, k, i), {
    n: 2,
    max: 2,
    bend: 0.004,
    vary: 1,
    room: 0.16,
  }),
)
cue('foreman.rise', 'world', -17, d => feats.bell(d), { max: 1, bend: 0.006, near: 14, room: 0.52, rate: 24000 })
cue('foreman.rush', 'dead', -16, d => feats.wind(d), { max: 1, bend: 0.008, near: 8, room: 0.23, rate: 24000 })
cue('foreman.down', 'self', -18.5, d => feats.answer(d), { max: 1, bend: 0.004, room: 0.26, rate: 24000 })
for (const k of [0, 1, 2])
  cue(`combo.end.${k}`, 'self', -22 + 0.5 * k, d => feats.rungs(d, k), { n: 2, max: 1, bend: 0.01, room: 0.2 })
cue('tide.held', 'music', -17, d => feats.held(d), { max: 1, bend: 0, vary: 0, room: 0, rate: 32000 })
// ---- slow motion, see slowmo.ts
cue('slow.shot', 'self', -17, d => slow.shot(d), { n: 3, max: 1, bend: 0.04, vary: 1, room: 0.25 })
cue('slow.water', 'self', -31, d => slow.water(d), { ...loop, max: 1, rate: 12000, room: 0 })
cue('slow.back', 'self', -28, d => slow.back(d), { n: 2, max: 1, room: 0.1 })

for (const r of ROOM_IDS) cue(`room.${r}`, 'world', -18, d => answer(d, r), { ...loop, n: 1 })

export const CUES: Readonly<Record<string, Cue>> = cues
